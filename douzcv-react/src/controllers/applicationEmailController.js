/**
 * Emails de candidature.
 * Le message est préparé ici, envoyé avec le Gmail de l'utilisateur (gmailController),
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
          ? `Mon métier : ${personalInfo.title}. J’aimerais l’exercer chez ${application.company || 'vous'}, et vous montrer ce que j’y apporterais.`
          : `J’aimerais rejoindre ${application.company || 'votre entreprise'}, et vous montrer ce que j’y apporterais.`,
        'Mon CV, joint à ce message, vous dira ce que j’ai déjà fait. Je vous raconterai le reste de vive voix, au jour qui vous conviendra.',
        'Cordialement,',
        signature
      ].join('\n\n')

  return { subject, body }
}

export async function recordApplicationEmail({
  applicationId = null, to, subject, body, channel = 'gmail_compose', status = 'opened',
  gmailMessageId = null, cvId = null, attachments = [], sentAt = null
}) {
  const { data, error } = await getSupabase()
    .from('application_emails')
    .insert({
      application_id: applicationId,
      to_email: to,
      subject,
      body,
      channel,
      status,
      gmail_message_id: gmailMessageId,
      cv_id: cvId,
      attachments,
      sent_at: sentAt
    })
    .select()
    .single()
  if (error) throw new Error(`Enregistrement de l’email : ${error.message}`)
  return data
}

/** Texte d'un e-mail envoyé : lu à l'ouverture seulement, la liste reste légère. */
export async function getEmailBody(id) {
  const { data, error } = await getSupabase().from('application_emails').select('body').eq('id', id).single()
  if (error) throw new Error(`Chargement du message : ${error.message}`)
  return data.body || ''
}

/** Historique des e-mails du compte (le plus récent en premier). */
export async function listSentEmails() {
  const { data, error } = await getSupabase()
    .from('application_emails')
    .select('id, to_email, subject, channel, status, created_at, sent_at, attachments, application_id, cvs(title), applications(title, company)')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(`Chargement des e-mails : ${error.message}`)
  return data || []
}
