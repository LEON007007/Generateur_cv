import { useSyncExternalStore } from 'react'

// La langue choisie vit dans public/langue.js, partagé avec la page d'accueil.
const subscribe = (onChange) => {
  window.addEventListener('langue', onChange)
  return () => window.removeEventListener('langue', onChange)
}

/** 'fr' ou 'en'. */
export const useLangue = () => useSyncExternalStore(subscribe, () => window.langue?.get() ?? 'fr')
