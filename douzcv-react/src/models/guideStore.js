import { create } from 'zustand'

/** Guide ouvert : identifiant du scénario (null = fermé). */
export const useGuide = create((set) => ({
  tourId: null,
  // Incrémenté à chaque ouverture : relancer le même guide le reprend du début.
  run: 0,
  start: (tourId) => set((state) => ({ tourId, run: state.run + 1 })),
  close: () => set({ tourId: null })
}))

// Guides déjà vus, par compte (dans ce navigateur).
const seenKey = (userId, tourId) => `douzcv:guide:${userId || 'invite'}:${tourId}`

export const hasSeenTour = (userId, tourId) => {
  try { return window.localStorage.getItem(seenKey(userId, tourId)) === '1' } catch { return true }
}

export const markTourSeen = (userId, tourId) => {
  try { window.localStorage.setItem(seenKey(userId, tourId), '1') } catch { /* stockage indisponible */ }
}
