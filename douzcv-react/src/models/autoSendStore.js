import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getMorningSettings, getTodayReport, listAutoSends, searchNow } from '../controllers/matinController'
import { isSearchTime, needsSearch, pendingReviews } from './morningReport'

const EMPTY = { sends: [], reviews: [], preview: null, draft: null }
let search = null // recherche en cours, pour ne pas en lancer deux

/**
 * Candidatures automatiques du compte, partagées par la cloche et l'espace Candidatures.
 * `reviews` : celles qui attendent l'accord de la personne ; `preview` : dernières offres demandées à l'écran ;
 * `searching` : douzCv cherche des offres en ce moment (voir catchUp) ;
 * `draft` : réglages changés mais pas encore validés. Ils survivent à un changement de page et à un rechargement (cet onglet seulement).
 */
export const useAutoSends = create(persist((set, get) => ({
  ...EMPTY,
  searching: false,
  load: async () => {
    const [settings, sends] = await Promise.all([getMorningSettings(), listAutoSends()])
    set({ sends, reviews: pendingReviews(sends, settings) })
  },
  /** Cherche des offres tout de suite si la recherche d'aujourd'hui a manqué, ou pour un nouvel envoi (`isNew`), sans attendre demain 7 h. */
  catchUp: async (isNew = false) => {
    if (isNew) await search?.catch(() => {})
    search ||= (async () => {
      if (!(isNew ? isSearchTime() : needsSearch(await getTodayReport()))) return
      set({ searching: true })
      try {
        const failure = await searchNow(isNew).then(() => null, (error) => error)
        // Page rechargée ou connexion coupée : le serveur continue seul, on attend sa réponse (3 minutes au plus).
        let today = await getTodayReport()
        for (let tries = 0; today?.status === 'running' && tries < 18; tries += 1) {
          await new Promise((resolve) => setTimeout(resolve, 10000))
          today = await getTodayReport()
        }
        if (failure && today?.status !== 'done') throw failure
        await get().load()
      } finally {
        set({ searching: false })
      }
    })().finally(() => { search = null })
    return search
  },
  /** Déconnexion : rien du compte précédent ne reste. */
  clear: () => set(EMPTY)
}), {
  name: 'reglages-en-cours', // sans le préfixe « douzcv » : l'application efface les anciennes clés douzcv*
  storage: createJSONStorage(() => sessionStorage),
  partialize: ({ draft }) => ({ draft })
}))
