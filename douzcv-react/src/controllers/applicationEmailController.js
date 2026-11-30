/**
 * Emails de candidature.
 * Phase 1 : le message est préparé dans douzCv puis ouvert dans Gmail (compte de l'utilisateur),
 * et chaque envoi est consigné dans la table `application_emails`.
 */

import { getSupabase } from '../models/supabaseClient'

const stripHtml = (value = '') => value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').trim()

/** Objet et message proposés, à partir de la lettre de motivation si elle existe. */
export function buildDefaultEmail({ application, personalInfo = {}, coverLetter = {} }) {
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(Boolean).join(' ')
  const subject = `Candidature au poste de ${application.title}${application.company ? ` – ${application.company}` : ''}`
  const signature = [fullName, personalInfo.title, personalInfo.phone, personalInfo.email].filter(Boolean).join('\n')

  const letterBody = stripHtml(coverLetter.body || '')
  const body = letterBody
    ? [coverLetter.salutation || 'Madame, Monsieur,', letterBody, coverLetter.closing || 'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.', signature].join('\n\n')
    : [
        'Madame, Monsieur,',
        `Je vous adresse ma candidature au poste de ${application.title}${application.source ? `, publié sur ${application.source}` : ''}.`,
        personalInfo.title
          ? `${personalInfo.title} de profession, je serais ravi(e) de mettre mes compétences au service de ${application.company || 'votre entreprise'}.`
          : `Je serais ravi(e) de mettre mes compétences au service de ${application.company || 'votre entreprise'}.`,
        'Vous trouverez mon CV en pièce jointe. Je reste à votre disposition pour un entretien.',
        'Cordialement,',
        signature
      ].join('\n\n')

  return { subject, body }
}

/** Ouvre la fenêtre de rédaction Gmail du compte indiqué, déjà remplie. */
export function gmailComposeUrl({ to, subject, body, accountEmail }) {
  const params = new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body })
  if (accountEmail) params.set('authuser', accountEmail)
  return `https://mail.google.com/mail/?${params.toString()}`
}

/**
 * Ouvre Gmail (compte de l'utilisateur) avec un message prêt pour le recruteur,
 * puis consigne l'email dans l'historique (sans bloquer si l'enregistrement échoue).
 */
export function openGmailForApplication({ application, personalInfo, coverLetter, accountEmail, beforeRecord }) {
  const { subject, body } = buildDefaultEmail({ application, personalInfo, coverLetter })
  // Ouverture immédiate (dans le clic) pour ne pas être bloquée par le navigateur.
  window.open(gmailComposeUrl({ to: application.contactEmail, subject, body, accountEmail }), '_blank', 'noopener')
  Promise.resolve(beforeRecord?.())
    .then(() => recordApplicationEmail({ applicationId: application.id, to: application.contactEmail, subject, body }))
    .catch((error) => console.warn('[emails] Historique non enregistré :', error.message))
}

export async function recordApplicationEmail({ applicationId, to, subject, body, channel = 'gmail_compose' }) {
  const { data, error } = await getSupabase()
    .from('application_emails')
    .insert({ application_id: applicationId, to_email: to, subject, body, channel, status: 'opened' })
    .select()
    .single()
  if (error) throw new Error(`Enregistrement de l’email : ${error.message}`)
  return data
}
