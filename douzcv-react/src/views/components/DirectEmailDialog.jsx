import React, { useState } from 'react'
import { ArrowLeft, ArrowRight, AtSign, Loader2, Sparkles } from 'lucide-react'
import { buildCandidateProfile, companyFromEmail, draftApplicationEmail, parseEmails } from '../../controllers/applicationController'
import { buildDefaultEmail } from '../../controllers/applicationEmailController'
import { hasLetterContent } from '../../controllers/savedCvPdfController'
import { EMAIL_RE } from '../../controllers/cloudSyncController'
import AppDialog from './AppDialog'

/**
 * Envoi direct : l'utilisateur donne seulement les adresses, répond à trois questions,
 * puis l'IA rédige le mail. onReady({ to, subject, body, title, company, detail, aiFailed }) ouvre l'aperçu.
 */
export default function DirectEmailDialog({ savedCv, onClose, onReady }) {
  const [step, setStep] = useState('emails')
  const [emailsText, setEmailsText] = useState('')
  const [answers, setAnswers] = useState({ company: '', title: '', detail: '' })
  const [state, setState] = useState({ busy: false, error: '' })

  const emails = parseEmails(emailsText)
  const invalid = emails.filter((email) => !EMAIL_RE.test(email))
  const set = (field) => (event) => setAnswers({ ...answers, [field]: event.target.value })

  const goToQuestions = (event) => {
    event.preventDefault()
    if (!emails.length) return setState({ busy: false, error: 'Saisissez au moins une adresse e-mail.' })
    if (invalid.length) return setState({ busy: false, error: `Adresse invalide : ${invalid.join(', ')}` })
    setState({ busy: false, error: '' })
    if (!answers.company) setAnswers((current) => ({ ...current, company: companyFromEmail(emails[0]) }))
    setStep('questions')
  }

  const draft = async (event) => {
    event.preventDefault()
    const title = answers.title.trim()
    const company = answers.company.trim()
    const detail = answers.detail.trim()
    if (!title || !company) return setState({ busy: false, error: 'Indiquez l’entreprise et le poste visé.' })
    setState({ busy: true, error: '' })
    const personalInfo = savedCv?.cv?.personalInfo || {}
    const application = {
      title,
      company,
      description: detail ? `Précision du candidat : ${detail}` : 'Candidature envoyée directement à l’entreprise, sans annonce détaillée.'
    }
    let text
    let aiFailed = false
    try {
      text = await draftApplicationEmail({
        application,
        profile: buildCandidateProfile(savedCv?.cv || {}),
        personalInfo,
        withCoverLetter: hasLetterContent(savedCv?.coverLetter)
      })
    } catch (error) {
      // L'IA est indisponible : modèle de secours, que l'utilisateur relit dans l'aperçu.
      console.warn('[envoi direct] Rédaction IA indisponible :', error.message)
      text = buildDefaultEmail({ application, personalInfo })
      aiFailed = true
    }
    setState({ busy: false, error: '' })
    onReady({ to: emails, subject: text.subject || `Candidature – ${title} – ${company}`, body: text.body, title, company, detail, aiFailed })
  }

  if (step === 'emails') {
    return (
      <AppDialog
        title="Envoi direct"
        description="Écrivez directement à une entreprise, sans passer par les offres."
        onClose={onClose}
        size="md"
        footer={(
          <>
            <button type="button" className="app-btn app-btn--ghost" onClick={onClose}>Annuler</button>
            <button type="submit" form="direct-email-addresses" className="app-btn app-btn--primary" disabled={!emails.length}>
              Continuer <ArrowRight size={16} aria-hidden="true" />
            </button>
          </>
        )}
      >
        <form id="direct-email-addresses" className="direct-email" onSubmit={goToQuestions}>
          <label className="app-field">
            <span>Adresse(s) e-mail de l’entreprise</span>
            <textarea
              data-autofocus
              rows={3}
              inputMode="email"
              autoCapitalize="off"
              spellCheck={false}
              value={emailsText}
              onChange={(event) => setEmailsText(event.target.value)}
              placeholder="recrutement@entreprise.cm, rh@entreprise.cm"
              aria-describedby="direct-email-hint"
              aria-invalid={invalid.length > 0}
            />
          </label>
          <p id="direct-email-hint" className="direct-email-hint">Une ou plusieurs adresses, séparées par une virgule ou un retour à la ligne. Chaque adresse reçoit son propre e-mail.</p>
          {emails.length > 0 && (
            <ul className="direct-email-chips" aria-label="Adresses reconnues">
              {emails.map((email) => (
                <li key={email} className={EMAIL_RE.test(email) ? '' : 'is-invalid'}><AtSign size={13} aria-hidden="true" /> {email}</li>
              ))}
            </ul>
          )}
          {state.error && <p className="app-field-error" role="alert">{state.error}</p>}
        </form>
      </AppDialog>
    )
  }

  return (
    <AppDialog
      title="Trois questions"
      description={`Pour ${emails.join(', ')}`}
      onClose={onClose}
      busy={state.busy}
      size="md"
      footer={(
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={() => setStep('emails')} disabled={state.busy}>
            <ArrowLeft size={16} aria-hidden="true" /> Retour
          </button>
          <button type="submit" form="direct-email-questions" className="app-btn app-btn--primary" disabled={state.busy || !savedCv}>
            {state.busy ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
            {state.busy ? 'Rédaction…' : savedCv ? 'Rédiger le mail' : 'Chargement du CV…'}
          </button>
        </>
      )}
    >
      <form id="direct-email-questions" className="direct-email" onSubmit={draft}>
        <label className="app-field">
          <span>1. Nom de l’entreprise</span>
          <input data-autofocus={!answers.company || undefined} value={answers.company} onChange={set('company')} maxLength={120} placeholder="Ex. : Orange Cameroun" required />
        </label>
        <label className="app-field">
          <span>2. Poste visé</span>
          <input data-autofocus={(answers.company && !answers.title) || undefined} value={answers.title} onChange={set('title')} maxLength={120} placeholder="Ex. : Comptable" required />
        </label>
        <label className="app-field">
          <span>3. Un détail à mentionner <em>(facultatif)</em></span>
          <textarea rows={3} value={answers.detail} onChange={set('detail')} maxLength={400} placeholder="Ex. : offre vue sur Facebook, disponible dès janvier, recommandé par M. Ndi…" />
        </label>
        {state.error && <p className="app-field-error" role="alert">{state.error}</p>}
      </form>
    </AppDialog>
  )
}
