import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'
import { useSyncStatus } from '../../models/syncStatusStore'
import { closeSplash, setSplashProgress, splashClosed } from '../../models/splash'
import { preloadAccountData, preloadAssets, preloadTools } from '../../controllers/preloadController'

// Réseau lent : passé ce délai, on ouvre dès que le compte est prêt, le reste finit en arrière-plan.
const ASSETS_MAX_MS = 5000
// Simple indice laissé par Clerk (0 = déconnecté) : il permet de précharger sans attendre sa réponse.
const wasSignedIn = () => /__client_uat\w*=[1-9]/.test(document.cookie)

/** Composant invisible : précharge l'application et pilote l'écran de démarrage (logo animé). */
export default function AppSplash() {
  const { isLoaded, isSignedIn } = useAuth()
  const { hydrated, status } = useSyncStatus()
  const [start, setStart] = useState(wasSignedIn)
  const [assets, setAssets] = useState(0)
  const [waitedEnough, setWaitedEnough] = useState(false)
  const [dataReady, setDataReady] = useState(false)

  // Visiteur non connecté : rien n'est préchargé avant son premier geste, pour ne pas ralentir
  // l'arrivée du formulaire de connexion. Pendant qu'il le remplit, les fichiers arrivent.
  useEffect(() => {
    if (start) return undefined
    const begin = () => setStart(true)
    if (isSignedIn) { begin(); return undefined }
    const gestures = ['pointerdown', 'focusin']
    gestures.forEach((type) => document.addEventListener(type, begin))
    return () => gestures.forEach((type) => document.removeEventListener(type, begin))
  }, [start, isSignedIn])

  useEffect(() => {
    if (!start) return undefined
    Promise.all([preloadAssets(setAssets), splashClosed]).then(preloadTools)
    const timer = window.setTimeout(() => setWaitedEnough(true), ASSETS_MAX_MS)
    return () => window.clearTimeout(timer)
  }, [start])

  useEffect(() => {
    if (hydrated) preloadAccountData().then(() => setDataReady(true))
  }, [hydrated])

  // Visiteur non connecté : la page de connexion s'ouvre tout de suite.
  const signedOut = isLoaded && !isSignedIn
  const accountFailed = !hydrated && status === 'error'
  const done = signedOut || accountFailed || (hydrated && ((assets === 1 && dataReady) || waitedEnough))

  useEffect(() => {
    setSplashProgress(0.2 + assets * 0.4 + (isLoaded ? 0.15 : 0) + (hydrated ? 0.15 : 0) + (dataReady ? 0.09 : 0))
    if (done) closeSplash()
  }, [assets, isLoaded, hydrated, dataReady, done])

  return null
}
