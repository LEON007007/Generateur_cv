/**
 * Mes CV : CV enregistrés du compte (table `cvs`, kind = 'saved'), chacun avec sa lettre
 * (table `cover_letters`, cv_id) et ses propres images (photo, signature) dans le Storage.
 *
 * Règle des images : le brouillon (éditeur) et chaque CV enregistré ont TOUJOURS leurs propres
 * fichiers. Remplacer la photo dans l'éditeur ne peut donc jamais casser un CV enregistré.
 */

import { getSupabase } from '../models/supabaseClient'
import { useCVStore } from '../models/cvStore'
import { cvToRow, letterToContent, toApplicationCv } from './cloudSyncController'
import { requireCompleteCv } from './cvCompletenessController'
import { copyImage, getSignedImageUrl, removeImageIfAny, savedImagePath } from './imageStorageController'

const MAX_TITLE = 80
const SAVED_COLUMNS = 'id, title, template, content, is_application_cv, application_cv_selected_at'

function throwIfError({ error }, action) {
  if (error) throw new Error(`${action} : ${error.message}`)
}

const cleanTitle = (title) => String(title || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE)

/** Un CV ne peut être enregistré qu'avec un nom et un poste. */
export function validateCvForSaving(personalInfo = {}) {
  const hasName = Boolean(`${personalInfo.firstName || ''}${personalInfo.lastName || ''}`.trim())
  const hasTitle = Boolean((personalInfo.title || '').trim())
  if (!hasName || !hasTitle) {
    throw new Error('Ajoutez au moins votre nom et votre poste avant d’enregistrer.')
  }
}

/** Nom proposé pour un nouveau CV. */
export const suggestCvTitle = (personalInfo = {}) =>
  cleanTitle(personalInfo.title ? `CV – ${personalInfo.title}` : 'Mon CV')

// Copie la photo et la signature vers des fichiers propres au CV `cvId`.
async function copyImagesForSavedCv(supabase, userId, cvId, personalInfo = {}, coverLetter = {}) {
  const avatarPath = personalInfo.avatarPath
    ? await copyImage(supabase, 'avatars', personalInfo.avatarPath, savedImagePath(userId, cvId, 'photo', personalInfo.avatarPath))
    : ''
  const signaturePath = coverLetter.signatureImagePath
    ? await copyImage(supabase, 'signatures', coverLetter.signatureImagePath, savedImagePath(userId, cvId, 'signature', coverLetter.signatureImagePath))
    : ''
  return {
    personalInfo: { ...personalInfo, avatar: '', avatarPath },
    coverLetter: { ...coverLetter, signatureImage: '', signatureImagePath: signaturePath }
  }
}

// Ligne `cvs` → objet utilisable par l'interface (miniature, actions).
async function rowToSavedCv(supabase, row, letterRow) {
  const content = row.content || {}
  const personalInfo = { ...(content.personalInfo || {}) }
  if (personalInfo.avatarPath) {
    personalInfo.avatar = await getSignedImageUrl(supabase, 'avatars', personalInfo.avatarPath).catch(() => '')
  }
  const coverLetter = { ...(letterRow?.content || {}) }
  if (coverLetter.signatureImagePath) {
    coverLetter.signatureImage = await getSignedImageUrl(supabase, 'signatures', coverLetter.signatureImagePath).catch(() => '')
  }
  return {
    id: row.id,
    title: row.title,
    isApplicationCv: row.is_application_cv,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
    letterId: letterRow?.id || null,
    coverLetter,
    // Même forme que la prop `cv` de CVPreview
    cv: {
      personalInfo,
      experiences: content.experiences || [],
      education: content.education || [],
      skills: content.skills || [],
      languages: content.languages || [],
      selectedTemplate: row.template,
      accentColor: row.accent_color,
      fontFamily: row.font_family,
      spacing: row.spacing
    }
  }
}

/** Liste des CV enregistrés (le plus récemment modifié en premier). */
export async function listSavedCvs() {
  const supabase = getSupabase()
  const cvsResult = await supabase.from('cvs').select('*').eq('kind', 'saved').order('updated_at', { ascending: false })
  throwIfError(cvsResult, 'Chargement de Mes CV')
  const rows = cvsResult.data || []
  if (!rows.length) return []

  const lettersResult = await supabase.from('cover_letters').select('*').in('cv_id', rows.map((row) => row.id))
  throwIfError(lettersResult, 'Chargement des lettres')
  const letters = new Map((lettersResult.data || []).map((letter) => [letter.cv_id, letter]))

  return Promise.all(rows.map((row) => rowToSavedCv(supabase, row, letters.get(row.id))))
}

/** Un CV de Mes CV (avec sa lettre), ou null s'il n'existe plus. */
export async function getSavedCv(cvId) {
  const supabase = getSupabase()
  const cvResult = await supabase.from('cvs').select('*').eq('id', cvId).eq('kind', 'saved').maybeSingle()
  throwIfError(cvResult, 'Chargement du CV')
  if (!cvResult.data) return null
  const letterResult = await supabase.from('cover_letters').select('*').eq('cv_id', cvId).limit(1).maybeSingle()
  throwIfError(letterResult, 'Chargement de la lettre')
  return rowToSavedCv(supabase, cvResult.data, letterResult.data)
}

/**
 * Enregistre le brouillon dans Mes CV : met à jour le CV repris (`state.editingSavedCvId`)
 * ou en crée un nouveau. Renvoie la ligne enregistrée (id, title, content…).
 * Les images du brouillon sont ensuite supprimées : l'appelant vide l'éditeur.
 */
export async function saveDraftAsCv({ state, userId, title }) {
  validateCvForSaving(state.personalInfo)
  const supabase = getSupabase()
  const isUpdate = Boolean(state.editingSavedCvId)
  const cvId = isUpdate ? state.editingSavedCvId : crypto.randomUUID()

  let existingLetterId = null
  if (isUpdate) {
    const existing = await supabase.from('cvs').select('id').eq('id', cvId).eq('kind', 'saved').maybeSingle()
    throwIfError(existing, 'Lecture du CV')
    if (!existing.data) throw new Error('Ce CV n’existe plus dans Mes CV. Enregistrez-le comme nouveau CV.')
    const letter = await supabase.from('cover_letters').select('id').eq('cv_id', cvId).limit(1).maybeSingle()
    throwIfError(letter, 'Lecture de la lettre')
    existingLetterId = letter.data?.id || null
  }

  const images = await copyImagesForSavedCv(supabase, userId, cvId, state.personalInfo, state.coverLetter)
  const row = cvToRow({ ...state, personalInfo: images.personalInfo })

  const cvResult = isUpdate
    ? await supabase.from('cvs').update(row).eq('id', cvId).select(SAVED_COLUMNS).single()
    : await supabase.from('cvs').insert({ id: cvId, kind: 'saved', title: cleanTitle(title) || suggestCvTitle(state.personalInfo), ...row }).select(SAVED_COLUMNS).single()
  throwIfError(cvResult, 'Enregistrement dans Mes CV')
  // CV des candidatures modifié : l'espace se verrouille s'il n'est plus complet, et s'ouvre dès qu'il l'est.
  if (cvResult.data.is_application_cv) useCVStore.getState().setApplicationCv(toApplicationCv(cvResult.data))

  const letterContent = letterToContent(images.coverLetter)
  const letterResult = existingLetterId
    ? await supabase.from('cover_letters').update({ content: letterContent }).eq('id', existingLetterId)
    : await supabase.from('cover_letters').insert({ cv_id: cvId, content: letterContent })
  throwIfError(letterResult, 'Enregistrement de la lettre')

  // Photo et signature retirées du CV mis à jour : leurs anciennes copies sont supprimées.
  if (isUpdate && !images.personalInfo.avatarPath) {
    await removeImageIfAny(supabase, 'avatars', savedImagePath(userId, cvId, 'photo')).catch(() => {})
  }

  // Le brouillon va être vidé : ses propres images ne servent plus.
  await removeDraftImages(supabase, state)
  return cvResult.data
}

// Supprime les images propres au brouillon (jamais celles d'un CV enregistré).
async function removeDraftImages(supabase, state) {
  const avatarPath = state.personalInfo?.avatarPath
  const signaturePath = state.coverLetter?.signatureImagePath
  if (avatarPath && !avatarPath.includes('/cv-')) await removeImageIfAny(supabase, 'avatars', avatarPath).catch(() => {})
  if (signaturePath && !signaturePath.includes('/cv-')) await removeImageIfAny(supabase, 'signatures', signaturePath).catch(() => {})
}

/**
 * Prépare un CV enregistré pour l'éditeur (« Modifier »). Ses images sont copiées vers des
 * fichiers propres au brouillon ; celles de l'ancien brouillon sont supprimées.
 * Renvoie l'argument de `loadIntoDraft` du store.
 */
export async function prepareSavedCvForEditing(savedCv, { userId, previousDraft }) {
  const supabase = getSupabase()
  const stamp = Date.now()
  const personalInfo = { ...savedCv.cv.personalInfo }
  const coverLetter = { ...savedCv.coverLetter }

  if (personalInfo.avatarPath) {
    const path = await copyImage(supabase, 'avatars', personalInfo.avatarPath, `${userId}/photo-${stamp}.jpg`)
    personalInfo.avatarPath = path
    personalInfo.avatar = await getSignedImageUrl(supabase, 'avatars', path)
  }
  if (coverLetter.signatureImagePath) {
    const extension = coverLetter.signatureImagePath.split('.').pop()
    const path = await copyImage(supabase, 'signatures', coverLetter.signatureImagePath, `${userId}/signature-${stamp}.${extension}`)
    coverLetter.signatureImagePath = path
    coverLetter.signatureImage = await getSignedImageUrl(supabase, 'signatures', path)
  }
  if (previousDraft) await removeDraftImages(supabase, previousDraft)

  const { selectedTemplate, accentColor, fontFamily, spacing, ...content } = savedCv.cv
  return {
    content: { ...content, personalInfo },
    design: { selectedTemplate, accentColor, fontFamily, spacing },
    coverLetter,
    savedCvId: savedCv.id
  }
}

/** Crée une copie d'un CV enregistré (« {titre} (copie) »), avec sa lettre et ses images. */
// options.cv : contenu à enregistrer à la place de celui d'origine (CV adapté à une offre) ;
// options.title : nom de la copie.
export async function duplicateSavedCv(savedCv, userId, { cv = savedCv.cv, title } = {}) {
  const supabase = getSupabase()
  const cvId = crypto.randomUUID()
  // Les images viennent du CV d'origine (chemins), le texte éventuellement de la version adaptée.
  const images = await copyImagesForSavedCv(supabase, userId, cvId, { ...cv.personalInfo, avatarPath: savedCv.cv.personalInfo.avatarPath }, savedCv.coverLetter)
  const row = cvToRow({ ...cv, personalInfo: images.personalInfo })
  const cvResult = await supabase.from('cvs').insert({
    id: cvId, kind: 'saved', title: cleanTitle(title || `${savedCv.title} (copie)`), ...row
  })
  throwIfError(cvResult, 'Duplication du CV')
  const letterResult = await supabase.from('cover_letters').insert({ cv_id: cvId, content: letterToContent(images.coverLetter) })
  throwIfError(letterResult, 'Duplication de la lettre')
  return cvId
}

export async function renameSavedCv(cvId, title) {
  const cleaned = cleanTitle(title)
  if (!cleaned) throw new Error('Le nom du CV ne peut pas être vide.')
  const result = await getSupabase().from('cvs').update({ title: cleaned }).eq('id', cvId).eq('kind', 'saved')
  throwIfError(result, 'Renommage du CV')
  return cleaned
}

/** Supprime un CV enregistré, sa lettre et ses images. */
export async function deleteSavedCv(savedCv) {
  const supabase = getSupabase()
  const letters = await supabase.from('cover_letters').delete().eq('cv_id', savedCv.id)
  throwIfError(letters, 'Suppression de la lettre')
  const cv = await supabase.from('cvs').delete().eq('id', savedCv.id).eq('kind', 'saved')
  throwIfError(cv, 'Suppression du CV')
  if (savedCv.cv.personalInfo.avatarPath) {
    await removeImageIfAny(supabase, 'avatars', savedCv.cv.personalInfo.avatarPath).catch(() => {})
  }
  if (savedCv.coverLetter.signatureImagePath) {
    await removeImageIfAny(supabase, 'signatures', savedCv.coverLetter.signatureImagePath).catch(() => {})
  }
}

/** Choisit le CV des candidatures (un seul par compte), rempli à 100 %. Renvoie le résumé pour le store. */
export async function setApplicationCvInCloud(cvId) {
  const supabase = getSupabase()
  const chosen = await supabase.from('cvs').select('content').eq('id', cvId).eq('kind', 'saved').single()
  throwIfError(chosen, 'Lecture du CV')
  requireCompleteCv(chosen.data.content)
  // L'index unique impose de retirer l'ancien choix avant d'en poser un nouveau.
  const clear = await supabase.from('cvs').update({ is_application_cv: false }).eq('is_application_cv', true)
  throwIfError(clear, 'Changement de CV')
  const result = await supabase.from('cvs')
    .update({ is_application_cv: true, application_cv_selected_at: new Date().toISOString() })
    .eq('id', cvId).eq('kind', 'saved')
    .select('id, title, template, content, application_cv_selected_at').single()
  throwIfError(result, 'Choix du CV des candidatures')
  return toApplicationCv(result.data)
}

export async function clearApplicationCvInCloud() {
  const result = await getSupabase().from('cvs').update({ is_application_cv: false }).eq('is_application_cv', true)
  throwIfError(result, 'Changement de CV')
}

/** Range le CV en cours dans Mes CV, avant qu'un autre prenne sa place dans l'éditeur. */
export async function keepDraftInMyCvs(userId) {
  const state = useCVStore.getState()
  validateCvForSaving(state.personalInfo)
  const saved = await saveDraftAsCv({ state, userId, title: suggestCvTitle(state.personalInfo) })
  // Déjà rangé : un nouvel essai mettra ce CV à jour au lieu d'en créer un second.
  useCVStore.setState({ editingSavedCvId: saved.id })
}

/** Le brouillon de l'éditeur contient-il des données saisies ? */
export function draftHasContent(state) {
  const info = state.personalInfo || {}
  return Boolean(
    `${info.firstName || ''}${info.lastName || ''}${info.title || ''}${(info.summary || '').replace(/<[^>]*>/g, '')}`.trim()
    || state.experiences?.length || state.education?.length || state.skills?.length || state.languages?.length
  )
}

/**
 * Met un CV enregistré dans l'éditeur. saveDraftFirst : le CV en cours est d'abord rangé dans Mes CV
 * (lève l'erreur de validation ou d'enregistrement : rien n'est alors remplacé).
 */
export async function openSavedCvInDraft(savedCv, { userId, saveDraftFirst = false }) {
  if (saveDraftFirst) {
    try {
      await keepDraftInMyCvs(userId)
    } catch (error) {
      // Seul cet échec signifie « le CV en cours n'est pas dans Mes CV ».
      throw Object.assign(error, { step: 'save' })
    }
  }
  const draft = await prepareSavedCvForEditing(savedCv, { userId, previousDraft: saveDraftFirst ? null : useCVStore.getState() })
  useCVStore.getState().loadIntoDraft(draft)
}
