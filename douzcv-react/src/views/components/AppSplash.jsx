import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'
import { useSyncStatus } from '../../models/syncStatusStore'
import { closeSplash, setSplashProgress, splashClosed } from '../../models/splash'
import { preloadAccountData, preloadAssets, preloadTools } from '../../controllers/preloadController'

// Réseau lent : passé ce délai, on ouvre dès que le compte est prêt, le reste finit en arrière-plan.
const ASSETS_MAX_MS = 5000

/** Composant invisible : précharge l'application et pilote l'écran de démarrage (logo animé). */
export default function AppSplash() {
  const { isLoaded, isSignedIn } = useAuth()
  const { hydrated, status } = useSyncStatus()
  const [assets, setAssets] = useState(0)
  const [waitedEnough, setWaitedEnough] = useState(false)
  const [dataReady, setDataReady] = useState(false)

  useEffect(() => {
    preloadAssets(setAssets)
    splashClosed.then(preloadTools)
    const timer = window.setTimeout(() => setWaitedEnough(true), ASSETS_MAX_MS)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (hydrated) preloadAccountData().then(() => setDataReady(true))
  }, [hydrated])

  // Visiteur non connecté : la page de connexion s'ouvre tout de suite, les fichiers continuent d'arriver.
  const signedOut = isLoaded && !isSignedIn
  const accountFailed = !hydrated && status === 'error'
  const done = signedOut || accountFailed || (hydrated && ((assets === 1 && dataReady) || waitedEnough))

  useEffect(() => {
    setSplashProgress(0.2 + assets * 0.4 + (isLoaded ? 0.15 : 0) + (hydrated ? 0.15 : 0) + (dataReady ? 0.09 : 0))
    if (done) closeSplash()
  }, [assets, isLoaded, hydrated, dataReady, done])

  return null
}
