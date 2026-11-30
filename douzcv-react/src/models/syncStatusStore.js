import { create } from 'zustand'

// État de la synchronisation avec le compte (en mémoire uniquement).
// status : 'signed-out' | 'loading' | 'pending' | 'saving' | 'saved' | 'error'
export const useSyncStatus = create((set) => ({
  status: 'signed-out',
  error: '',
  // true une fois les données du compte chargées : l'application peut s'afficher.
  hydrated: false,
  // incrémenté pour relancer le chargement après une erreur
  retryCount: 0,
  // Enregistre immédiatement (fourni par CloudSync) ; utile avant d'écrire une donnée liée.
  flush: async () => {},
  setFlush: (flush) => set({ flush }),
  setStatus: (status, error = '') => set({ status, error }),
  setHydrated: (hydrated) => set({ hydrated }),
  retry: () => set((state) => ({ retryCount: state.retryCount + 1 }))
}))
