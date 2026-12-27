import { create } from 'zustand'

/**
 * Guide ouvert : identifiant du scénario (null = fermé).
 * user : présent quand le guide s'est ouvert tout seul (nouvel inscrit). Terminé, ce guide est « vu » ;
 * arrêté, plus aucun guide ne s'ouvre tout seul (le bouton « ? » les relance).
 */
const ALL_TOURS = 'tous'

export const useGuide = create((set, get) => ({
  tourId: null,
  user: null,
  // Incrémenté à chaque ouverture : relancer le même guide le reprend du début.
  run: 0,
  start: (tourId, { user = null } = {}) => set((state) => ({ tourId, user, run: state.run + 1 })),
  // completed : l'utilisateur est allé jusqu'au bout.
  close: ({ completed = false } = {}) => {
    const { tourId, user } = get()
    if (tourId && user) markTourSeen(user, completed ? tourId : ALL_TOURS)
    set({ tourId: null, user: null })
  }
}))

/*
 * Guides déjà vus : enregistrés dans le compte Clerk (unsafeMetadata.guidesVus), donc conservés
 * après une déconnexion, sur tous les appareils. Une copie locale évite d'attendre Clerk.
 */
const localKey = (userId, tourId) => `douzcv:guide:${userId || 'invite'}:${tourId}`
const accountTours = (user) => (Array.isArray(user?.unsafeMetadata?.guidesVus) ? user.unsafeMetadata.guidesVus : [])

export function hasSeenTour(user, tourId) {
  const ids = [tourId, ALL_TOURS]
  if (ids.some((id) => accountTours(user).includes(id))) return true
  try { return ids.some((id) => window.localStorage.getItem(localKey(user?.id, id)) === '1') } catch { return false }
}

/** Recopie dans le compte les guides terminés dans ce navigateur (une seule mise à jour). */
export function syncSeenToursToAccount(user) {
  if (!user?.id || !user.update) return
  const prefix = localKey(user.id, '')
  const local = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(prefix) && window.localStorage.getItem(key) === '1') local.push(key.slice(prefix.length))
    }
  } catch { return }
  const seen = accountTours(user)
  const missing = local.filter((tourId) => tourId && !seen.includes(tourId))
  if (!missing.length) return
  user.update({ unsafeMetadata: { ...user.unsafeMetadata, guidesVus: [...seen, ...missing] } })
    .catch((error) => console.warn('[guide] Synchronisation avec le compte impossible :', error?.message))
}

export function markTourSeen(user, tourId) {
  try { window.localStorage.setItem(localKey(user?.id, tourId), '1') } catch { /* stockage indisponible */ }
  const seen = accountTours(user)
  if (!user?.update || seen.includes(tourId)) return
  user.update({ unsafeMetadata: { ...user.unsafeMetadata, guidesVus: [...seen, tourId] } })
    .catch((error) => console.warn('[guide] Enregistrement dans le compte impossible :', error?.message))
}
