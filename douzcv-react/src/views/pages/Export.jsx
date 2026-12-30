import React, { useState, useRef } from 'react'
import { AlertCircle, ArrowLeft, Check, CheckCircle2, ChevronRight, Download, Loader2, PenLine, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { hasCvData, useCVStore } from '../../models/cvStore'
import { documentName } from '../../models/documentName'
import CVPreview from '../components/CVPreview'
import CvProgress from '../components/CvProgress'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { htmlToBlocks } from '../../models/htmlToBlocks'
import { saveAs } from 'file-saver'
import { safeHtml } from '../../models/safeHtml'
import AiLogo from '../components/AiLogo'
import '../styles/export.css'

const FORMATS = [
  { id: 'PDF', name: 'PDF', use: 'Pour postuler', logo: '/images/formats/pdf.svg', about: 'Le format que les recruteurs attendent : la mise en page ne bouge pas.', button: 'Télécharger en PDF' },
  { id: 'WORD', name: 'Word', use: 'Pour modifier', logo: '/images/formats/word.svg', about: 'Le texte se change dans Word, LibreOffice ou Google Docs.', button: 'Télécharger en Word' },
  { id: 'TXT', name: 'Texte', use: 'Pour copier-coller', logo: '/images/formats/texte.svg', about: 'Sans mise en page : pratique pour remplir les formulaires des sites d’emploi.', button: 'Télécharger le texte' },
  { id: 'JSON', name: 'Sauvegarde', use: 'Pour plus tard', logo: '/favicon.svg', about: 'Un petit fichier pour retrouver ce CV dans douzCv, sur un autre appareil.', button: 'Télécharger la sauvegarde' }
]

// Texte riche de l'éditeur → texte simple, une ligne par paragraphe ou par puce (sans balises HTML).
const plainText = (html) => htmlToBlocks(html)
  .map(({ kind, runs }) => `${kind === 'paragraph' ? '' : '- '}${runs.map((run) => run.text).join('')}`)
  .join('\n')

// Texte simple échappé pour le fichier Word de secours.
const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export default function Export() {
  const { 
    personalInfo, 
    guestUser,
    experiences, 
    education, 
    skills, 
    languages, 
    selectedTemplate, 
    accentColor, 
    fontFamily,
    updatePersonalInfo 
  } = useCVStore()

  const [selectedFormat, setSelectedFormat] = useState('PDF')
  const [downloadSuccess, setDownloadSuccess] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [importStatus, setImportStatus] = useState('')
  const [exportError, setExportError] = useState('')
  // Un CV vide ne se télécharge pas ; un CV inachevé, oui, mais on dit ce qu'il y manque.
  const cv = { personalInfo, experiences, education, skills, languages }
  const isEmpty = !hasCvData(cv)
  const isComplete = getCvCompleteness(cv).complete
  const fileInputRef = useRef(null)

  // Helper for reliable browser downloads using FileSaver.js (fixes Chrome UUID blob bug)
  const triggerDownload = (blob, filename) => {
    saveAs(blob, filename)
  }

  // Nom du fichier : nom du compte de l'utilisateur (ex. CV_Olivier_Atangana.pdf)
  const getExportFilename = (ext) => `${documentName('CV', { guestUser, personalInfo })}.${ext}`

  // 1. Direct PDF Download — Universal A4 Rendering (screen-independent)
  const handleExportPDF = async () => {
    setIsExporting(true)

    const filename = getExportFilename('pdf')
    
    // Aperçu de la page Export (déjà paginé, sans textes d'aide)
    const sourceElement = document.querySelector('.export-right-panel .cv-preview-container')
      || document.querySelector('.cv-preview-container')

    if (!sourceElement) {
      setIsExporting(false)
      return
    }

    try {
      const { exportPreviewToPdf } = await import('../../controllers/pdfExportController')
      await exportPreviewToPdf(sourceElement, filename)
      setDownloadSuccess(true)
      setTimeout(() => setDownloadSuccess(false), 3500)
    } catch (error) {
      console.error('Erreur lors de la génération du PDF:', error)
      setExportError('Le PDF n’a pas pu être préparé. Réessayez.')
    } finally {
      setIsExporting(false)
    }
  }

  // 2. Native Microsoft Word (.docx) Export using OpenXML Packer
  const handleExportWordDocx = async () => {
    setIsExporting(true)
    const filename = getExportFilename('docx')

    try {
      const { generateNativeDocx } = await import('../../controllers/docxExportController')
      const blob = await generateNativeDocx({
        personalInfo,
        experiences,
        education,
        skills,
        languages,
        accentColor,
        selectedTemplate,
        fontFamily
      })

      triggerDownload(blob, filename)

      setDownloadSuccess(true)
      setTimeout(() => setDownloadSuccess(false), 3500)
    } catch (err) {
      console.error('Word export error:', err)
      handleFallbackWordDoc(filename)
    } finally {
      setIsExporting(false)
    }
  }

  // Fallback Word format (.doc)
  const handleFallbackWordDoc = (customFilename) => {
    const filename = customFilename || getExportFilename('doc')
    const displayName = [personalInfo.firstName, personalInfo.lastName].filter(Boolean).join(' ').trim() || guestUser?.name || 'Mon CV'
    
    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset="utf-8">
        <title>CV - ${esc(displayName)}</title>
        <style>
          body { font-family: 'Calibri', 'Arial', sans-serif; font-size: 11pt; color: #1E293B; line-height: 1.4; }
          h1 { font-size: 22pt; color: ${accentColor || '#1B3041'}; text-transform: uppercase; margin-bottom: 2pt; }
          .subtitle { font-size: 12pt; color: #64748B; font-weight: bold; margin-bottom: 8pt; }
          .section { font-size: 12pt; font-weight: bold; color: ${accentColor || '#1B3041'}; border-bottom: 1pt solid #CBD5E1; margin-top: 14pt; margin-bottom: 6pt; }
        </style>
      </head>
      <body>
        <h1>${esc(displayName)}</h1>
        <div class="subtitle">${esc(personalInfo.title)}</div>
        <p>${esc([personalInfo.email, personalInfo.phone, personalInfo.location].filter(Boolean).join(' | '))}</p>
        ${personalInfo.summary ? `<div class="section">PROFIL</div><p>${safeHtml(personalInfo.summary)}</p>` : ''}
        ${experiences?.length ? `<div class="section">EXPÉRIENCES</div>${experiences.map(e => `<p><strong>${esc(e.title)}</strong> - ${esc(e.company)} (${esc(e.startDate)}-${esc(e.endDate)})<br>${safeHtml(e.description)}</p>`).join('')}` : ''}
        ${education?.length ? `<div class="section">FORMATION</div>${education.map(ed => `<p><strong>${esc(ed.degree)}</strong> - ${esc(ed.school)} (${esc(ed.startDate)}-${esc(ed.endDate)})</p>`).join('')}` : ''}
      </body>
      </html>
    `
    const blob = new Blob(['\ufeff', content], { type: 'application/msword;charset=utf-8' })
    saveAs(blob, filename)
    setDownloadSuccess(true)
    setTimeout(() => setDownloadSuccess(false), 3500)
  }

  // 3. JSON Resume Export
  const handleExportJSON = () => {
    const resumeData = {
      meta: {
        version: "1.0.0",
        template: selectedTemplate,
        accentColor,
        fontFamily,
        exportedAt: new Date().toISOString()
      },
      personalInfo,
      experiences,
      education,
      skills,
      languages
    }

    const jsonBlob = new Blob([JSON.stringify(resumeData, null, 2)], { type: 'application/json;charset=utf-8' })
    saveAs(jsonBlob, getExportFilename('json'))

    setDownloadSuccess(true)
    setTimeout(() => setDownloadSuccess(false), 3500)
  }

  // 4. Plain Text / ATS Export
  const handleExportText = () => {
    const displayName = [personalInfo.firstName, personalInfo.lastName].filter(Boolean).join(' ').trim() || guestUser?.name || 'Mon CV'
    let content = `=====================================================\n`
    content += `${displayName}\n`
    if (personalInfo.title) content += `${personalInfo.title}\n`
    content += `${[personalInfo.email, personalInfo.phone, personalInfo.location].filter(Boolean).join(' | ')}\n`
    content += `=====================================================\n\n`
    
    if (personalInfo.summary) {
      content += `RÉSUMÉ PROFESSIONNEL\n--------------------\n${plainText(personalInfo.summary)}\n\n`
    }

    content += `EXPÉRIENCES PROFESSIONNELLES\n----------------------------\n`
    experiences.forEach(exp => {
      content += `• ${exp.title} - ${exp.company} (${exp.startDate} - ${exp.endDate})\n`
      content += `${plainText(exp.description)}\n\n`
    })

    content += `FORMATION\n---------\n`
    education.forEach(edu => {
      content += `• ${edu.degree} - ${edu.school} (${edu.startDate} - ${edu.endDate})\n`
    })

    content += `\nCOMPÉTENCES\n-----------\n`
    content += skills.join(', ') + `\n\n`

    content += `LANGUES\n-------\n`
    languages.forEach(l => {
      content += `• ${l.name} (${l.level})\n`
    })

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    saveAs(blob, getExportFilename('txt'))

    setDownloadSuccess(true)
    setTimeout(() => setDownloadSuccess(false), 3500)
  }

  // Import JSON Resume
  const handleImportJSON = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result)
        if (json.personalInfo) {
          Object.keys(json.personalInfo).forEach(k => {
            updatePersonalInfo(k, json.personalInfo[k])
          })
          setImportStatus('CV importé avec succès !')
          setTimeout(() => setImportStatus(''), 3000)
        }
      } catch {
        setImportStatus('Erreur: fichier JSON non valide.')
        setTimeout(() => setImportStatus(''), 4000)
      }
    }
    reader.readAsText(file)
  }

  const handleDownload = () => {
    setExportError('')
    if (selectedFormat === 'PDF') {
      handleExportPDF()
    } else if (selectedFormat === 'WORD') {
      handleExportWordDocx()
    } else if (selectedFormat === 'JSON') {
      handleExportJSON()
    } else {
      handleExportText()
    }
  }

  const format = FORMATS.find(({ id }) => id === selectedFormat)

  return (
    <div className="export-workspace">
      <div className="export-left-panel">
        <header className="export-head">
          <Link to="/editeur" className="cover-letter-back relief"><ArrowLeft size={16} aria-hidden="true" /> Éditeur</Link>
          <h1>Exporter mon CV</h1>
          <p>Choisissez un format, puis téléchargez.</p>
        </header>

        <Link to="/lettre-motivation" className="letters-link relief export-letter">
          <AiLogo size={40} />
          <span className="letters-link-text"><strong>Lettre de motivation</strong><span>L’IA l’écrit, vous la téléchargez en PDF</span></span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>

        <div className="export-formats" role="group" aria-label="Format du fichier">
          {FORMATS.map(({ id, name, use, logo }) => (
            <button key={id} type="button" className={`export-format relief${id === selectedFormat ? ' relief--ring' : ''}`} aria-pressed={id === selectedFormat} onClick={() => setSelectedFormat(id)}>
              <img src={logo} alt="" width="46" height="46" />
              <strong>{name}</strong>
              <span>{use}</span>
              {id === selectedFormat && <Check size={15} strokeWidth={3.2} className="export-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <p className="export-about" role="status">{format.about}</p>

        <button type="button" className="app-btn export-go relief relief--yellow" onClick={handleDownload} disabled={isExporting || isEmpty}>
          {isExporting ? <><Loader2 size={20} className="spin-animate" aria-hidden="true" /> Un instant…</> : <><Download size={20} aria-hidden="true" /> {format.button}</>}
        </button>
        {exportError && <p className="app-field-error" role="alert"><AlertCircle size={15} aria-hidden="true" /> {exportError}</p>}
        {downloadSuccess && <p className="export-done" role="status"><CheckCircle2 size={17} aria-hidden="true" /> Votre fichier est téléchargé.</p>}

        {!isComplete && (
          <div className="export-unfinished">
            {isEmpty
              ? <p><strong>Votre CV est encore vide.</strong> <span>Remplissez-le dans l’éditeur, puis revenez le télécharger.</span></p>
              : <><CvProgress cv={cv} /><p>Vous pouvez déjà le télécharger. Pour postuler avec douzCv, il doit être à 100 %.</p></>}
            <Link to="/editeur" className="app-btn relief"><PenLine size={17} aria-hidden="true" /> {isEmpty ? 'Remplir mon CV' : 'Compléter mon CV'}</Link>
          </div>
        )}

        <div className="export-import">
          <p>Vous avez déjà une sauvegarde douzCv ?</p>
          <input type="file" ref={fileInputRef} onChange={handleImportJSON} accept=".json" style={{ display: 'none' }} />
          <button type="button" className="app-btn relief" onClick={() => fileInputRef.current?.click()}><Upload size={16} aria-hidden="true" /> La reprendre</button>
          {importStatus && <p className={importStatus.includes('succès') ? 'export-done' : 'app-field-error'} role="status">{importStatus}</p>}
        </div>
      </div>

      {/* Right Panel: Live CV Preview */}
      <div className="export-right-panel">
        {/* Export : uniquement les saisies de l'utilisateur, jamais les exemples */}
        <CVPreview isActiveTab={true} showPlaceholders={false} />
      </div>
    </div>
  )
}
