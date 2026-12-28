import { create } from 'zustand'
import { getMorningSettings, listAutoSends } from '../controllers/matinController'
import { pendingReviews } from './morningReport'

/** Candidatures automatiques du compte, partagées par la cloche et l'espace Candidatures. `reviews` : celles qui attendent l'accord de la personne. */
export const useAutoSends = create((set) => ({
  sends: [],
  reviews: [],
  load: async () => {
    const [settings, sends] = await Promise.all([getMorningSettings(), listAutoSends()])
    set({ sends, reviews: pendingReviews(sends, settings) })
  }
}))
