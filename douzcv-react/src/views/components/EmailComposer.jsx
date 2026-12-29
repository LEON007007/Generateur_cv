import React, { useEffect, useMemo, useState } from 'react'
import { useUser } from '@clerk/react'
import { AlertTriangle, CheckCircle2, FileText, Loader2, Mail, Paperclip, Send } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { buildDefaultEmail } from '../../controllers/applicationEmailController'
import { requireCompleteCv } from '../../controllers/cvCompletenessController'
import { getGmailStatus, MAX_ATTACHMENTS_BYTES, needsGmail, sendEmail } from '../../controllers/gmailController'
import { getSavedCv } from '../../controllers/savedCvController'
import { renderLetterPdf, renderSavedCvPdfs } from '../../controllers/savedCvPdfController'
import { withSignature } from '../../controllers/savedLetterController'
import { adaptLetter } from '../../models/savedLetters'
import { EMAIL_RE } from '../../controllers/cloudSyncController'
import AppDialog from './AppDialog'
import { parseEmails } from '../../controllers/applicationController'
import GmailConnectDialog from './GmailConnectDialog'
import LetterPicker from './LetterPicker'
import AiLogo from './AiLogo'

const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`)

// Objet et message proposés (offre précise ou candidature spontanée).
function defaultDraft(application, personalInfo, coverLetter) {
  if (application) return buildDefaultEmail({ application, personalInfo, coverLetter })
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(Boolean).join(' ')
  const signature = [fullName, personalInfo.title, personalInfo.phone, personalInfo.email].filter(Boolean).join('\n')
  return {
    subject: personalInfo.title ? `Candidature – ${personalInfo.title}` : 'Candidature',
    body: ['Madame, Monsieur,', 'Je vous adresse ma candidature. Mon CV, joint à ce message, vous dira ce que j’ai déjà fait.', 'Je vous raconterai le reste de vive voix, au jour qui vous conviendra.', 'Cordialement,', signature].join('\n\n')
  }
}

/**
 * Fenêtre d'envoi d'un e-mail depuis le Gmail de l'utilisateur, CV (et lettre) de Mes CV joints en PDF.
 * application : candidature visée, ou null pour un e-mail libre.
 * draft : { to: [adresses], subject, body, company, aiFailed } déjà rédigé (envoi direct), ou absent.
 */
export default function EmailComposer({ application, applicationCv, draft, onClose, onSent }) {
  const { user } = useUser()
  const guestUser = useCVStore((state) => state.guestUser)
  const flush = useSyncStatus((state) => state.flush)
  const gmail = getGmailStatus(user)

  const [savedCv, setSavedCv] = useState(null)
  const [form, setForm] = useState({ to: draft?.to.join(', ') || application?.contactEmail || '', subject: '', text: '' })
  const [files, setFiles] = useState(null) // null = préparation en cours
  const [selected, setSelected] = useState({})
  const [state, setState] = useState({ busy: false, error: '', sentTo: '' })
  const [picked, setPicked] = useState(null) // lettre choisie : { title, before } ; before = de quoi annuler
  const [isConnectOpen, setIsConnectOpen] = useState(false)
  // Le serveur vient de dire que Google refuse : il faut reconnecter ce Gmail avant de renvoyer.
  const [isRefused, setIsRefused] = useState(false)
  const isGmailReady = gmail.connected && !isRefused

  // CV des candidatures + message proposé + pièces jointes PDF.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const cv = await getSavedCv(applicationCv.cvId)
        if (!cv) throw new Error('Le CV des candidatures n’existe plus. Choisissez-en un autre dans Mes CV.')
        if (cancelled) return
        requireCompleteCv(cv.cv)
        setSavedCv(cv)
        const proposed = draft || defaultDraft(application, cv.cv.personalInfo, cv.coverLetter)
        setForm((current) => ({ ...current, subject: current.subject || proposed.subject, text: current.text || proposed.body }))
        const pdfs = await renderSavedCvPdfs(cv, { guestUser })
        if (cancelled) return
        setFiles(pdfs)
        setSelected(Object.fromEntries(pdfs.map((file) => [file.kind, true])))
      } catch (error) {
        if (!cancelled) {
          setFiles([])
          setState((current) => ({ ...current, error: error.message }))
        }
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Une lettre de Mes lettres remplace le message et la lettre jointe, au nom de cette entreprise.
  const pickLetter = async (letter) => {
    const target = application || draft || {}
    const coverLetter = await withSignature(adaptLetter(letter.coverLetter, { company: target.company, title: target.title }))
    const { personalInfo, selectedTemplate } = savedCv.cv
    const pdf = await renderLetterPdf(coverLetter, personalInfo, { guestUser, template: selectedTemplate })
    const { body } = buildDefaultEmail({ application: { title: coverLetter.jobTitle, company: coverLetter.companyName }, personalInfo, coverLetter })
    setPicked({ title: letter.title, before: { text: form.text, files, selected } })
    setForm((current) => ({ ...current, text: body }))
    setFiles([...files.filter((file) => file.kind !== 'letter'), pdf])
    setSelected((current) => ({ ...current, letter: true }))
  }

  const undoLetter = () => {
    const { text, files: previousFiles, selected: previousSelected } = picked.before
    setForm((current) => ({ ...current, text }))
    setFiles(previousFiles)
    setSelected(previousSelected)
    setPicked(null)
  }

  const attachments = useMemo(() => (files || []).filter((file) => selected[file.kind]), [files, selected])
  const totalBytes = attachments.reduce((sum, file) => sum + file.blob.size, 0)
  const tooHeavy = totalBytes > MAX_ATTACHMENTS_BYTES
  const recipients = parseEmails(form.to)
  const recipientValid = recipients.length > 0 && recipients.every((email) => EMAIL_RE.test(email))

  const submit = async (event) => {
    event.preventDefault()
    if (!recipientValid) {
      setState({ busy: false, error: 'Saisissez une ou plusieurs adresses e-mail valides, séparées par une virgule.', sentTo: '' })
      return
    }
    if (tooHeavy) return
    setState({ busy: true, error: '', sentTo: '' })
    const sent = []
    try {
      // La candidature doit exister en base avant d'y rattacher l'e-mail.
      await flush()
      // Un e-mail par adresse : chaque destinataire ne voit pas les autres.
      for (const to of recipients) {
        await sendEmail({
          to,
          subject: form.subject,
          text: form.text,
          attachments,
          applicationId: application?.id || null,
          cvId: savedCv?.id || null
        })
        sent.push(to)
      }
      setState({
        busy: false,
        error: '',
        sentTo: sent.join(', '),
        sentSubject: form.subject,
        sentFiles: attachments.map((file) => file.filename)
      })
      onSent?.(application, sent)
    } catch (error) {
      if (needsGmail(error)) setIsRefused(true)
      // Envoi partiel : on retire les adresses déjà servies pour ne pas les renvoyer.
      if (sent.length) {
        setForm((current) => ({ ...current, to: recipients.filter((email) => !sent.includes(email)).join(', ') }))
        onSent?.(application, sent)
      }
      setState({ busy: false, error: sent.length ? `Envoyé à ${sent.join(', ')}. ${error.message}` : error.message, sentTo: '' })
    }
  }

  // Explication de l'avertissement Google à la place du formulaire, avant la redirection.
  if (isConnectOpen) {
    return <GmailConnectDialog returnPath="/candidatures" onClose={() => setIsConnectOpen(false)} />
  }

  if (state.sentTo) {
    return (
      <AppDialog
        title="E-mail envoyé"
        onClose={onClose}
        footer={<button type="button" className="app-btn app-btn--primary email-sent-close" data-autofocus onClick={onClose}>Terminé</button>}
      >
        <div className="email-sent">
          <div className="email-sent-badge" aria-hidden="true"><Send size={26} /></div>
          <p className="email-sent-lead">Votre candidature est partie.</p>

          <dl className="email-sent-route">
            <div>
              <dt>À</dt>
              <dd>{state.sentTo}</dd>
            </div>
            <div>
              <dt>De</dt>
              <dd>{gmail.email}</dd>
            </div>
            {state.sentSubject && (
              <div>
                <dt>Objet</dt>
                <dd>{state.sentSubject}</dd>
              </div>
            )}
          </dl>

          {state.sentFiles?.length > 0 && (
            <ul className="email-sent-files" aria-label="Pièces jointes envoyées">
              {state.sentFiles.map((name) => (
                <li key={name}><FileText size={14} aria-hidden="true" /> {name}</li>
              ))}
            </ul>
          )}

          <p className="email-sent-note">
            <CheckCircle2 size={15} aria-hidden="true" /> Retrouvez-le dans vos « Envoyés » Gmail et dans l’onglet E-mails.
          </p>
        </div>
      </AppDialog>
    )
  }

  return (
    <AppDialog
      title={draft ? `Envoi direct : ${draft.company}` : application ? `Postuler : ${application.title}` : 'Nouvel e-mail'}
      onClose={onClose}
      busy={state.busy}
      size="md"
      footer={isGmailReady ? (
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={onClose} disabled={state.busy}>Annuler</button>
          <button type="submit" form="email-composer-form" className="app-btn app-btn--primary" disabled={state.busy || !files?.length || tooHeavy}>
            {state.busy ? <Loader2 size={16} className="spin-animate" /> : <Send size={16} />} Envoyer{recipients.length > 1 ? ` (${recipients.length})` : ''}
          </button>
        </>
      ) : null}
    >
      <form id="email-composer-form" className="email-composer" onSubmit={submit}>
        {draft && !picked && (
          <p className={`email-composer-draft-note${draft.aiFailed ? ' is-fallback' : ''}`}>
            <AiLogo size={22} />
            {draft.aiFailed ? 'IA indisponible : voici un modèle simple. Relisez-le avant l’envoi.' : 'Texte rédigé par l’IA. Relisez-le et modifiez-le si besoin.'}
          </p>
        )}
        <div className="email-composer-from">
          <span className="email-composer-label">De</span>
          {isGmailReady ? (
            <span className="email-composer-sender"><Mail size={15} aria-hidden="true" /> {gmail.email}</span>
          ) : (
            <div className="email-composer-connect">
              <p>Connectez votre Gmail : l’e-mail partira de votre adresse et apparaîtra dans vos « Envoyés ».</p>
              <button type="button" className="app-btn app-btn--yellow" onClick={() => setIsConnectOpen(true)} disabled={state.busy}>
                <Mail size={16} aria-hidden="true" /> Connecter Gmail
              </button>
            </div>
          )}
        </div>

        <label className="app-field">
          <span>À{recipients.length > 1 ? ` (${recipients.length} e-mails séparés)` : ''}</span>
          <input
            type="email"
            multiple
            inputMode="email"
            data-autofocus={!form.to || undefined}
            value={form.to}
            onChange={(event) => setForm({ ...form, to: event.target.value })}
            placeholder="recrutement@entreprise.cm"
            aria-invalid={Boolean(form.to) && !recipientValid}
            required
          />
        </label>
        <label className="app-field">
          <span>Objet</span>
          <input value={form.subject} maxLength={200} onChange={(event) => setForm({ ...form, subject: event.target.value })} required />
        </label>
        {picked ? (
          <p className="mycv-notice letter-picked" role="status">
            <span>{`« ${picked.title} » utilisée. Relisez le message avant l’envoi.`}</span>
            <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={undoLetter} disabled={state.busy}>Annuler</button>
          </p>
        ) : <LetterPicker onPick={pickLetter} disabled={!savedCv || !files?.length || state.busy} />}
        <label className="app-field">
          <span>Message</span>
          <textarea value={form.text} rows={9} onChange={(event) => setForm({ ...form, text: event.target.value })} required />
        </label>

        <fieldset className="email-composer-files">
          <legend><Paperclip size={15} aria-hidden="true" /> Pièces jointes {savedCv && <span>· {savedCv.title}</span>}</legend>
          {files === null ? (
            <p className="app-dialog-text" role="status"><Loader2 size={15} className="spin-animate" /> Préparation des PDF…</p>
          ) : files.length === 0 ? (
            <p className="app-dialog-text">Aucune pièce jointe disponible.</p>
          ) : (
            files.map((file) => (
              <label key={file.kind} className="email-composer-file">
                <input type="checkbox" checked={Boolean(selected[file.kind])} onChange={(event) => setSelected({ ...selected, [file.kind]: event.target.checked })} />
                <FileText size={16} aria-hidden="true" />
                <span className="email-composer-file-name">{file.filename}</span>
                <span className="email-composer-file-size">{formatSize(file.blob.size)}</span>
              </label>
            ))
          )}
          {files?.length > 0 && !selected.cv && <p className="app-field-error" role="status"><AlertTriangle size={14} aria-hidden="true" /> Votre CV n’est pas joint à ce message.</p>}
          {tooHeavy && (
            <p className="app-field-error" role="alert"><AlertTriangle size={14} aria-hidden="true" /> {formatSize(totalBytes)} : les pièces jointes ne doivent pas dépasser 3 Mo.</p>
          )}
        </fieldset>

        {state.error && <p className="app-field-error" role="alert">{state.error}</p>}
      </form>
    </AppDialog>
  )
}
