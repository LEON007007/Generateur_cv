/**
 * Synchronisation entre le store local (Zustand) et Supabase.
 * Un utilisateur a pour l'instant un CV, une lettre de motivation et ses candidatures.
 */

import { getSignedImageUrl, isDataUrl } from './imageStorageController'

const APPLICATION_STATUSES = ['interested', 'applied', 'interview', 'offer', 'rejected']
const SPACINGS = ['compact', 'normal', 'spacious']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// Champs du store dont la modification déclenche un enregistrement.
export const SYNCED_KEYS = [
  'personalInfo', 'experiences', 'education', 'skills', 'languages',
  'applications', 'applicationCv', 'coverLetter',
  'selectedTemplate', 'accentColor', 'fontFamily', 'spacing'
]

export const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value)

function throwIfError({ error }, action) {
  if (error) throw new Error(`${action} : ${error.message}`)
}

// Une image du Storage (ou pas encore envoyée) n'est jamais copiée dans la ligne du CV.
function imageToStore(value, storagePath) {
  if (storagePath || isDataUrl(value)) return ''
  return value || ''
}

// Anciennes valeurs préremplies automatiquement par l'application (pas saisies par l'utilisateur).
// Elles sont vidées au chargement : l'aperçu les remplace par des exemples grisés.
const LEGACY_DEFAULTS = {
  experience: { title: 'Nouveau Poste', company: 'Entreprise', description: 'Description de vos missions et réalisations...' },
  education: { degree: 'Nouveau Diplôme', school: 'École / Université' },
  language: { name: 'Nouvelle Langue' },
  coverLetter: {
    salutation: 'Madame, Monsieur,',
    recipientName: 'Madame, Monsieur,',
    closing: "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."
  }
}

function stripDefaults(item, defaults) {
  const cleaned = { ...item }
  for (const [key, value] of Object.entries(defaults)) {
    if (cleaned[key] === value) cleaned[key] = ''
  }
  return cleaned
}

// ─── Conversions store ⇄ base ─────────────────────────────────────────────────

function applicationToRow(application, cvId) {
  return {
    id: application.id,
    cv_id: cvId,
    status: APPLICATION_STATUSES.includes(application.status) ? application.status : 'interested',
    title: (application.title || '').trim() || 'Offre sans titre',
    company: application.company || '',
    city: application.city || 'Cameroun',
    url: /^https?:\/\//i.test(application.url || '') ? application.url : null,
    source: application.source || null,
    description: application.description || '',
    published_at: DATE_RE.test(application.publishedAt || '') ? application.publishedAt : null,
    analysis: application.analysis && typeof application.analysis === 'object' ? application.analysis : null,
    applied_to_cv_at: application.appliedToCVAt || null,
    // Suivi
    job_offer_id: application.jobOfferId || null,
    contact_email: EMAIL_RE.test(application.contactEmail || '') ? application.contactEmail : null,
    applied_at: application.appliedAt || null,
    next_follow_up_at: DATE_RE.test(application.nextFollowUpAt || '') ? application.nextFollowUpAt : null,
    notes: application.notes || '',
    // Toutes les lignes d'un envoi groupé doivent avoir les mêmes colonnes.
    created_at: application.createdAt || new Date().toISOString()
  }
}

function rowToApplication(row) {
  return {
    id: row.id,
    status: row.status,
    title: row.title,
    company: row.company,
    city: row.city,
    url: row.url || '',
    source: row.source || undefined,
    description: row.description,
    publishedAt: row.published_at || '',
    analysis: row.analysis || undefined,
    appliedToCVAt: row.applied_to_cv_at || undefined,
    jobOfferId: row.job_offer_id || undefined,
    contactEmail: row.contact_email || '',
    appliedAt: row.applied_at || undefined,
    nextFollowUpAt: row.next_follow_up_at || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

// ─── Opérations ───────────────────────────────────────────────────────────────

/** Crée ou met à jour le profil à partir du compte Clerk. */
export async function ensureProfile(supabase, user) {
  const result = await supabase.from('profiles').upsert({
    id: user.id,
    full_name: user.fullName || '',
    email: user.primaryEmailAddress?.emailAddress || null,
    avatar_url: user.imageUrl || null
  })
  throwIfError(result, 'Création du profil')
}

/** Charge les données du compte. Renvoie null si le compte n'a encore rien enregistré. */
export async function loadCloudData(supabase) {
  const cvResult = await supabase.from('cvs').select('*').order('created_at').limit(1).maybeSingle()
  throwIfError(cvResult, 'Chargement du CV')
  const cv = cvResult.data
  if (!cv) return null

  const [letterResult, applicationsResult] = await Promise.all([
    supabase.from('cover_letters').select('*').order('created_at').limit(1).maybeSingle(),
    supabase.from('applications').select('*').order('created_at', { ascending: false })
  ])
  throwIfError(letterResult, 'Chargement de la lettre')
  throwIfError(applicationsResult, 'Chargement des candidatures')

  const content = cv.content || {}
  const personalInfo = { ...(content.personalInfo || {}) }
  const coverLetter = stripDefaults({ ...(letterResult.data?.content || {}) }, LEGACY_DEFAULTS.coverLetter)

  // Images stockées dans le Storage : on génère une URL signée pour l'affichage.
  if (personalInfo.avatarPath) {
    personalInfo.avatar = await getSignedImageUrl(supabase, 'avatars', personalInfo.avatarPath)
  }
  if (coverLetter.signatureImagePath) {
    coverLetter.signatureImage = await getSignedImageUrl(supabase, 'signatures', coverLetter.signatureImagePath)
  }

  return {
    ids: { cvId: cv.id, coverLetterId: letterResult.data?.id || crypto.randomUUID() },
    // Anciennes images enregistrées directement dans le CV : à déplacer vers le Storage.
    hasInlineImages: isDataUrl(personalInfo.avatar) || isDataUrl(coverLetter.signatureImage),
    state: {
      personalInfo,
      experiences: (content.experiences || []).map((item) => stripDefaults(item, LEGACY_DEFAULTS.experience)),
      education: (content.education || []).map((item) => stripDefaults(item, LEGACY_DEFAULTS.education)),
      skills: content.skills || [],
      languages: (content.languages || []).map((item) => stripDefaults(item, LEGACY_DEFAULTS.language)),
      selectedTemplate: cv.template,
      accentColor: cv.accent_color,
      fontFamily: cv.font_family,
      spacing: cv.spacing,
      applicationCv: cv.is_application_cv
        ? {
            name: `${personalInfo.firstName || ''} ${personalInfo.lastName || ''}`.trim(),
            title: personalInfo.title || '',
            template: cv.template,
            selectedAt: cv.application_cv_selected_at
          }
        : null,
      coverLetter,
      applications: (applicationsResult.data || []).map(rowToApplication),
      lastSavedAt: cv.updated_at
    }
  }
}

/** Enregistre l'état local complet dans Supabase. */
export async function saveCloudData(supabase, state, { cvId, coverLetterId }, userId) {
  const cvResult = await supabase.from('cvs').upsert({
    id: cvId,
    template: state.selectedTemplate || "L'Exécutif",
    accent_color: /^#[0-9a-f]{6}$/i.test(state.accentColor || '') ? state.accentColor : '#1B3041',
    font_family: state.fontFamily || 'Inter',
    spacing: SPACINGS.includes(state.spacing) ? state.spacing : 'normal',
    content: {
      // Seul le chemin de la photo est enregistré : l'URL signée est temporaire.
      personalInfo: { ...state.personalInfo, avatar: imageToStore(state.personalInfo?.avatar, state.personalInfo?.avatarPath) },
      experiences: state.experiences,
      education: state.education,
      skills: state.skills,
      languages: state.languages
    },
    is_application_cv: Boolean(state.applicationCv),
    application_cv_selected_at: state.applicationCv?.selectedAt || null
  })
  throwIfError(cvResult, 'Enregistrement du CV')

  const letterResult = await supabase.from('cover_letters').upsert({
    id: coverLetterId,
    cv_id: cvId,
    content: {
      ...(state.coverLetter || {}),
      signatureImage: imageToStore(state.coverLetter?.signatureImage, state.coverLetter?.signatureImagePath)
    }
  })
  throwIfError(letterResult, 'Enregistrement de la lettre')

  const applications = (state.applications || []).filter((application) => isUuid(application.id))
  if (applications.length) {
    const upsertResult = await supabase.from('applications')
      .upsert(applications.map((application) => applicationToRow(application, cvId)))
    throwIfError(upsertResult, 'Enregistrement des candidatures')
  }

  // Supprime côté serveur les candidatures retirées localement.
  let deletion = supabase.from('applications').delete().eq('user_id', userId)
  if (applications.length) {
    deletion = deletion.not('id', 'in', `(${applications.map((application) => application.id).join(',')})`)
  }
  throwIfError(await deletion, 'Suppression des candidatures')
}
