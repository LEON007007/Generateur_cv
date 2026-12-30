/** Installation de l'application : l'état vient de public/pwa-install.js (voir `state` là-bas), chargé avant l'application. */
import { useSyncExternalStore } from 'react'

const pwa = () => window.douzcvInstall
const subscribe = (onChange) => {
  window.addEventListener('douzcv-install', onChange)
  return () => window.removeEventListener('douzcv-install', onChange)
}

export const installState = () => pwa()?.state() ?? ''
export const useInstallState = () => useSyncExternalStore(subscribe, installState)
/** À appeler dans un appui. true si la personne a dit oui. */
export const installApp = () => pwa().install()
/** Le compte a déjà l'application : on ne la redemande sur aucun appareil. */
export const markInstalled = () => pwa()?.inAccount()
export const installGesture = () => pwa()?.gesture ?? ''
export const isIos = () => Boolean(pwa()?.isIos)
