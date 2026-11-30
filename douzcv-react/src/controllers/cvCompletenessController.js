// Vérifie qu'un CV contient le minimum attendu avant de débloquer l'espace Candidatures.

const stripHtml = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim()

export const MIN_SKILLS = 3

export function getCvCompleteness({ personalInfo = {}, experiences = [], education = [], skills = [] }) {
  const checks = [
    { id: 'name', label: 'Prénom et nom', ok: Boolean(personalInfo.firstName?.trim() && personalInfo.lastName?.trim()) },
    { id: 'title', label: 'Titre professionnel', ok: Boolean(personalInfo.title?.trim()) },
    { id: 'email', label: 'Adresse e-mail', ok: Boolean(personalInfo.email?.trim()) },
    { id: 'phone', label: 'Téléphone', ok: Boolean(personalInfo.phone?.trim()) },
    { id: 'summary', label: 'Résumé professionnel', ok: stripHtml(personalInfo.summary).length > 0 },
    { id: 'experience', label: 'Au moins une expérience', ok: experiences.length > 0 },
    { id: 'education', label: 'Au moins une formation', ok: education.length > 0 },
    { id: 'skills', label: `Au moins ${MIN_SKILLS} compétences`, ok: skills.length >= MIN_SKILLS }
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
