import React, { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Download, Loader2, CheckCircle2, AlertCircle, ChevronRight, Edit3, Eye, FileText, FileType } from 'lucide-react'
import { saveAs } from 'file-saver'
import { hasCvData, useCVStore } from '../../models/cvStore'
import AppDialog from '../components/AppDialog'
import CoverLetterPreview from '../components/CoverLetterPreview'
import SignaturePad from '../components/SignaturePad'
import AiLogo from '../components/AiLogo'
import InlineAIAssistant from '../components/InlineAIAssistant'
import {
  generateCoverLetterFromCv,
  COVER_LETTER_SYSTEM_INSTRUCTION,
  ensureLetterStructure,
  extractBodyFromAiResponse,
  generateClosingFormula
} from '../../controllers/coverLetterController'
import { exportPreviewToPdf } from '../../controllers/pdfExportController'
import { generateLetterDocx } from '../../controllers/letterDocxController'
import { COVER_LETTER_TEMPLATES, getCoverLetterTemplate } from '../../models/coverLetterTemplates'
import { documentName } from '../../models/documentName'

const FORMATS = [
  { id: 'pdf', name: 'PDF', help: 'Pour envoyer : la mise en page ne bouge pas.', icon: FileText },
  { id: 'docx', name: 'Word', help: 'Pour changer le texte plus tard.', icon: FileType }
]

/** Choix du format, puis téléchargement. `onDownload(format)` échoue avec un message lisible. */
function DownloadDialog({ isEmpty, onDownload, onWrite, onClose }) {
  const [busy, setBusy] = React.useState('')
  const [done, setDone] = React.useState('')
  const [error, setError] = React.useState('')

  const download = async (format) => {
    setBusy(format)
    setDone('')
    setError('')
    try {
      await onDownload(format)
      setDone(format)
    } catch (failure) {
      setError(failure.message || 'Le téléchargement a échoué. Réessayez.')
    } finally {
      setBusy('')
    }
  }

  if (isEmpty) {
    return (
      <AppDialog
        title="Votre lettre est encore vide"
        description="Écrivez-la, ou laissez l’IA la rédiger, puis revenez la télécharger."
        onClose={onClose}
        footer={<button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={onWrite}>Écrire ma lettre</button>}
      />
    )
  }
  return (
    <AppDialog title="Exporter la lettre" description="Dans quel format la voulez-vous ?" onClose={onClose} busy={Boolean(busy)}>
      <div className="letter-formats">
        {FORMATS.map(({ id, name, help, icon: Icon }) => (
          <button key={id} type="button" className={`letter-format letter-format--${id}`} onClick={() => download(id)} disabled={Boolean(busy)}>
            <span className="letter-format-icon" aria-hidden="true"><Icon size={22} /></span>
            <span className="letter-format-text"><strong translate="no">{name}</strong><span>{help}</span></span>
            {busy === id
              ? <Loader2 size={20} className="spin-animate" aria-hidden="true" />
              : done === id ? <CheckCircle2 size={20} className="letter-format-done" aria-hidden="true" /> : <ChevronRight size={20} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <p className="letter-formats-status" role="status">{busy ? 'Préparation du fichier…' : done && 'C’est fait : la lettre est dans vos téléchargements.'}</p>
      {error && <p className="app-field-error" role="alert">{error}</p>}
    </AppDialog>
  )
}

const defaultMeta = {
  letterTemplateId: '',
  jobTitle: '',
  companyName: '',
  jobReference: '',
  jobDescription: '',
  place: '',
  letterDate: '',
  recipientName: '',
  recipientAddress: '',
  subject: '',
  salutation: '',
  body: '',
  closing: '',
  signatureName: ''
}

export default function CoverLetter() {
  const {
    personalInfo,
    guestUser,
    selectedTemplate,
    coverLetter,
    updateCoverLetter,
    mergeCoverLetter,
    setCoverLetterBody
  } = useCVStore()

  const meta = useMemo(() => ({ ...defaultMeta, ...coverLetter }), [coverLetter])
  const letterTemplateId = meta.letterTemplateId || selectedTemplate || "L'Exécutif"
  const activeTemplate = getCoverLetterTemplate(letterTemplateId)

  const [isGenerating, setIsGenerating] = React.useState(false)
  const [isExporting, setIsExporting] = React.useState(false)
  const [error, setError] = React.useState('')
  const [isDownloadOpen, setIsDownloadOpen] = React.useState(false)
  const [mobileTab, setMobileTab] = React.useState('edit')
  const [isClosingBusy, setIsClosingBusy] = React.useState(false)

  useEffect(() => {
    if (!coverLetter?.letterTemplateId && selectedTemplate) {
      updateCoverLetter('letterTemplateId', selectedTemplate)
    }
  }, [coverLetter?.letterTemplateId, selectedTemplate, updateCoverLetter])

  const structuredLetter = useMemo(
    () => ensureLetterStructure(meta, personalInfo),
    [meta, personalInfo]
  )

  const handlePreviewUpdate = (field, value) => {
    const patch = { [field]: value }

    if (field === 'jobTitle') {
      patch.subject = value.trim() ? `Candidature au poste de ${value.trim()}` : ''
    }
    mergeCoverLetter(patch)
  }

  const handleApplicationChange = (field, value) => {
    const patch = { [field]: value }
    if (field === 'jobTitle' && (!meta.subject || meta.subject.startsWith('Candidature au poste de '))) {
      patch.subject = value.trim() ? `Candidature au poste de ${value.trim()}` : ''
    }
    mergeCoverLetter(patch)
  }

  const handleGenerate = async () => {
    // Sans CV, l'IA inventerait un parcours.
    if (!hasCvData(useCVStore.getState())) {
      setError('Remplissez d’abord votre CV dans l’éditeur : l’IA écrit la lettre avec votre parcours.')
      return
    }
    const job = meta.jobTitle?.trim() || structuredLetter.jobTitle?.trim()
    const company = meta.companyName?.trim() || structuredLetter.companyName?.trim()
    if (!job && !company) {
      setError('Renseignez le poste ou l\'entreprise directement sur la lettre (objet / destinataire).')
      return
    }

    setIsGenerating(true)
    setError('')

    try {
      const state = useCVStore.getState()
      const enrichedMeta = ensureLetterStructure(
        { ...state.coverLetter, letterTemplateId },
        state.personalInfo
      )
      mergeCoverLetter(enrichedMeta)
      const raw = await generateCoverLetterFromCv(state, enrichedMeta)
      const body = extractBodyFromAiResponse(raw)
      setCoverLetterBody(body.trim())
    } catch (err) {
      setError(err.message || 'Erreur lors de la génération.')
    } finally {
      setIsGenerating(false)
    }
  }

  // Formule de politesse adaptée au destinataire et au ton du modèle ; chaque clic propose une variante.
  const handleGenerateClosing = async () => {
    setIsClosingBusy(true)
    setError('')
    try {
      handleApplicationChange('closing', await generateClosingFormula({ ...structuredLetter, letterTemplateId }, meta.closing))
    } catch (err) {
      setError(err.message || 'Impossible de proposer une formule de politesse.')
    } finally {
      setIsClosingBusy(false)
    }
  }

  const downloadLetter = async (format) => {
    const filename = `${documentName('Lettre', { guestUser, personalInfo })}.${format}`
    if (format === 'docx') {
      saveAs(await generateLetterDocx({ letter: structuredLetter, personalInfo, letterTemplateId }), filename)
      return
    }
    setIsExporting(true)
    try {
      // Laisse React afficher la version complète (suggestions appliquées) avant la capture.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await exportPreviewToPdf(document.querySelector('.cover-letter-preview-container'), filename)
    } finally {
      setIsExporting(false)
    }
  }

  const extraContext = [structuredLetter.companyName, structuredLetter.jobTitle].filter(Boolean).join(' — ')

  return (
    <div className={`editor-workspace cover-letter-workspace tab-${mobileTab}`}>
      <div className="mobile-view-tabs cover-letter-mobile-tabs">
        <button
          type="button"
          onClick={() => setMobileTab('edit')}
          className={`btn-subheader-action relief${mobileTab === 'edit' ? ' relief--yellow' : ''}`}
          aria-pressed={mobileTab === 'edit'}
        >
          <Edit3 size={15} aria-hidden="true" />
          Modifier
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`btn-subheader-action relief${mobileTab === 'preview' ? ' relief--yellow' : ''}`}
          aria-pressed={mobileTab === 'preview'}
        >
          <Eye size={15} aria-hidden="true" />
          Aperçu
        </button>
        <button type="button" className="btn-subheader-action btn-primary relief relief--ink" onClick={() => setIsDownloadOpen(true)}>
          <Download size={15} aria-hidden="true" /> Exporter
        </button>
      </div>

      <aside className="editor-left-panel cover-letter-tools">
        <div className="cover-letter-top">
          <Link to="/editeur" className="cover-letter-back relief">
            <ArrowLeft size={16} />
            Éditeur CV
          </Link>
          <button type="button" className="btn-subheader-action btn-primary relief relief--ink" onClick={() => setIsDownloadOpen(true)}>
            <Download size={15} aria-hidden="true" /> Exporter
          </button>
        </div>

        <h1 className="cover-letter-page-title">Lettre de motivation</h1>
        <p className="cover-letter-page-sub">
          CV : <strong>{selectedTemplate}</strong>
          <span className="hide-on-mobile"><br />Vous pouvez aussi éditer directement la lettre sur la page de modification.</span>
        </p>

        <section className="cover-letter-form-section" aria-labelledby="cover-letter-sender-title">
          <div className="cover-letter-section-heading">
            <span className="cover-letter-section-kicker"><span className="sr-only">Étape </span>1</span>
            <h2 id="cover-letter-sender-title">Vos coordonnées</h2>
          </div>
          <div className="cover-letter-sender-summary">
            <strong>{[personalInfo.firstName, personalInfo.lastName].filter(Boolean).join(' ') || 'Votre nom'}</strong>
            <span>{personalInfo.title || 'Votre titre professionnel'}</span>
            <span>{[personalInfo.email, personalInfo.phone, personalInfo.location].filter(Boolean).join(' · ') || 'Coordonnées à compléter dans l’éditeur CV'}</span>
          </div>
          <Link to="/editeur" className="cover-letter-panel-link">Modifier dans l’éditeur CV</Link>
        </section>

        <section className="cover-letter-form-section" aria-labelledby="cover-letter-recipient-title">
          <div className="cover-letter-section-heading">
            <span className="cover-letter-section-kicker"><span className="sr-only">Étape </span>2</span>
            <h2 id="cover-letter-recipient-title">Destinataire</h2>
          </div>

          <label className="cover-letter-field-label" htmlFor="cover-letter-recipient">Nom du destinataire</label>
          <input
            id="cover-letter-recipient"
            className="input-field cover-letter-panel-input"
            value={meta.recipientName}
            onChange={(e) => handleApplicationChange('recipientName', e.target.value)}
            placeholder="Madame, Monsieur,"
          />

          <label className="cover-letter-field-label" htmlFor="cover-letter-company">Entreprise</label>
          <input
            id="cover-letter-company"
            className="input-field cover-letter-panel-input"
            value={meta.companyName}
            onChange={(e) => handleApplicationChange('companyName', e.target.value)}
            placeholder="Nom de l'entreprise"
          />

          <label className="cover-letter-field-label" htmlFor="cover-letter-recipient-address">Adresse du destinataire</label>
          <textarea
            id="cover-letter-recipient-address"
            className="input-field cover-letter-panel-input cover-letter-panel-textarea cover-letter-panel-textarea-small"
            value={meta.recipientAddress}
            onChange={(e) => handleApplicationChange('recipientAddress', e.target.value)}
            placeholder="Adresse, ville (optionnel)"
            rows={2}
          />
        </section>

        <section className="cover-letter-form-section" aria-labelledby="cover-letter-heading-title">
          <div className="cover-letter-section-heading">
            <span className="cover-letter-section-kicker"><span className="sr-only">Étape </span>3</span>
            <h2 id="cover-letter-heading-title">En-tête de la lettre</h2>
          </div>

          <label className="cover-letter-field-label" htmlFor="cover-letter-job-title">Poste visé</label>
          <input
            id="cover-letter-job-title"
            className="input-field cover-letter-panel-input"
            value={meta.jobTitle}
            onChange={(e) => handleApplicationChange('jobTitle', e.target.value)}
            placeholder="Intitulé du poste"
          />

          <label className="cover-letter-field-label" htmlFor="cover-letter-place">Ville</label>
          <input
            id="cover-letter-place"
            className="input-field cover-letter-panel-input"
            value={meta.place}
            onChange={(e) => handleApplicationChange('place', e.target.value)}
            placeholder="Ville"
          />

          <div className="cover-letter-panel-grid">
            <div>
              <label className="cover-letter-field-label" htmlFor="cover-letter-date">Date de la lettre</label>
              <input
                id="cover-letter-date"
                type="date"
                className="input-field cover-letter-panel-input"
                value={/^\d{4}-\d{2}-\d{2}$/.test(meta.letterDate) ? meta.letterDate : ''}
                onChange={(e) => handleApplicationChange('letterDate', e.target.value)}
              />
            </div>
            <div>
              <label className="cover-letter-field-label" htmlFor="cover-letter-salutation">Formule d’appel</label>
              <input
                id="cover-letter-salutation"
                className="input-field cover-letter-panel-input"
                value={meta.salutation}
                onChange={(e) => handleApplicationChange('salutation', e.target.value)}
                placeholder="Madame, Monsieur,"
              />
            </div>
          </div>

          <label className="cover-letter-field-label" htmlFor="cover-letter-subject">Objet</label>
          <input
            id="cover-letter-subject"
            className="input-field cover-letter-panel-input"
            value={meta.subject}
            onChange={(e) => handleApplicationChange('subject', e.target.value)}
            placeholder="Candidature au poste de..."
          />
          <label className="cover-letter-field-label" htmlFor="cover-letter-closing">Formule de politesse</label>
          <textarea
            id="cover-letter-closing"
            className="input-field cover-letter-panel-input cover-letter-panel-textarea cover-letter-panel-textarea-small"
            value={meta.closing}
            onChange={(e) => handleApplicationChange('closing', e.target.value)}
            placeholder={structuredLetter.closing}
            rows={3}
          />
          <button type="button" className="cover-letter-closing-ai" onClick={handleGenerateClosing} disabled={isClosingBusy}>
            {isClosingBusy ? <Loader2 size={15} className="spin-animate" aria-hidden="true" /> : <AiLogo size={20} />}
            {isClosingBusy ? 'Rédaction…' : meta.closing?.trim() ? 'Une autre formule (IA)' : 'Générer la formule de politesse (IA)'}
          </button>
        </section>

        <section className="cover-letter-form-section" aria-labelledby="cover-letter-offer-title">
          <div className="cover-letter-section-heading">
            <span className="cover-letter-section-kicker"><span className="sr-only">Étape </span>4</span>
            <h2 id="cover-letter-offer-title">Offre et contexte IA</h2>
          </div>

          <label className="cover-letter-field-label" htmlFor="cover-letter-description">Annonce ou missions clés</label>
          <textarea
            id="cover-letter-description"
            className="input-field cover-letter-panel-input cover-letter-panel-textarea"
            value={meta.jobDescription}
            onChange={(e) => handleApplicationChange('jobDescription', e.target.value)}
            placeholder="Collez ici les éléments importants de l'offre..."
            rows={4}
          />
        </section>

        <div className="cover-letter-tool-block">
          <label className="label">Style de lettre</label>
          <div style={{ position: 'relative' }}>
            <select
              value={letterTemplateId}
              onChange={(e) => updateCoverLetter('letterTemplateId', e.target.value)}
              className="input-field"
            >
              {COVER_LETTER_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.label}
                </option>
              ))}
            </select>
          </div>
          <p className="cover-letter-style-note">
            Typo : {activeTemplate.fontFamily.split(',')[0]} · accent {activeTemplate.accentColor}
          </p>
        </div>

        <section className="cover-letter-form-section cover-letter-ai" aria-labelledby="cover-letter-ai-title">
          <div className="cover-letter-section-heading">
            <span className="cover-letter-section-kicker"><span className="sr-only">Étape </span>5</span>
            <h2 id="cover-letter-ai-title">Rédaction</h2>
          </div>

          <button type="button" className="cover-letter-btn-ai" onClick={handleGenerate} disabled={isGenerating}>
            {isGenerating ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <AiLogo size={24} />}
            {isGenerating ? 'Rédaction en cours…' : structuredLetter.body?.trim() ? 'Réécrire la lettre avec l’IA' : 'Rédiger la lettre avec l’IA'}
          </button>

          <InlineAIAssistant
            variant="bare"
            currentText={structuredLetter.body}
            onApply={setCoverLetterBody}
            userRole={personalInfo?.title || 'Professionnel'}
            contextType="coverLetter"
            extraContext={extraContext}
            systemInstruction={COVER_LETTER_SYSTEM_INSTRUCTION}
            placeholder="Ex. : insiste sur mon expérience en audit"
          />
        </section>

        <section className="cover-letter-form-section" aria-labelledby="cover-letter-signature-title">
          <div className="cover-letter-section-heading">
            <span className="cover-letter-section-kicker"><span className="sr-only">Étape </span>6</span>
            <h2 id="cover-letter-signature-title">Signature</h2>
          </div>
          <SignaturePad
            value={structuredLetter.signatureImage}
            onChange={(signatureImage) => mergeCoverLetter({ signatureImage })}
          />
        </section>

        {error && (
          <div className="cover-letter-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <button type="button" className="app-btn app-btn--yellow cover-letter-download" onClick={() => setIsDownloadOpen(true)}>
          <Download size={18} aria-hidden="true" /> Exporter la lettre
        </button>
      </aside>

      <div className="editor-right-panel cover-letter-doc-panel">
        <CoverLetterPreview
          // Champs vides : les suggestions s'affichent en exemples grisés, sauf à l'export où elles sont imprimées.
          letter={isExporting ? structuredLetter : { ...meta, signatureImage: coverLetter?.signatureImage || '' }}
          suggestions={structuredLetter}
          personalInfo={personalInfo}
          letterTemplateId={letterTemplateId}
          onUpdateField={handlePreviewUpdate}
        />
      </div>

      {isDownloadOpen && (
        <DownloadDialog
          isEmpty={!structuredLetter.body?.trim()}
          onDownload={downloadLetter}
          onWrite={() => { setIsDownloadOpen(false); setMobileTab('edit') }}
          onClose={() => setIsDownloadOpen(false)}
        />
      )}
    </div>
  )
}
