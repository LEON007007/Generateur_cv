import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getMorningSettings, listAutoSends } from '../controllers/matinController'
import { pendingReviews } from './morningReport'

const EMPTY = { sends: [], reviews: [], preview: null, draft: null }

/**
 * Candidatures automatiques du compte, partagées par la cloche et l'espace Candidatures.
 * `reviews` : celles qui attendent l'accord de la personne ; `preview` : dernières offres demandées à l'écran ;
 * `draft` : réglages changés mais pas encore validés. Ils survivent à un changement de page et à un rechargement (cet onglet seulement).
 */
export const useAutoSends = create(persist((set) => ({
  ...EMPTY,
  load: async () => {
    const [settings, sends] = await Promise.all([getMorningSettings(), listAutoSends()])
    set({ sends, reviews: pendingReviews(sends, settings) })
  },
  /** Déconnexion : rien du compte précédent ne reste. */
  clear: () => set(EMPTY)
}), {
  name: 'reglages-en-cours', // sans le préfixe « douzcv » : l'application efface les anciennes clés douzcv*
  storage: createJSONStorage(() => sessionStorage),
  partialize: ({ draft }) => ({ draft })
}))
