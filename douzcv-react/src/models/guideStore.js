import { create } from 'zustand'

/**
 * Guide ouvert : identifiant du scénario (null = fermé).
 * mandatory : première fois (nouvel inscrit, première visite d'une page) — le guide ne peut pas
 * être fermé avant la dernière étape. Il n'est marqué « vu » qu'une fois terminé.
 */
export const useGuide = create((set, get) => ({
  tourId: null,
  mandatory: false,
  userId: null,
  // Incrémenté à chaque ouverture : relancer le même guide le reprend du début.
  run: 0,
  start: (tourId, { mandatory = false, userId = null } = {}) => set((state) => ({ tourId, mandatory, userId, run: state.run + 1 })),
  // completed : l'utilisateur est allé jusqu'au bout.
  close: ({ completed = false } = {}) => {
    const { tourId, mandatory, userId } = get()
    if (mandatory && !completed) return
    if (completed && tourId && userId) markTourSeen(userId, tourId)
    set({ tourId: null, mandatory: false })
  }
}))

// Guides déjà vus, par compte (dans ce navigateur).
const seenKey = (userId, tourId) => `douzcv:guide:${userId || 'invite'}:${tourId}`

export const hasSeenTour = (userId, tourId) => {
  try { return window.localStorage.getItem(seenKey(userId, tourId)) === '1' } catch { return true }
}

export function markTourSeen(userId, tourId) {
  try { window.localStorage.setItem(seenKey(userId, tourId), '1') } catch { /* stockage indisponible */ }
}
