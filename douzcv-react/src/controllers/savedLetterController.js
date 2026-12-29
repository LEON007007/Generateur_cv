/**
 * Mes lettres : lettres enregistrées à part, sans CV (table `cover_letters`, cv_id vide, content.saved = true).
 * Chaque lettre a sa propre image de signature et garde les coordonnées de son auteur (content.sender).
 */

import { getSupabase } from '../models/supabaseClient'
import { useCVStore } from '../models/cvStore'
import { pickSender } from '../models/savedLetters'
import { letterToContent } from './cloudSyncController'
import { copyImage, getSignedImageUrl, removeImageIfAny, savedImagePath } from './imageStorageController'

function throwIfError({ error }, action) {
  if (error) throw new Error(`${action} : ${error.message}`)
}

/** Lettres enregistrées, la plus récemment modifiée en premier. */
export async function listSavedLetters() {
  const result = await getSupabase().from('cover_letters').select('id, content, updated_at')
    .is('cv_id', null).eq('content->>saved', 'true').order('updated_at', { ascending: false })
  throwIfError(result, 'Chargement de Mes lettres')
  return (result.data || []).map((row) => {
    const { saved: _saved, title, ...coverLetter } = row.content || {}
    return { id: row.id, title: title || 'Ma lettre', updatedAt: row.updated_at, coverLetter }
  })
}

/** Enregistre une lettre : met à jour la lettre `id`, ou en crée une nouvelle. Renvoie { id, title, company }. */
export async function saveLetter({ id = null, title, coverLetter, sender, userId }) {
  const supabase = getSupabase()
  const letterId = id || crypto.randomUUID()
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Ma lettre'
  const signaturePath = coverLetter.signatureImagePath
  const { savedAs: _savedAs, ...letter } = coverLetter
  const content = {
    ...letterToContent({
      ...letter,
      signatureImage: '',
      signatureImagePath: await copyImage(supabase, 'signatures', signaturePath, savedImagePath(userId, letterId, 'signature', signaturePath))
    }),
    sender: pickSender(sender),
    title: cleanTitle,
    saved: true
  }

  const result = id
    ? await supabase.from('cover_letters').update({ content }).eq('id', id).is('cv_id', null).select('id')
    : await supabase.from('cover_letters').insert({ id: letterId, content }).select('id')
  throwIfError(result, 'Enregistrement de la lettre')
  if (!result.data?.length) throw new Error('Cette lettre n’existe plus dans Mes lettres. Enregistrez-la comme nouvelle lettre.')
  if (id && !signaturePath) await removeImageIfAny(supabase, 'signatures', savedImagePath(userId, id, 'signature')).catch(() => {})
  return { id: letterId, title: cleanTitle, company: (coverLetter.companyName || '').replace(/\s+/g, ' ').trim() }
}

/** La lettre avec sa signature affichable (URL temporaire), pour un PDF ou un fichier Word. */
export async function withSignature(coverLetter) {
  return coverLetter.signatureImagePath
    ? { ...coverLetter, signatureImage: await getSignedImageUrl(getSupabase(), 'signatures', coverLetter.signatureImagePath) }
    : coverLetter
}

/** Met une lettre enregistrée dans la page Lettre, à la place de celle qui s'y trouve. */
export async function openSavedLetter(letter, userId) {
  const supabase = getSupabase()
  let coverLetter = { ...letter.coverLetter }
  if (coverLetter.signatureImagePath) {
    // Copie propre à l'éditeur : changer de signature ne casse pas la lettre enregistrée.
    const extension = coverLetter.signatureImagePath.split('.').pop()
    coverLetter.signatureImagePath = await copyImage(supabase, 'signatures', coverLetter.signatureImagePath, `${userId}/signature-${Date.now()}.${extension}`)
    coverLetter = await withSignature(coverLetter)
  }
  const previous = useCVStore.getState().coverLetter?.signatureImagePath
  useCVStore.setState({
    coverLetter: { ...coverLetter, savedAs: { id: letter.id, title: letter.title, company: (coverLetter.companyName || '').replace(/\s+/g, ' ').trim() } },
    lastSavedAt: new Date().toISOString()
  })
  if (previous && !previous.includes('/cv-')) await removeImageIfAny(supabase, 'signatures', previous).catch(() => {})
}

export async function deleteSavedLetter(letter) {
  const supabase = getSupabase()
  throwIfError(await supabase.from('cover_letters').delete().eq('id', letter.id).is('cv_id', null), 'Suppression de la lettre')
  await removeImageIfAny(supabase, 'signatures', letter.coverLetter.signatureImagePath).catch(() => {})
  const { coverLetter, mergeCoverLetter } = useCVStore.getState()
  // Encore ouverte dans la page Lettre : le prochain enregistrement en créera une nouvelle.
  if (coverLetter?.savedAs?.id === letter.id) mergeCoverLetter({ savedAs: null })
}
