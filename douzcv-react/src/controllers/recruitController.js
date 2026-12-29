/**
 * Espace recrutement. Les CV partagés (`public_cvs`) sont des copies : les CV privés restent privés.
 * Les profils des autres et les messages ne passent que par les fonctions recrut_* de la base, qui vérifient tout
 * (voir supabase/migrations/20261228100000_espace_recrutement.sql).
 */
import { getSupabase } from '../models/supabaseClient'
import { toPublicRow } from '../models/recruit'
import { requireCompleteCv } from './cvCompletenessController'
import { generateWithGemini } from './geminiController'
import { notifyMessage } from './pushController'

const PHOTO_SIZE = 240
const PHOTO_MAX_CHARS = 40000 // limite de la base
export const PAGE_SIZE = 10

// Les refus écrits dans nos fonctions sont en français ; le reste est une panne technique.
const OWN_ERRORS = new Set(['42501', '22023', '54000'])
function unwrap({ data, error }) {
  if (!error) return data
  console.warn('[recrutement]', error.code, error.message)
  throw new Error(OWN_ERRORS.has(error.code) ? error.message : 'Connexion impossible pour le moment. Réessayez.')
}
const call = async (name, params) => unwrap(await getSupabase().rpc(name, params))

// Petite copie de la photo, enregistrée avec le CV partagé : le dossier privé reste fermé.
async function smallPhoto(path) {
  if (!path) return ''
  const { data, error } = await getSupabase().storage.from('avatars').download(path)
  if (error) {
    if (/not found/i.test(error.message)) return ''
    throw new Error('Votre photo n’a pas pu être copiée. Réessayez.')
  }
  const image = await createImageBitmap(data)
  const scale = Math.min(1, PHOTO_SIZE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return [0.82, 0.6, 0.35].map((quality) => canvas.toDataURL('image/jpeg', quality)).find((url) => url.length <= PHOTO_MAX_CHARS) || ''
}

/** Mes CV visibles dans Recrutement. */
export const listMySharedCvs = async () => unwrap(await getSupabase().from('public_cvs').select('*').order('updated_at', { ascending: false }))

/** Partage un CV privé rempli à 100 %, ou met à jour la copie déjà partagée. */
export async function shareCv(savedCv) {
  requireCompleteCv(savedCv.cv)
  const row = toPublicRow(savedCv, await smallPhoto(savedCv.cv.personalInfo.avatarPath))
  return unwrap(await getSupabase().from('public_cvs').upsert(row, { onConflict: 'source_cv_id' }).select().single())
}

export const unshareCv = async (id) => unwrap(await getSupabase().from('public_cvs').delete().eq('id', id))

// Noms de métiers proches du mot cherché. Seul ce mot part à l'IA, jamais un CV ni un nom de candidat.
const relatedJobs = new Map()
async function jobsLike(job) {
  const key = job.toLowerCase()
  if (relatedJobs.has(key)) return relatedJobs.get(key)
  const answer = generateWithGemini({
    prompt: `Métier ou service cherché : ${JSON.stringify(job)}. Donne 5 autres intitulés courants en français pour le même travail ou un travail très proche. Réponds en JSON : {"metiers": ["..."]}`,
    systemInstruction: 'Tu connais les intitulés de métiers utilisés en Afrique francophone. Réponds seulement en JSON.',
    maxOutputTokens: 200,
    json: true
  }).then((text) => {
    const { metiers } = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    const jobs = metiers.filter((name) => typeof name === 'string' && name.trim()).slice(0, 5).map((name) => name.slice(0, 80))
    relatedJobs.set(key, jobs)
    return jobs
  }).catch(() => [])
  // L'IA est un plus : au bout de 5 s, la recherche part avec le mot seul.
  return Promise.race([answer, new Promise((resolve) => { window.setTimeout(resolve, 5000, []) })])
}

/** Profils du plus proche au moins proche. `jobs` est rendu pour demander la suite sans refaire appel à l'IA. */
export async function searchProfiles(filters, { offset = 0, jobs } = {}) {
  const names = jobs || [filters.job.trim(), ...await jobsLike(filters.job.trim())]
  const rows = await call('recrut_search', {
    p_jobs: names, p_city: filters.city.trim(), p_years: filters.years, p_skills: filters.skills, p_languages: filters.languages, p_offset: offset
  })
  return { rows, jobs: names, total: rows[0]?.total ?? offset }
}

// shortcut: 100 discussions et 200 derniers messages affichés, paginer si l'usage grandit.
export const listConversations = async () => unwrap(await getSupabase().from('conversations').select('*').order('last_message_at', { ascending: false }).limit(100))
export const listMessages = async (conversationId) => unwrap(await getSupabase().from('messages').select('id,sender_id,body,created_at')
  .eq('conversation_id', conversationId).order('id', { ascending: false }).limit(200)).reverse()

export async function startChat(publicCvId, subject, body) {
  const id = await call('recrut_start', { p_public_cv: publicCvId, p_subject: subject, p_body: body })
  notifyMessage(id)
  return id
}
export async function sendMessage(id, body) {
  await call('recrut_send', { p_conversation: id, p_body: body })
  notifyMessage(id)
}
export const markChatRead = (id) => call('recrut_read', { p_conversation: id })
export const blockChat = (id) => call('recrut_block', { p_conversation: id })
export const reportChat = (id, reason) => call('recrut_report', { p_conversation: id, p_reason: reason })

export const listBlocked = async () => unwrap(await getSupabase().from('chat_blocks').select('blocked_id')).map((row) => row.blocked_id)
export const unblock = async (userId) => unwrap(await getSupabase().from('chat_blocks').delete().eq('blocked_id', userId))
