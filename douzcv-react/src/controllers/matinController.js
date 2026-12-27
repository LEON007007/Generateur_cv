/** « Chaque matin » : réglages et rapports quotidiens (tables auto_settings et auto_reports, écrites par le serveur pour les rapports). */
import { getSupabase } from '../models/supabaseClient'
import { getSessionToken } from './geminiController'

const SETTINGS = 'enabled, cv_id, country, city, remote, apply_mode, apply_max, consent_at, pdf_for'

/** Réglages du compte, ou null si la fonction n'est pas encore ouverte à ce compte. */
export async function getMorningSettings() {
  const { data, error } = await getSupabase().from('auto_settings').select(SETTINGS).maybeSingle()
  if (error) throw new Error(`Chargement des réglages : ${error.message}`)
  return data
}

export async function saveMorningSettings(userId, settings) {
  const { data, error } = await getSupabase().from('auto_settings').update(settings).eq('user_id', userId).select(SETTINGS).single()
  if (error) throw new Error(`Enregistrement des réglages : ${error.message}`)
  return data
}

/** Derniers rapports terminés, le plus récent en premier. */
export async function listMorningReports(limit = 14) {
  const { data, error } = await getSupabase().from('auto_reports')
    .select('id, user_id, day, title, body, email_status, created_at')
    .eq('status', 'done').order('day', { ascending: false }).limit(limit)
  if (error) throw new Error(`Chargement des rapports : ${error.message}`)
  return data || []
}

/** Candidatures automatiques, les plus récentes en premier. */
export async function listAutoSends(limit = 60) {
  const { data, error } = await getSupabase().from('auto_sends')
    .select('id, mode, offer, url, to_email, score, status, subject, body, note, created_at, sent_at')
    .order('created_at', { ascending: false }).order('score', { ascending: false }).limit(limit)
  if (error) throw new Error(`Chargement des candidatures automatiques : ${error.message}`)
  return data || []
}

/** Retire une candidature prévue, si elle n'est pas déjà partie. */
export async function removeQueuedSend(id) {
  const { error } = await getSupabase().from('auto_sends').delete().eq('id', id).eq('status', 'queued')
  if (error) throw new Error(`Retrait de la candidature : ${error.message}`)
}

/** Exemple du rapport avec les réglages enregistrés : lit les sites maintenant, n'envoie rien. */
export async function previewMorningReport() {
  const token = await getSessionToken()
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous.')
  const response = await fetch('/api/matin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: '{}'
  }).catch(() => { throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion internet.') })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Le rapport n’a pas pu être préparé. Réessayez dans un instant.')
  return data
}
