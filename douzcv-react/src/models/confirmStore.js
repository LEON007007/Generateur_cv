import { create } from 'zustand'

/** Suppression en attente d'un accord : { title, text, label, run }, ou null. Affichée par ConfirmDialog. */
export const useConfirm = create(() => ({ asked: null }))

/** Rien ne se supprime sans accord : ouvre une petite fenêtre, et `run` ne part que si la personne confirme. */
export const askRemoval = (title, run, { text = 'Vous ne pourrez pas revenir en arrière.', label = 'Supprimer' } = {}) =>
  useConfirm.setState({ asked: { title, text, label, run } })
