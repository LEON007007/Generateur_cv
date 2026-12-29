/**
 * PDF du CV pour les candidatures automatiques : fabriqué dans le navigateur (le serveur ne sait pas le faire)
 * et gardé dans l'espace privé auto-cv. Refait dès que le CV change ; sinon le serveur met les envois en pause.
 */
import { getSupabase } from '../models/supabaseClient'
import { useAutoSends } from '../models/autoSendStore'
import { requireCompleteCv } from './cvCompletenessController'
import { checkGmail, getMorningSettings, saveMorningSettings } from './matinController'
import { getSavedCv } from './savedCvController'
import { renderSavedCvPdfs } from './savedCvPdfController'

/** Prépare le PDF d'un CV de Mes CV et renvoie sa version (pdf_for). */
export async function uploadAutoCv(userId, cvId) {
  const savedCv = await getSavedCv(cvId)
  if (!savedCv) throw new Error('Ce CV n’existe plus dans Mes CV. Choisissez-en un autre.')
  requireCompleteCv(savedCv.cv)
  const [{ blob }] = await renderSavedCvPdfs(savedCv, { includeLetter: false })
  const { error } = await getSupabase().storage.from('auto-cv').upload(`${userId}/cv.pdf`, blob, { contentType: 'application/pdf', upsert: true })
  if (error) throw new Error(`Préparation du PDF : ${error.message}`)
  return savedCv.updatedAt
}

/** Réglages du compte. En pause à cause de Gmail : s'il peut de nouveau envoyer, la pause est levée sans rien demander à la personne. */
export async function getAutomation(userId) {
  const settings = await getMorningSettings()
  if (!settings.enabled || settings.apply_failures < 2) return settings
  return checkGmail().then(() => saveMorningSettings(userId, { apply_failures: 0 })).catch(() => settings)
}

/** À l'ouverture de l'application et après l'enregistrement d'un CV : signale la visite, refait le PDF s'il est périmé, puis rattrape la recherche du jour si elle a manqué. */
export async function refreshAutomation(userId) {
  const settings = await getAutomation(userId)
  await refreshPdf(userId, settings)
  if (settings.enabled && settings.apply_failures < 2) await useAutoSends.getState().catchUp().catch((error) => console.warn('[matin]', error.message))
}

async function refreshPdf(userId, settings) {
  if (settings.apply_mode === 'off') return
  await saveMorningSettings(userId, { last_seen_at: new Date().toISOString() })
  if (!settings.cv_id) return
  const { data } = await getSupabase().from('cvs').select('updated_at').eq('id', settings.cv_id).maybeSingle()
  if (data && data.updated_at !== settings.pdf_for) {
    await saveMorningSettings(userId, { pdf_for: await uploadAutoCv(userId, settings.cv_id) })
  }
}
