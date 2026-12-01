import { create } from 'zustand'

/**
 * Guide ouvert : identifiant du scénario (null = fermé).
 * mandatory : première fois (nouvel inscrit) — le guide ne peut pas être fermé avant la dernière
 * étape. Il n'est marqué « vu » qu'une fois terminé.
 */
export const useGuide = create((set, get) => ({
  tourId: null,
  mandatory: false,
  user: null,
  // Incrémenté à chaque ouverture : relancer le même guide le reprend du début.
  run: 0,
  start: (tourId, { mandatory = false, user = null } = {}) => set((state) => ({ tourId, mandatory, user, run: state.run + 1 })),
  // completed : l'utilisateur est allé jusqu'au bout.
  close: ({ completed = false } = {}) => {
    const { tourId, mandatory, user } = get()
    if (mandatory && !completed) return
    if (completed && tourId && user) markTourSeen(user, tourId)
    set({ tourId: null, mandatory: false })
  }
}))

/*
 * Guides déjà vus : enregistrés dans le compte Clerk (unsafeMetadata.guidesVus), donc conservés
 * après une déconnexion, sur tous les appareils. Une copie locale évite d'attendre Clerk.
 */
const localKey = (userId, tourId) => `douzcv:guide:${userId || 'invite'}:${tourId}`
const accountTours = (user) => (Array.isArray(user?.unsafeMetadata?.guidesVus) ? user.unsafeMetadata.guidesVus : [])

export function hasSeenTour(user, tourId) {
  if (accountTours(user).includes(tourId)) return true
  try { return window.localStorage.getItem(localKey(user?.id, tourId)) === '1' } catch { return false }
}

/** Recopie dans le compte les guides terminés dans ce navigateur (une seule mise à jour). */
export function syncSeenToursToAccount(user) {
  if (!user?.id || !user.update) return
  const prefix = localKey(user.id, '')
  const local = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(prefix) && window.localStorage.getItem(key) === '1') local.push(key.slice(prefix.length))
    }
  } catch { return }
  const seen = accountTours(user)
  const missing = local.filter((tourId) => tourId && !seen.includes(tourId))
  if (!missing.length) return
  user.update({ unsafeMetadata: { ...user.unsafeMetadata, guidesVus: [...seen, ...missing] } })
    .catch((error) => console.warn('[guide] Synchronisation avec le compte impossible :', error?.message))
}

export function markTourSeen(user, tourId) {
  try { window.localStorage.setItem(localKey(user?.id, tourId), '1') } catch { /* stockage indisponible */ }
  const seen = accountTours(user)
  if (!user?.update || seen.includes(tourId)) return
  user.update({ unsafeMetadata: { ...user.unsafeMetadata, guidesVus: [...seen, tourId] } })
    .catch((error) => console.warn('[guide] Enregistrement dans le compte impossible :', error?.message))
}
