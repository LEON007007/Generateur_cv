/**
 * Un CV ne sert à postuler (ou à être montré aux recruteurs) que s'il est rempli à 100 %.
 * Règle unique, sans dépendance : l'application et le serveur (matin.controller.js) lisent ce même fichier.
 * La base a la même (cv_complet, supabase/migrations/20261229030000_cv_complet_obligatoire.sql) : changer les deux ensemble.
 */

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const stripHtml = (value) => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim()
const filled = (value) => Boolean(String(value ?? '').trim())

export const MIN_SKILLS = 3

export function getCvCompleteness(cv) {
  const info = cv?.personalInfo || {}
  const [experiences, education, skills] = [cv?.experiences, cv?.education, cv?.skills].map((list) => (Array.isArray(list) ? list : []))
  // Une ligne ajoutée mais laissée vide ne compte pas.
  const hasExperience = experiences.some((item) => filled(item?.title) && filled(item?.company) && filled(item?.startDate) && stripHtml(item?.description).length > 20)
  const hasEducation = education.some((item) => filled(item?.degree) && filled(item?.school))
  const hasEmail = EMAIL_RE.test(String(info.email || '').trim())
  const hasPhone = String(info.phone || '').replace(/\D/g, '').length >= 8
  const checks = [
    { id: 'name', label: 'Prénom et nom', ok: filled(info.firstName) && filled(info.lastName) },
    { id: 'title', label: 'Titre professionnel', ok: filled(info.title) },
    { id: 'email', label: hasEmail || !filled(info.email) ? 'Adresse e-mail' : 'Adresse e-mail valide', ok: hasEmail },
    { id: 'phone', label: hasPhone || !filled(info.phone) ? 'Téléphone' : 'Numéro de téléphone entier', ok: hasPhone },
    { id: 'summary', label: 'Résumé professionnel', ok: stripHtml(info.summary).length > 0 },
    { id: 'experience', label: hasExperience || !experiences.length ? 'Au moins une expérience' : 'Une expérience entière : poste, entreprise, date, missions', ok: hasExperience },
    { id: 'education', label: hasEducation || !education.length ? 'Au moins une formation' : 'Une formation entière : diplôme et école', ok: hasEducation },
    { id: 'skills', label: `Au moins ${MIN_SKILLS} compétences`, ok: skills.filter(filled).length >= MIN_SKILLS }
  ]
  const done = checks.filter((check) => check.ok).length
  return {
    checks,
    done,
    total: checks.length,
    percent: Math.round((done / checks.length) * 100),
    complete: done === checks.length
  }
}

/** À appeler avant toute action qui envoie ou montre un CV à un recruteur. */
export function requireCompleteCv(cv) {
  const { complete, percent, checks } = getCvCompleteness(cv)
  if (complete) return
  const missing = checks.filter((check) => !check.ok).map((check) => check.label)
  throw Object.assign(new Error(`Ce CV est rempli à ${percent} %. Terminez-le d’abord dans l’éditeur. Il manque : ${missing.join(', ')}.`), { code: 'CV_INCOMPLETE' })
}
