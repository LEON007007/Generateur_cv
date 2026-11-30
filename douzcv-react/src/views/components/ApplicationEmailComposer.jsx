import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, FileText, Loader2, Paperclip, Send, Sparkles, Trash2, X } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import CVPreview from './CVPreview'
import CoverLetterPreview from './CoverLetterPreview'
import { buildCandidateProfile, buildDefaultEmailDraft, draftApplicationEmail } from '../../controllers/applicationController'
import { ensureLetterStructure } from '../../controllers/coverLetterController'
import { renderPreviewToPdfBlob } from '../../controllers/pdfExportController'
import { buildMailtoLink, formatBytes, MAX_ATTACHMENT_BYTES, sendApplicationEmail } from '../../controllers/mailController'

const slug = (text) => String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '')

/**
 * Fenêtre d'envoi d'une candidature par e-mail.
 * Le CV (et, au choix, la lettre de motivation) est rendu en PDF dans le navigateur,
 * puis envoyé par le serveur (/api/mail). L'utilisateur relit tout avant l'envoi.
 */
export default function ApplicationEmailComposer({ application, mailStatus, onClose, onSent }) {
  const { personalInfo, experiences, education, skills, languages, coverLetter, selectedTemplate } = useCVStore()
  const hasAppLetter = Boolean(coverLetter?.body?.trim())

  const emails = application.applyEmails?.length ? application.applyEmails : [application.applyEmail].filter(Boolean)
  const [to, setTo] = useState(application.applyEmail || emails[0] || '')
  const initialDraft = buildDefaultEmailDraft({ application, personalInfo })
  const [subject, setSubject] = useState(initialDraft.subject)
  const [body, setBody] = useState(initialDraft.body)
  const [replyTo, setReplyTo] = useState(personalInfo.email || '')
  const [copyToSender, setCopyToSender] = useState(true)
  const [attachCv, setAttachCv] = useState(true)
  const [letterMode, setLetterMode] = useState('none') // 'none' | 'app' | 'file'
  const [letterFile, setLetterFile] = useState(null)
  const [cvPdf, setCvPdf] = useState(null)
  const [isPreparingCv, setIsPreparingCv] = useState(true)
  const [isDrafting, setIsDrafting] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sent, setSent] = useState(null)

  const cvRef = useRef(null)
  const letterRef = useRef(null)
  const fileInputRef = useRef(null)
  const closeRef = useRef(null)

  const fullName = `${personalInfo.firstName || ''} ${personalInfo.lastName || ''}`.trim()
  const cvFilename = `CV_${slug(fullName) || 'candidat'}.pdf`
  const letterFilename = `Lettre_motivation_${slug(fullName) || 'candidat'}.pdf`

  // Génère le PDF du CV une fois l'aperçu caché affiché.
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const source = cvRef.current?.querySelector('.cv-preview-container')
        const blob = await renderPreviewToPdfBlob(source, { scale: 1.5, quality: 0.85 })
        if (!cancelled) setCvPdf(blob)
      } catch (pdfError) {
        if (!cancelled) setError(pdfError.message || 'Impossible de préparer le PDF du CV.')
      } finally {
        if (!cancelled) setIsPreparingCv(false)
      }
    }, 600)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [])

  // Fermeture au clavier.
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event) => { if (event.key === 'Escape' && !isSending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isSending, onClose])

  const withLetter = letterMode !== 'none'

  const cvPreviewUrl = useMemo(() => (cvPdf ? URL.createObjectURL(cvPdf) : ''), [cvPdf])
  useEffect(() => () => { if (cvPreviewUrl) URL.revokeObjectURL(cvPreviewUrl) }, [cvPreviewUrl])

  const handleDraft = async () => {
    setIsDrafting(true)
    setError('')
    setNotice('')
    try {
      const draft = await draftApplicationEmail({
        application,
        profile: buildCandidateProfile({ personalInfo, experiences, education, skills, languages }),
        personalInfo,
        withCoverLetter: withLetter
      })
      if (draft.subject) setSubject(draft.subject)
      setBody(draft.body)
      setNotice('Message rédigé par l’IA : relisez-le et corrigez-le si besoin.')
    } catch (draftError) {
      setError(`IA indisponible : ${draftError.message}`)
    } finally {
      setIsDrafting(false)
    }
  }

  const handleLetterFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      setError('La lettre doit être un fichier PDF.')
      return
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError('La lettre dépasse 3 Mo.')
      return
    }
    setError('')
    setLetterFile(file)
    setLetterMode('file')
  }

  const handleSend = async (event) => {
    event.preventDefault()
    setError('')
    if (!attachCv && letterMode === 'none') {
      setError('Joignez au moins votre CV.')
      return
    }
    setIsSending(true)
    try {
      const attachments = []
      if (attachCv) {
        if (!cvPdf) throw new Error('Le PDF du CV n’est pas prêt.')
        attachments.push({ filename: cvFilename, blob: cvPdf })
      }
      if (letterMode === 'app') {
        const source = letterRef.current?.querySelector('.cover-letter-preview-container')
        const letterBlob = await renderPreviewToPdfBlob(source, { scale: 1.5, quality: 0.85 })
        attachments.push({ filename: letterFilename, blob: letterBlob })
      }
      if (letterMode === 'file' && letterFile) {
        attachments.push({ filename: letterFile.name, blob: letterFile })
      }

      const result = await sendApplicationEmail({ to, subject, body, replyTo, fromName: fullName, copyToSender, attachments })
      const entry = {
        sentAt: result.sentAt,
        to,
        subject,
        attachments: attachments.map((item) => item.filename)
      }
      setSent(entry)
      onSent(entry)
    } catch (sendError) {
      setError(sendError.message || 'Échec de l’envoi.')
    } finally {
      setIsSending(false)
    }
  }

  const cvSizeLabel = isPreparingCv ? 'préparation…' : cvPdf ? formatBytes(cvPdf.size) : 'indisponible'

  return (
    <div className="application-dialog-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget && !isSending) onClose() }}>
      <section className="application-dialog suivi-composer" role="dialog" aria-modal="true" aria-labelledby="suivi-composer-title">
        <button ref={closeRef} type="button" className="application-close-button" aria-label="Fermer" onClick={onClose} disabled={isSending}><X size={19} /></button>
        <p className="applications-eyebrow">Envoi par e-mail</p>
        <h2 id="suivi-composer-title">{application.title}</h2>
        <p className="suivi-composer-company">{application.company || 'Entreprise à préciser'}{application.deadline ? ` · date limite ${new Date(application.deadline).toLocaleDateString('fr-FR')}` : ''}</p>

        {sent ? (
          <div className="suivi-composer-success" role="status">
            <span className="suivi-composer-success-icon"><Check size={22} /></span>
            <div>
              <h3>Candidature envoyée</h3>
              <p>À <strong>{sent.to}</strong>, le {new Date(sent.sentAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}.</p>
              <p>Pièces jointes : {sent.attachments.join(', ')}.{copyToSender ? ` Une copie part à ${replyTo}.` : ''}</p>
            </div>
            <button type="button" className="applications-primary-button" onClick={onClose}>Terminer</button>
          </div>
        ) : (
          <form className="suivi-composer-form" onSubmit={handleSend}>
            {!mailStatus.configured && (
              <p className="suivi-composer-warning" role="note">
                L’envoi automatique n’est pas encore activé sur le serveur (variables SMTP). Vous pouvez préparer le message puis l’ouvrir dans votre messagerie, sans pièce jointe.
              </p>
            )}

            <div className="suivi-composer-grid">
              <label>
                <span>À (recruteur)</span>
                <input type="email" required value={to} onChange={(event) => setTo(event.target.value)} list="suivi-recipient-options" placeholder="recrutement@entreprise.cm" />
                {emails.length > 1 && <datalist id="suivi-recipient-options">{emails.map((email) => <option key={email} value={email} />)}</datalist>}
              </label>
              <label>
                <span>Votre e-mail (réponses du recruteur)</span>
                <input type="email" required value={replyTo} onChange={(event) => setReplyTo(event.target.value)} placeholder="vous@exemple.com" />
              </label>
              <label className="suivi-composer-wide">
                <span>Objet</span>
                <input required value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} />
              </label>
              <label className="suivi-composer-wide">
                <span className="suivi-composer-label-row">
                  Message
                  <button type="button" className="suivi-ai-button" onClick={handleDraft} disabled={isDrafting || isSending}>
                    {isDrafting ? <Loader2 size={14} className="suivi-spin" /> : <Sparkles size={14} />}
                    {isDrafting ? 'Rédaction…' : 'Rédiger avec l’IA'}
                  </button>
                </span>
                <textarea required rows={11} value={body} onChange={(event) => setBody(event.target.value)} />
              </label>
            </div>

            <fieldset className="suivi-attachments">
              <legend><Paperclip size={14} /> Pièces jointes</legend>
              <label className="suivi-attachment">
                <input type="checkbox" checked={attachCv} onChange={(event) => setAttachCv(event.target.checked)} />
                <FileText size={16} aria-hidden="true" />
                <span><strong>{cvFilename}</strong><small>CV « {selectedTemplate || 'modèle'} » · {cvSizeLabel}</small></span>
                {cvPdf && <a className="suivi-attachment-preview" href={cvPreviewUrl} target="_blank" rel="noreferrer">Aperçu</a>}
              </label>

              <div className="suivi-letter-choice" role="radiogroup" aria-label="Lettre de motivation">
                <span className="suivi-letter-choice-title">Lettre de motivation (facultative)</span>
                <label><input type="radio" name="letter" checked={letterMode === 'none'} onChange={() => setLetterMode('none')} />Aucune</label>
                <label className={hasAppLetter ? '' : 'is-disabled'} title={hasAppLetter ? '' : 'Rédigez d’abord une lettre dans l’onglet Lettre'}>
                  <input type="radio" name="letter" disabled={!hasAppLetter} checked={letterMode === 'app'} onChange={() => setLetterMode('app')} />Ma lettre douzCv
                </label>
                <label><input type="radio" name="letter" checked={letterMode === 'file'} onChange={() => (letterFile ? setLetterMode('file') : fileInputRef.current?.click())} />Un fichier PDF</label>
                <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" hidden onChange={handleLetterFile} />
                {letterMode === 'file' && letterFile && (
                  <span className="suivi-letter-file">{letterFile.name} · {formatBytes(letterFile.size)}
                    <button type="button" aria-label="Retirer la lettre" onClick={() => { setLetterFile(null); setLetterMode('none') }}><Trash2 size={13} /></button>
                  </span>
                )}
              </div>

              <label className="suivi-copy">
                <input type="checkbox" checked={copyToSender} onChange={(event) => setCopyToSender(event.target.checked)} />
                M’envoyer une copie
              </label>
            </fieldset>

            {notice && <p className="suivi-composer-notice" role="status">{notice}</p>}
            {error && <p className="application-error" role="alert">{error}</p>}

            <div className="application-dialog-actions">
              <a className="applications-secondary-button" href={buildMailtoLink({ to, subject, body })}>Ouvrir dans ma messagerie</a>
              <button type="submit" className="applications-primary-button" disabled={!mailStatus.configured || isSending || isPreparingCv}>
                {isSending ? <Loader2 size={16} className="suivi-spin" /> : <Send size={16} />}
                {isSending ? 'Envoi…' : 'Envoyer la candidature'}
              </button>
            </div>
            {mailStatus.configured && mailStatus.sender && (
              <p className="suivi-composer-footnote">Envoyé depuis {mailStatus.sender} à votre nom ; le recruteur vous répond directement.</p>
            )}
          </form>
        )}

        {/* Aperçus cachés : sources des PDF joints (rendus hors de la fenêtre, dans <body>) */}
        {createPortal(<div className="suivi-hidden-render" aria-hidden="true">
          <div ref={cvRef}><CVPreview /></div>
          {hasAppLetter && letterMode === 'app' && (
            <div ref={letterRef}>
              <CoverLetterPreview
                letter={ensureLetterStructure(coverLetter, personalInfo)}
                personalInfo={personalInfo}
                letterTemplateId={coverLetter.letterTemplateId || selectedTemplate || "L'Exécutif"}
                onUpdateField={() => {}}
              />
            </div>
          )}
        </div>, document.body)}
      </section>
    </div>
  )
}
