import { create } from 'zustand'
import { rankOffersWithAi } from '../controllers/aiJobMatchController'
import { fetchJobOffers } from '../controllers/jobSearchController'

// Dernière recherche gardée sur l'appareil (Cache Storage : la liste est trop lourde pour localStorage), vidée à la déconnexion.
const CACHE = 'offres'
const KEY = '/offres-gardees'

const keep = async ({ days, jobs, at, ranking, rankedFor }) => {
  try {
    const cache = await caches.open(CACHE)
    await cache.put(KEY, new Response(JSON.stringify({ days, jobs, at, rankedFor, ranking: ranking && [...ranking] })))
  } catch { /* stockage refusé ou plein : les résultats restent en mémoire jusqu'à la fermeture */ }
}
const readKept = async () => {
  try {
    const { ranking, rankedFor, ...kept } = await (await caches.match(KEY)).json()
    return { ...kept, ...(ranking && { ranking: new Map(ranking), rankedFor, aiStatus: 'done' }) }
  } catch { return null }
}

const EMPTY = { days: 7, jobs: [], at: 0, loading: false, error: '', ranking: null, rankedFor: '', aiStatus: 'idle', keyword: '', showAll: false, only: '', onlyWithEmail: false }
let request = 0

const join = (known, read) => [...new Map([...known, ...read].map((job) => [job.id, job])).values()]
const isWithin = (job, days) => (job.publishedAt ? new Date(job.publishedAt) >= Date.now() - (days + 1) * 86400000 : days >= 30)

/**
 * Résultats de l'onglet « Offres » : ils restent là quand on change de page, et ne sont relus que si la personne le demande
 * (« Actualiser », autre période). `ranking` : Map id → { score, reason } ; `aiStatus` : 'idle' | 'loading' | 'done' | 'error'.
 */
export const useOffers = create((set, get) => ({
  ...EMPTY,

  /** À l'ouverture : la dernière recherche gardée, sinon une première lecture des sites. */
  open: async () => {
    if (get().at || get().loading) return
    set({ loading: true })
    const kept = await readKept()
    if (kept) set({ ...kept, loading: false })
    else await get().load()
  },

  load: async (days = get().days) => {
    const id = request += 1
    set({ days, loading: true, error: '' })
    try {
      // Les offres déjà gardées s'affichent tout de suite ; la lecture des sites continue et ajoute les nouvelles.
      const saved = await fetchJobOffers({ days, part: 'saved' })
      if (id !== request) return // une autre recherche a été lancée depuis
      if (saved.length) set({ jobs: join(get().jobs.filter((job) => isWithin(job, days)), saved), at: get().at || Date.now() }) // `at` d'avant : un classement en cours reste valable
      const read = await fetchJobOffers({ days, part: saved.length ? 'new' : '' })
      if (id !== request) return
      set({ jobs: join(saved, read), at: Date.now(), ranking: null, rankedFor: '', aiStatus: 'idle', loading: false })
      await keep(get())
    } catch (error) {
      if (id !== request) return
      // Délai dépassé, ou réseau coupé (« Failed to fetch »).
      const isOffline = error.name === 'TimeoutError' || error.name === 'TypeError'
      set({ loading: false, error: isOffline ? 'Connexion trop lente ou coupée : les sites n’ont pas pu être lus.' : error.message || 'Recherche indisponible pour le moment.' })
    }
  },

  /** Classement par l'IA : une seule fois par liste et par version du CV. */
  rank: async ({ id, updatedAt, cv }) => {
    const rankedFor = `${id}:${updatedAt}`
    const { jobs, at } = get()
    if (!jobs.length || get().rankedFor === rankedFor) return
    set({ rankedFor, ranking: null, aiStatus: 'loading' })
    const isCurrent = () => get().rankedFor === rankedFor && get().at === at
    try {
      const ranking = await rankOffersWithAi({ cv, cvKey: rankedFor, offers: jobs })
      if (!isCurrent()) return
      set({ ranking, aiStatus: 'done' })
      await keep(get())
    } catch (error) {
      console.warn('[offres] Classement IA indisponible :', error.message)
      if (isCurrent()) set({ aiStatus: 'error' })
    }
  },

  clear: async () => {
    request += 1
    set(EMPTY)
    try { await caches.delete(CACHE) } catch { /* rien n'était gardé */ }
  }
}))
