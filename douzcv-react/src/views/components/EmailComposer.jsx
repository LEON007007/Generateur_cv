import React, { useEffect, useMemo, useState } from 'react'
import { useUser } from '@clerk/react'
import { AlertTriangle, CheckCircle2, FileText, Loader2, Mail, Paperclip, Send } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { buildDefaultEmail } from '../../controllers/applicationEmailController'
import { getGmailStatus, MAX_ATTACHMENTS_BYTES, sendEmail } from '../../controllers/gmailController'
import { getSavedCv } from '../../controllers/savedCvController'
import { renderSavedCvPdfs } from '../../controllers/savedCvPdfController'
import { EMAIL_RE } from '../../controllers/cloudSyncController'
import AppDialog from './AppDialog'
import GmailConnectDialog from './GmailConnectDialog'

const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`)

// Objet et message proposés (offre précise ou candidature spontanée).
function defaultDraft(application, personalInfo, coverLetter) {
  if (application) return buildDefaultEmail({ application, personalInfo, coverLetter })
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(Boolean).join(' ')
  const signature = [fullName, personalInfo.title, personalInfo.phone, personalInfo.email].filter(Boolean).join('\n')
  return {
    subject: personalInfo.title ? `Candidature – ${personalInfo.title}` : 'Candidature',
    body: ['Madame, Monsieur,', 'Je vous adresse ma candidature. Vous trouverez mon CV en pièce jointe.', 'Je reste à votre disposition pour un entretien.', 'Cordialement,', signature].join('\n\n')
  }
}

/**
 * Fenêtre d'envoi d'un e-mail depuis le Gmail de l'utilisateur, CV (et lettre) de Mes CV joints en PDF.
 * application : candidature visée, ou null pour un e-mail libre.
 */
export default function EmailComposer({ application, applicationCv, onClose, onSent }) {
  const { user } = useUser()
  const guestUser = useCVStore((state) => state.guestUser)
  const flush = useSyncStatus((state) => state.flush)
  const gmail = getGmailStatus(user)

  const [savedCv, setSavedCv] = useState(null)
  const [form, setForm] = useState({ to: application?.contactEmail || '', subject: '', text: '' })
  const [files, setFiles] = useState(null) // null = préparation en cours
  const [selected, setSelected] = useState({})
  const [state, setState] = useState({ busy: false, error: '', sentTo: '' })
  const [isConnectOpen, setIsConnectOpen] = useState(false)

  // CV des candidatures + message proposé + pièces jointes PDF.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const cv = await getSavedCv(applicationCv.cvId)
        if (!cv) throw new Error('Le CV des candidatures n’existe plus. Choisissez-en un autre dans Mes CV.')
        if (cancelled) return
        setSavedCv(cv)
        const draft = defaultDraft(application, cv.cv.personalInfo, cv.coverLetter)
        setForm((current) => ({ ...current, subject: current.subject || draft.subject, text: current.text || draft.body }))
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

  const attachments = useMemo(() => (files || []).filter((file) => selected[file.kind]), [files, selected])
  const totalBytes = attachments.reduce((sum, file) => sum + file.blob.size, 0)
  const tooHeavy = totalBytes > MAX_ATTACHMENTS_BYTES
  const recipientValid = EMAIL_RE.test(form.to.trim())

  const submit = async (event) => {
    event.preventDefault()
    if (!recipientValid) {
      setState({ busy: false, error: 'Saisissez une adresse e-mail valide pour le destinataire.', sentTo: '' })
      return
    }
    if (tooHeavy) return
    setState({ busy: true, error: '', sentTo: '' })
    try {
      // La candidature doit exister en base avant d'y rattacher l'e-mail.
      await flush()
      await sendEmail({
        to: form.to.trim(),
        subject: form.subject,
        text: form.text,
        attachments,
        applicationId: application?.id || null,
        cvId: savedCv?.id || null
      })
      setState({
        busy: false,
        error: '',
        sentTo: form.to.trim(),
        sentSubject: form.subject,
        sentFiles: attachments.map((file) => file.filename)
      })
      onSent?.(application)
    } catch (error) {
      setState({ busy: false, error: error.message, sentTo: '' })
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
      title={application ? `Postuler : ${application.title}` : 'Nouvel e-mail'}
      onClose={onClose}
      busy={state.busy}
      size="md"
      footer={gmail.connected ? (
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={onClose} disabled={state.busy}>Annuler</button>
          <button type="submit" form="email-composer-form" className="app-btn app-btn--primary" disabled={state.busy || files === null || tooHeavy}>
            {state.busy ? <Loader2 size={16} className="spin-animate" /> : <Send size={16} />} Envoyer
          </button>
        </>
      ) : null}
    >
      <form id="email-composer-form" className="email-composer" onSubmit={submit}>
        <div className="email-composer-from">
          <span className="email-composer-label">De</span>
          {gmail.connected ? (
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
          <span>À</span>
          <input
            type="email"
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
          {tooHeavy && (
            <p className="app-field-error" role="alert"><AlertTriangle size={14} aria-hidden="true" /> {formatSize(totalBytes)} : les pièces jointes ne doivent pas dépasser 3 Mo.</p>
          )}
        </fieldset>

        {state.error && <p className="app-field-error" role="alert">{state.error}</p>}
      </form>
    </AppDialog>
  )
}
