/** « Chaque matin » : réglages et rapports quotidiens (tables auto_settings et auto_reports, écrites par le serveur pour les rapports). */
import { getSupabase } from '../models/supabaseClient'
import { getSessionToken } from './geminiController'
import { ERROR_MESSAGES } from './gmailController'

const SETTINGS = 'enabled, cv_id, country, city, remote, apply_mode, apply_max, apply_open, apply_failures, consent_at, pdf_for'

// Compte qui n'a encore rien réglé : tout est éteint.
const DEFAULTS = { enabled: false, cv_id: null, country: 'Cameroun', city: '', remote: true, apply_mode: 'off', apply_max: 5, apply_open: false, apply_failures: 0, consent_at: null, pdf_for: null }

/** Réglages du compte (éteints par défaut). */
export async function getMorningSettings() {
  const { data, error } = await getSupabase().from('auto_settings').select(SETTINGS).maybeSingle()
  if (error) throw new Error(`Chargement des réglages : ${error.message}`)
  return data || DEFAULTS
}

export async function saveMorningSettings(userId, settings) {
  const table = getSupabase().from('auto_settings')
  let { data, error } = await table.update(settings).eq('user_id', userId).select(SETTINGS).maybeSingle()
  // Première activation : la ligne n'existe pas encore.
  if (!error && !data) ({ data, error } = await table.insert({ user_id: userId, ...settings }).select(SETTINGS).single())
  if (error) throw new Error(`Enregistrement des réglages : ${error.message}`)
  return data
}

/** Derniers rapports terminés, le plus récent en premier. */
export async function listMorningReports(limit = 14) {
  const { data, error } = await getSupabase().from('auto_reports')
    .select('id, user_id, day, title, body, offers, email_status, created_at')
    .eq('status', 'done').order('day', { ascending: false }).limit(limit)
  if (error) throw new Error(`Chargement des rapports : ${error.message}`)
  return data || []
}

/** Rapport d'aujourd'hui, même encore en cours : { status, title, body }, ou null. */
export async function getTodayReport() {
  const { data, error } = await getSupabase().from('auto_reports').select('status, title, body').eq('day', new Date().toISOString().slice(0, 10)).maybeSingle()
  if (error) throw new Error(`Chargement du rapport : ${error.message}`)
  return data
}

/** Candidatures automatiques, les plus récentes en premier. */
export async function listAutoSends(limit = 60) {
  const { data, error } = await getSupabase().from('auto_sends')
    .select('id, mode, offer, url, to_email, score, status, subject, body, note, created_at, sent_at')
    .order('created_at', { ascending: false }).order('score', { ascending: false }).limit(limit)
  if (error) throw new Error(`Chargement des candidatures automatiques : ${error.message}`)
  return data || []
}

/** Retire une candidature prévue ou à valider, si elle n'est pas déjà partie. */
export async function removeQueuedSend(id) {
  const { error } = await getSupabase().from('auto_sends').delete().eq('id', id).in('status', ['queued', 'review'])
  if (error) throw new Error(`Retrait de la candidature : ${error.message}`)
}

async function askMorning(body) {
  const token = await getSessionToken()
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous.')
  const response = await fetch('/api/matin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body)
  }).catch(() => { throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion internet.') })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(ERROR_MESSAGES[data.code] || data.error || 'Le rapport n’a pas pu être préparé. Réessayez dans un instant.'), { code: data.code })
  return data
}

/** Exemple du rapport avec les réglages enregistrés : lit les sites maintenant, n'envoie rien. */
export const previewMorningReport = () => askMorning({})

/** Le serveur demande à Google si ce Gmail peut vraiment envoyer. Échoue sinon (voir needsGmail). */
export const checkGmail = () => askMorning({ action: 'gmail' })

/** Fait maintenant la recherche de 7 h si elle a manqué, ou la refait pour un nouvel envoi (`isNew`). Une minute environ. */
export const searchNow = (isNew = false) => askMorning({ action: 'search', isNew })

/** Annonce sans e-mail : le message à coller sur le site, { body, english }. */
export const prepareMessage = (offerId) => askMorning({ action: 'prepare', offerId })

/** Une vraie candidature, envoyée tout de suite à la personne elle-même. Renvoie { title, sample }. */
export const sendTrialEmail = () => askMorning({ action: 'trial' })

/** « Envoyer » d'une candidature à valider. Renvoie { status, note, applicationId }. */
export const sendReviewedApplication = (id, { subject, body }) => askMorning({ action: 'validate', id, subject, body })
