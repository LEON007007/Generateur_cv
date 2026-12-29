import React from 'react'
import { Link } from 'react-router-dom'
import { getCoverLetterTemplate } from '../../models/coverLetterTemplates'
import { CoverLetterEditable } from './CoverLetterEditable'
import { formatLetterDateDisplay } from '../../controllers/coverLetterController'

function SenderFromCv({ personalInfo, accentColor, layout }) {
  const name = [personalInfo?.firstName, personalInfo?.lastName].filter(Boolean).join(' ') || 'Votre nom'
  const align = layout === 'prestige' ? 'center' : 'left'

  return (
    <header className="letter-sender-block" style={{ textAlign: align, marginBottom: '32px' }}>
      <div className="letter-sender-name" style={{ color: accentColor }}>
        {name}
      </div>
      {personalInfo?.title && <div className="letter-sender-meta">{personalInfo.title}</div>}
      {[personalInfo?.email, personalInfo?.phone, personalInfo?.location].filter(Boolean).length > 0 && (
        <div className="letter-sender-meta">
          {[personalInfo?.email, personalInfo?.phone, personalInfo?.location].filter(Boolean).join(' · ')}
        </div>
      )}
      <Link to="/editeur" className="letter-cv-sync-link cover-letter-no-print">
        Modifier mes coordonnées dans l&apos;éditeur CV
      </Link>
    </header>
  )
}

function LetterBody({
  letter,
  suggestions = {},
  onUpdate
}) {
  return (
    <>
      {/* Usage français : destinataire, lieu et date, puis signature dans la colonne de droite. */}
      <div className="letter-main-content">
        <div className="letter-recipient-block">
          <CoverLetterEditable
            value={letter.recipientName}
            onChange={(v) => onUpdate('recipientName', v)}
            placeholder="Destinataire (optionnel)"
            multiline
            rows={1}
            className="letter-recipient-line"
          />
          <CoverLetterEditable
            value={letter.companyName}
            onChange={(v) => onUpdate('companyName', v)}
            placeholder="Nom de l'entreprise"
            multiline
            rows={1}
            className="letter-recipient-line"
            style={{ fontWeight: 600 }}
          />
          <CoverLetterEditable
            value={letter.recipientAddress}
            onChange={(v) => onUpdate('recipientAddress', v)}
            placeholder="Adresse (optionnel)"
            multiline
            rows={2}
            style={{ fontSize: '10pt', color: '#64748B' }}
          />
        </div>

        <div className="letter-date-row">
          <CoverLetterEditable
            value={letter.place}
            onChange={(v) => onUpdate('place', v)}
            placeholder={suggestions.place || 'Ville'}
            inline
            style={{ width: 'auto' }}
          />
          <span>, le </span>
          <span>{formatLetterDateDisplay(letter.letterDate || suggestions.letterDate)}</span>
        </div>

        <div className="letter-subject-block">
          <span className="letter-subject-label">Objet : </span>
          <CoverLetterEditable
            value={letter.subject}
            onChange={(v) => onUpdate('subject', v)}
            placeholder={suggestions.subject || 'Candidature au poste de...'}
            inline
            style={{ display: 'inline', width: 'auto', minWidth: '220px', fontWeight: 600 }}
          />
        </div>

        <div className="letter-body-editor">
          <CoverLetterEditable
            value={letter.salutation}
            onChange={(v) => onUpdate('salutation', v)}
            placeholder={suggestions.salutation || 'Madame, Monsieur,'}
            className="letter-salutation"
          />

          <CoverLetterEditable
            value={letter.body}
            onChange={(v) => onUpdate('body', v)}
            multiline
            paragraphs
            rows={18}
            placeholder="Rédigez ici le corps complet de votre lettre, ou utilisez « Rédiger la lettre avec l'IA » dans le panneau de gauche."
            className="letter-body-field"
          />
        </div>

        <div className="letter-closing-block">
          <CoverLetterEditable
            value={letter.closing}
            onChange={(v) => onUpdate('closing', v)}
            placeholder={suggestions.closing}
            multiline
            rows={2}
            className="letter-closing"
          />
        </div>

        <div className="letter-signature-block">
          {!letter.signatureImage && (
            <CoverLetterEditable
              value={letter.signatureName}
              onChange={(v) => onUpdate('signatureName', v)}
              placeholder={suggestions.signatureName || 'Signature'}
              className="letter-signature"
            />
          )}

          {letter.signatureImage && (
            <img
              src={letter.signatureImage}
              alt="Signature dessinée"
              className="letter-signature-image"
            />
          )}
        </div>
      </div>

    </>
  )
}

export default function CoverLetterPreview({
  letter,
  suggestions,
  personalInfo,
  letterTemplateId,
  onUpdateField
}) {
  const template = getCoverLetterTemplate(letterTemplateId)
  const { accentColor, fontFamily, layout } = template

  return (
    <article
      className={`cover-letter-preview-container cv-preview-container letter-doc letter-layout-${layout}`}
      translate="no"
      style={{
        fontFamily,
        '--letter-accent': accentColor
      }}
      data-template={letterTemplateId}
    >
      {layout === 'sidebar' && (
        <div className="letter-sidebar-accent" style={{ background: accentColor }} aria-hidden />
      )}
      <div className="letter-doc-inner">
        <SenderFromCv personalInfo={personalInfo} accentColor={accentColor} layout={layout} />
        <LetterBody layout={layout} accentColor={accentColor} letter={letter} suggestions={suggestions} onUpdate={onUpdateField} />
      </div>
    </article>
  )
}
