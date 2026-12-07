import { CV_PLACEHOLDERS } from '../../models/cvPlaceholders'
import React, { useState, useLayoutEffect, useRef } from 'react'
import { ZoomIn, ZoomOut, RotateCcw, FileText } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { paginate, A4_HEIGHT } from '../../controllers/cvPaginationController'
import ExecutiveTemplate from './templates/ExecutiveTemplate'
import CreativeTemplate from './templates/CreativeTemplate'
import MinimalistTemplate from './templates/MinimalistTemplate'
import AcademicTemplate from './templates/AcademicTemplate'
import TechLeadTemplate from './templates/TechLeadTemplate'
import SiliconTemplate from './templates/SiliconTemplate'
import EngineerTemplate from './templates/EngineerTemplate'
import PrestigeTemplate from './templates/PrestigeTemplate'
import PortfolioTemplate from './templates/PortfolioTemplate'
import CompactOnePageTemplate from './templates/CompactOnePageTemplate'
import InternationalTemplate from './templates/InternationalTemplate'
import ProAfriqueTemplate from './templates/ProAfriqueTemplate'
import AtsBlueTemplate from './templates/AtsBlueTemplate'
import EuropeanTemplate from './templates/EuropeanTemplate'

/**
 * Aperçu A4 du CV.
 * - Sans `cv` : affiche le CV de l'éditeur (store).
 * - Avec `cv` ({ personalInfo, experiences, education, skills, languages, selectedTemplate,
 *   accentColor, fontFamily, spacing }) : affiche ce CV (miniatures de Mes CV, PDF joints aux e-mails).
 * - `chrome={false}` : sans barre de zoom ni séparateurs de pages (miniatures, rendu hors écran).
 */
export default function CVPreview({ isActiveTab = true, showPlaceholders = true, cv = null, chrome = true }) {
  const store = useCVStore()
  const source = cv ? { ...store, ...cv } : store
  const {
    personalInfo,
    experiences,
    education,
    skills,
    languages,
    selectedTemplate,
    accentColor,
    fontFamily,
    setZoomLevel,
    spacing,
    setSpacing
  } = source
  const zoomLevel = chrome ? source.zoomLevel : 1
  const showPageBreaks = chrome && source.showPageBreaks

  const containerRef = useRef(null)
  const outerWrapperRef = useRef(null)
  const [pageCount, setPageCount] = useState(1)
  const [fitScale, setFitScale] = useState(1)
  const [contentHeight, setContentHeight] = useState(1123)

  // Compute Auto-Fit Scale (FlowCV Mobile & Desktop System)
  useLayoutEffect(() => {
    const updateScale = () => {
      if (!outerWrapperRef.current) return
      const wrapperWidth = outerWrapperRef.current.getBoundingClientRect().width || window.innerWidth
      const padding = window.innerWidth <= 600 ? 16 : 32
      const availableWidth = Math.max(280, wrapperWidth - padding)
      const standardA4Width = 794 // Standard A4 width in px at 96 DPI (210mm)

      if (availableWidth < standardA4Width) {
        const calculatedScale = availableWidth / standardA4Width
        setFitScale(calculatedScale)
      } else {
        setFitScale(1)
      }
    }

    updateScale()
    const rAF = requestAnimationFrame(updateScale)
    const timer1 = setTimeout(updateScale, 60)
    const timer2 = setTimeout(updateScale, 200)

    window.addEventListener('resize', updateScale)
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateScale)
      : null
    if (resizeObserver && outerWrapperRef.current) {
      resizeObserver.observe(outerWrapperRef.current)
    }
    return () => {
      cancelAnimationFrame(rAF)
      clearTimeout(timer1)
      clearTimeout(timer2)
      window.removeEventListener('resize', updateScale)
      resizeObserver?.disconnect()
    }
  }, [
    isActiveTab,
    personalInfo, 
    experiences, 
    education, 
    skills, 
    languages, 
    selectedTemplate, 
    fontFamily, 
    spacing
  ])

  // Pages A4 : les blocs qui seraient coupés sont repoussés sur la page suivante
  // (mêmes sauts de page dans l'aperçu et dans le PDF téléchargé).
  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    let frame = 0

    const repaginate = () => {
      if (!container.offsetWidth) return
      const pages = paginate(container)
      setPageCount(pages)
      setContentHeight(pages * A4_HEIGHT)
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(repaginate)
    }

    repaginate()
    // Polices web chargées après coup, photo, texte qui change de taille…
    document.fonts?.ready.then(schedule).catch(() => {})
    const resizeObserver = new ResizeObserver(schedule)
    if (container.firstElementChild) resizeObserver.observe(container.firstElementChild)

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
    }
  }, [
    isActiveTab,
    personalInfo,
    experiences,
    education,
    skills,
    languages,
    selectedTemplate,
    accentColor,
    fontFamily,
    spacing,
    showPlaceholders
  ])

  // Police du texte du CV. Playfair Display est une police de titre : choisie, elle sert aux
  // titres (voir index.css, [data-cv-font]) et le texte courant passe en Lora, plus lisible.
  const getFontFamilyCSS = () => {
    switch (fontFamily) {
      case 'Source Sans 3':
        return "'Source Sans 3', 'Segoe UI', sans-serif"
      case 'Lato':
        return "'Lato', 'Segoe UI', sans-serif"
      case 'Plus Jakarta Sans':
        return "'Plus Jakarta Sans', sans-serif"
      case 'DM Sans':
        return "'DM Sans', sans-serif"
      case 'Lora':
      case 'Playfair Display':
        return "'Lora', Georgia, serif"
      case 'Merriweather':
        return "'Merriweather', Georgia, serif"
      // Police du modèle Word « CV bleu » ; les CV enregistrés avec l'ancienne police par défaut
      // (Inter) passent aussi en Poppins.
      case 'Poppins':
      case 'Inter':
      default:
        return "'Poppins', 'Segoe UI', sans-serif"
    }
  }

  // Template renderer for all 13 templates
  const renderTemplateContent = () => {
    // Champ vide : le texte d'aide du champ s'affiche en gris à sa place, puis disparaît dès la saisie.
    // À l'export (showPlaceholders = false), seules les vraies saisies sont imprimées.
    const P = CV_PLACEHOLDERS
    const isFilled = (value) => Boolean(value && String(value).replace(/<[^>]*>/g, '').trim())
    const hint = (text) => (showPlaceholders ? <span className="cv-placeholder">{text}</span> : '')
    const htmlHint = (text) => (showPlaceholders ? `<span class="cv-placeholder">${text}</span>` : '')
    const fill = (value, text) => (isFilled(value) ? value : hint(text))
    const fillHtml = (value, text) => (isFilled(value) ? value : htmlHint(text))
    // Listes vides : un élément d'aide (compétences et langues en texte simple, les modèles les assemblent).
    const listOrHint = (list, hintItem) => (list?.length ? list : (showPlaceholders ? [hintItem] : []))

    const effectivePersonalInfo = {
      ...personalInfo,
      firstName: fill(personalInfo.firstName, P.firstName),
      lastName: fill(personalInfo.lastName, P.lastName),
      title: fill(personalInfo.title, P.title),
      email: fill(personalInfo.email, P.email),
      phone: fill(personalInfo.phone, P.phone),
      location: fill(personalInfo.location, P.location),
      avatar: personalInfo.avatar || '',
      summary: fillHtml(personalInfo.summary, P.summary)
    }

    const effectiveExperiences = listOrHint(experiences, { id: 'hint' }).map((item) => ({
      ...item,
      title: fill(item.title, P.experience.title),
      company: fill(item.company, P.experience.company),
      startDate: fill(item.startDate, P.experience.startDate),
      endDate: fill(item.endDate, P.experience.endDate),
      description: fillHtml(item.description, P.experience.description)
    }))
    const effectiveEducation = listOrHint(education, { id: 'hint' }).map((item) => ({
      ...item,
      degree: fill(item.degree, P.education.degree),
      school: fill(item.school, P.education.school),
      startDate: fill(item.startDate, P.education.startDate),
      endDate: fill(item.endDate, P.education.endDate)
    }))
    const effectiveSkills = skills?.length ? skills : (showPlaceholders ? P.skills : [])
    const effectiveLanguages = listOrHint(languages, { id: 'hint' }).map((item) => ({
      ...item,
      name: isFilled(item.name) ? item.name : (showPlaceholders ? P.language.name : ''),
      level: isFilled(item.level) ? item.level : (showPlaceholders ? P.language.level : '')
    }))

    const props = { 
      personalInfo: effectivePersonalInfo, 
      experiences: effectiveExperiences, 
      education: effectiveEducation, 
      skills: effectiveSkills, 
      languages: effectiveLanguages, 
      accentColor 
    }
    
    switch (selectedTemplate) {
      case 'Le Créatif':
      case 'Le Créatif Studio':
        return <CreativeTemplate {...props} />
      case 'Le Minimaliste (ATS)':
      case 'Le Minimaliste Pur':
        return <MinimalistTemplate {...props} />
      case "L'Académique & Recherche":
      case "L'Académique":
        return <AcademicTemplate {...props} />
      case 'Le Tech Lead':
      case 'Le Tech Lead / Dev':
        return <TechLeadTemplate {...props} />
      case 'Le Silicon Valley':
      case 'Le Silicon':
        return <SiliconTemplate {...props} />
      case "L'Ingénieur & Industriel":
      case "L'Ingénieur":
        return <EngineerTemplate {...props} />
      case "L'Élégant Prestige":
      case 'Le Prestige':
        return <PrestigeTemplate {...props} />
      case 'Le Portfolio Visuel':
      case 'Le Portfolio':
        return <PortfolioTemplate {...props} />
      case 'Le Condensé 1-Page':
      case 'Le Condensé':
        return <CompactOnePageTemplate {...props} />
      case "L'International / Expat":
      case "L'International":
        return <InternationalTemplate {...props} />
      case 'Le Polyvalent Pro-Afrique':
      case 'Pro-Afrique':
        return <ProAfriqueTemplate {...props} />
      case "L'ATS Bleu":
        return <AtsBlueTemplate {...props} />
      case "L'Européen":
        return <EuropeanTemplate {...props} />
      case "L'Exécutif":
      case "L'Exécutif Standard":
      default:
        return <ExecutiveTemplate {...props} />
    }
  }

  // Sans « chrome » (miniatures, rendu hors écran), la feuille garde sa taille réelle :
  // c'est le conteneur qui la met à l'échelle.
  const finalScale = chrome ? fitScale * (zoomLevel || 1) : 1

  return (
    <div 
      ref={outerWrapperRef}
      style={{ 
        position: 'relative', 
        width: '100%', 
        maxWidth: '100%',
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        paddingBottom: chrome ? '80px' : 0,
        overflowX: 'hidden'
      }}
    >
      {/* Floating Toolbar: Zoom & Multi-page controls */}
      {chrome && <div
        className="floating-zoom-controls"
        style={{ 
          position: 'fixed', 
          bottom: '20px', 
          left: '50%', 
          transform: 'translateX(-50%)', 
          zIndex: 40,
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          borderRadius: 'var(--radius-full)',
          boxShadow: '0 6px 24px rgba(27, 48, 65, 0.18)',
          border: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          padding: '4px 10px',
          gap: '8px',
          maxWidth: '92vw'
        }}
      >
        {/* Page Counter Badge */}
        <div 
          className="flex items-center gap-1.5"
          style={{ 
            padding: '4px 10px', 
            backgroundColor: pageCount > 1 ? 'rgba(255, 225, 77, 0.12)' : '#F1F5F9',
            color: pageCount > 1 ? 'var(--color-accent-ink)' : '#475569',
            borderRadius: 'var(--radius-full)',
            fontSize: '12px',
            fontWeight: '700'
          }}
          title={pageCount > 1 ? `Votre CV s'étend sur ${pageCount} pages A4` : "Votre CV tient sur 1 seule page A4"}
        >
          <FileText size={13} />
          <span>{pageCount} {pageCount > 1 ? 'Pages (A4)' : 'Page (A4)'}</span>
        </div>

        {/* 1-Click Compact Spacing if multiple pages */}
        {pageCount > 1 && spacing !== 'compact' && (
          <button
            type="button"
            onClick={() => setSpacing('compact')}
            title="Ajuster l'espacement pour tenter de tenir sur 1 seule page"
            style={{ 
              padding: '4px 10px', 
              borderRadius: 'var(--radius-full)', 
              backgroundColor: '#EFF6FF',
              color: '#2563EB',
              border: '1px solid #BFDBFE',
              fontSize: '11px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            Compacter (1 page)
          </button>
        )}

        <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--color-border)' }}></div>

        {/* Zoom Controls */}
        <button 
          type="button"
          onClick={() => setZoomLevel(Math.max(0.5, zoomLevel - 0.1))}
          title="Zoom arrière"
          style={{ padding: '6px', borderRadius: '50%', color: 'var(--color-text-main)', display: 'flex', alignItems: 'center', cursor: 'pointer', background: 'none', border: 'none' }}
        >
          <ZoomOut size={16} />
        </button>
        <span style={{ fontSize: '12px', fontWeight: '600', minWidth: '36px', textAlign: 'center' }}>
          {Math.round(zoomLevel * 100)}%
        </span>
        <button 
          type="button"
          onClick={() => setZoomLevel(Math.min(1.4, zoomLevel + 0.1))}
          title="Zoom avant"
          style={{ padding: '6px', borderRadius: '50%', color: 'var(--color-text-main)', display: 'flex', alignItems: 'center', cursor: 'pointer', background: 'none', border: 'none' }}
        >
          <ZoomIn size={16} />
        </button>
        <button 
          type="button"
          onClick={() => setZoomLevel(1)}
          title="Réinitialiser le zoom (100%)"
          style={{ padding: '6px', borderRadius: '50%', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', cursor: 'pointer', background: 'none', border: 'none' }}
        >
          <RotateCcw size={14} />
        </button>
      </div>}

      {/* Responsive Scaling Container */}
      <div
        style={{
          width: '100%',
          height: `${Math.ceil(contentHeight * finalScale + 24)}px`,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          transition: 'height 0.2s ease',
          overflow: 'visible'
        }}
      >
        {/* Clean, Full-fidelity Standard A4 Document Container */}
        <div 
          ref={containerRef}
          className={`cv-preview-container cv-spacing-${spacing || 'normal'}`}
          data-page-count={pageCount}
          data-cv-font={fontFamily}
          style={{
            width: '794px',
            minWidth: '794px',
            maxWidth: '794px',
            // Feuille découpée en pages A4 entières (la dernière page est complète, comme sur papier)
            minHeight: `${pageCount * A4_HEIGHT}px`,
            fontFamily: getFontFamilyCSS(),
            transform: `scale(${finalScale})`,
            transformOrigin: 'top center',
            transition: 'transform 0.15s ease-out',
            position: 'relative',
            boxShadow: '0 8px 30px rgba(0,0,0,0.12)'
          }}
        >
          {/* Render Selected Template */}
          {renderTemplateContent()}

          {/* Séparation entre deux feuilles A4 : le contenu n'est jamais sous cette bande
              (elle recouvre uniquement les marges du bas et du haut). Absente du PDF. */}
          {showPageBreaks && Array.from({ length: pageCount - 1 }, (_, index) => (
            <div
              key={index}
              className="word-page-break-divider"
              data-html2canvas-ignore="true"
              aria-hidden="true"
              style={{ top: `${(index + 1) * A4_HEIGHT}px` }}
            >
              <span className="word-page-break-tag">Page {index + 2} / {pageCount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
