import { useEffect, useMemo, useRef } from 'react'
import { useAuth, useUser } from '@clerk/react'
import { useAutoSends } from '../../models/autoSendStore'
import { useCVStore } from '../../models/cvStore'
import { useOffers } from '../../models/offersStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { createSupabaseClient } from '../../models/supabaseClient'
import { DRAFT_CONFLICT, SYNCED_KEYS, ensureProfile, isUuid, loadCloudData, saveCloudData } from '../../controllers/cloudSyncController'
import { syncImages } from '../../controllers/imageStorageController'

const SAVE_DELAY_MS = 1200

/**
 * Composant invisible : relie le store (en mémoire) au compte Supabase de l'utilisateur connecté.
 * Aucune donnée du CV n'est gardée dans le navigateur (seule la dernière liste d'offres l'est, jusqu'à la déconnexion : offersStore.js).
 * - Connexion : charge les données du compte (ou crée un CV vide à son nom).
 * - Modification : enregistre automatiquement, images comprises (Supabase Storage).
 * - Déconnexion : vide la mémoire.
 */
export default function CloudSync() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth()
  const { user } = useUser()
  const setStatus = useSyncStatus((state) => state.setStatus)
  const setHydrated = useSyncStatus((state) => state.setHydrated)
  const retryCount = useSyncStatus((state) => state.retryCount)

  const getTokenRef = useRef(getToken)
  getTokenRef.current = getToken
  const supabase = useMemo(() => createSupabaseClient(() => getTokenRef.current()), [])

  const idsRef = useRef(null)
  // Compte dont les données sont en mémoire : rien n'est enregistré pour un autre compte.
  const loadedUserIdRef = useRef(null)
  const readyRef = useRef(false)
  const applyingRef = useRef(false)
  const saveChainRef = useRef(Promise.resolve())

  // Applique un changement venant du serveur sans redéclencher d'enregistrement.
  const applyFromCloud = (data) => {
    applyingRef.current = true
    useCVStore.getState().replaceFromCloud(data)
    applyingRef.current = false
  }

  // Enregistre l'état courant (les enregistrements s'exécutent l'un après l'autre).
  const saveNow = (currentUserId) => {
    saveChainRef.current = saveChainRef.current.then(async () => {
      if (!readyRef.current || !idsRef.current) return
      // Garde-fou multi-comptes (autre onglet, changement de compte) : la session active
      // doit être celle du compte chargé, sinon on n'écrit rien.
      const activeUserId = window.Clerk?.user?.id
      if (!activeUserId || activeUserId !== currentUserId || loadedUserIdRef.current !== currentUserId) return
      setStatus('saving')
      try {
        const imagePatch = await syncImages(supabase, useCVStore.getState(), currentUserId)
        if (imagePatch) applyFromCloud(imagePatch)
        const { deletedIds, draftVersion } = await saveCloudData(supabase, useCVStore.getState(), idsRef.current, currentUserId)
        idsRef.current = { ...idsRef.current, draftVersion }
        if (deletedIds.length) useCVStore.getState().clearDeletedApplications(deletedIds)
        setStatus('saved')
      } catch (error) {
        if (error.code === DRAFT_CONFLICT) {
          // Brouillon plus récent ailleurs : cet onglet n'enregistre plus rien jusqu'au choix de l'utilisateur.
          readyRef.current = false
          setStatus('conflict', error.message)
        } else {
          setStatus('error', error.message)
        }
      }
    })
    return saveChainRef.current
  }

  // Déconnexion : on vide la mémoire.
  useEffect(() => {
    if (!isLoaded || isSignedIn) return
    readyRef.current = false
    idsRef.current = null
    loadedUserIdRef.current = null
    useCVStore.getState().resetStore()
    useOffers.getState().clear()
    useAutoSends.getState().clear()
    setHydrated(false)
    setStatus('signed-out')
  }, [isLoaded, isSignedIn, setStatus, setHydrated])

  // Connexion : chargement initial des données du compte.
  useEffect(() => {
    // Attendre que Clerk soit cohérent (session et utilisateur du même compte).
    if (!isLoaded || !isSignedIn || !user || !supabase || user.id !== userId) return undefined
    let cancelled = false

    const start = async () => {
      readyRef.current = false
      loadedUserIdRef.current = null
      idsRef.current = null
      setHydrated(false)
      setStatus('loading')
      try {
        // Repart d'un état vide : aucune donnée d'un compte précédent ne reste en mémoire.
        useCVStore.getState().resetStore()

        await ensureProfile(supabase, user)
        const cloud = await loadCloudData(supabase)
        if (cancelled) return

        const accountIdentity = {
          guestUser: { name: user.fullName || user.firstName || '', email: user.primaryEmailAddress?.emailAddress || '', avatar: user.imageUrl || '' }
        }

        if (cloud) {
          idsRef.current = cloud.ids
          applyFromCloud({
            ...cloud.state,
            ...accountIdentity,
            applications: cloud.state.applications.map((application) => (
              isUuid(application.id) ? application : { ...application, id: crypto.randomUUID() }
            ))
          })
        } else {
          // Nouveau compte : CV vide prérempli avec l'identité Clerk.
          idsRef.current = { cvId: crypto.randomUUID(), coverLetterId: crypto.randomUUID() }
          applyFromCloud({
            ...accountIdentity,
            personalInfo: {
              firstName: user.firstName || '',
              lastName: user.lastName || '',
              email: user.primaryEmailAddress?.emailAddress || ''
            }
          })
        }

        loadedUserIdRef.current = user.id
        readyRef.current = true
        // Nouveau compte, ou anciennes images à déplacer vers le Storage : on enregistre tout de suite.
        // (brouillon recréé vide si le CV précédent est désormais dans Mes CV)
        if (!cloud || cloud.isNewDraft || cloud.hasInlineImages) await saveNow(user.id)
        if (cancelled) return

        setHydrated(true)
        setStatus('saved')
      } catch (error) {
        if (!cancelled) setStatus('error', error.message)
      }
    }

    start()
    return () => { cancelled = true }
    // user change d'identité à chaque mise à jour Clerk : on ne relance que si le compte change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, userId, Boolean(user), supabase, retryCount])

  // Enregistrement automatique des modifications.
  useEffect(() => {
    if (!isSignedIn || !supabase || !userId) return undefined
    let timer

    const unsubscribe = useCVStore.subscribe((state, previous) => {
      if (!readyRef.current || applyingRef.current) return
      if (!SYNCED_KEYS.some((key) => state[key] !== previous[key])) return
      setStatus('pending')
      clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        saveNow(userId)
      }, SAVE_DELAY_MS)
    })

    // Enregistrement immédiat à la demande (annule le délai en cours).
    useSyncStatus.getState().setFlush(() => {
      clearTimeout(timer)
      timer = undefined
      return saveNow(userId)
    })

    // Conflit : l'utilisateur garde la version de cet onglet, qui remplace celle enregistrée ailleurs.
    useSyncStatus.getState().setKeepLocal(() => {
      if (!idsRef.current || loadedUserIdRef.current !== userId) return Promise.resolve()
      idsRef.current = { ...idsRef.current, draftVersion: null }
      readyRef.current = true
      return saveNow(userId)
    })

    // Dernière chance d'enregistrer si l'onglet est fermé pendant le délai.
    const flushOnLeave = () => {
      if (timer) {
        clearTimeout(timer)
        timer = undefined
        saveNow(userId)
      }
    }
    window.addEventListener('pagehide', flushOnLeave)

    return () => {
      unsubscribe()
      useSyncStatus.getState().setFlush(async () => {})
      useSyncStatus.getState().setKeepLocal(async () => {})
      window.removeEventListener('pagehide', flushOnLeave)
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, userId, supabase, setStatus])

  return null
}
