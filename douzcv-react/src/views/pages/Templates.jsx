import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useCVStore } from '../../models/cvStore'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react'
import AppDialog from '../components/AppDialog'
import GamePromo from '../components/GamePromo'
import { AtsSeal, LetterBehind, PaperClip } from '../components/FolderParts'
import { useTemplateCatalog } from '../../controllers/templateSettingsController'
import { TEMPLATE_PREVIEWS } from '../../models/templateCatalog'
import '../styles/templates.css'

const TemplateThumbnail = ({ id, accentColor }) => {
  // Determine layout based on template ID
  if (id.includes("Exécutif") || id.includes("Académique")) {
    return (
      <div style={{ width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: '4px', padding: '14px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ borderBottom: `2px solid ${accentColor}`, paddingBottom: '6px', display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: '4px' }}>
          <div style={{ width: '60%', height: '8px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '40%', height: '4px', backgroundColor: '#94A3B8', borderRadius: '2px' }}></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px', flex: 1, marginTop: '4px' }}>
          <div className="flex-col gap-2">
            <div style={{ width: '35%', height: '5px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
            <div style={{ width: '85%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
            <div style={{ width: '35%', height: '5px', backgroundColor: accentColor, borderRadius: '2px', marginTop: '4px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          </div>
          <div className="flex-col gap-2">
            <div style={{ width: '50%', height: '5px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
            <div style={{ width: '80%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          </div>
        </div>
      </div>
    );
  }

  if (id.includes("Minimaliste")) {
    return (
      <div style={{ width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: '4px', padding: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ width: '40%', height: '6px', backgroundColor: '#334155', borderRadius: '2px' }}></div>
        <div style={{ width: '30%', height: '4px', backgroundColor: '#64748B', borderRadius: '2px' }}></div>
        <div style={{ width: '100%', height: '1px', backgroundColor: '#E2E8F0', margin: '4px 0' }}></div>
        <div style={{ width: '25%', height: '5px', backgroundColor: '#334155', borderRadius: '2px' }}></div>
        <div style={{ width: '100%', height: '3px', backgroundColor: '#F1F5F9', borderRadius: '2px' }}></div>
        <div style={{ width: '90%', height: '3px', backgroundColor: '#F1F5F9', borderRadius: '2px' }}></div>
        <div style={{ width: '25%', height: '5px', backgroundColor: '#334155', borderRadius: '2px', marginTop: '4px' }}></div>
        <div style={{ width: '100%', height: '3px', backgroundColor: '#F1F5F9', borderRadius: '2px' }}></div>
        <div style={{ width: '90%', height: '3px', backgroundColor: '#F1F5F9', borderRadius: '2px' }}></div>
      </div>
    );
  }

  if (id.includes("Tech") || id.includes("Ingénieur") || id.includes("Silicon")) {
    return (
      <div style={{ width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: '4px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ backgroundColor: '#1E293B', padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ width: '50%', height: '6px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '30%', height: '4px', backgroundColor: '#94A3B8', borderRadius: '2px' }}></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '8px', padding: '12px', flex: 1 }}>
          <div className="flex-col gap-2">
            <div style={{ width: '60%', height: '5px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
            <div style={{ width: '60%', height: '5px', backgroundColor: accentColor, borderRadius: '2px', marginTop: '6px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          </div>
          <div className="flex-col gap-2">
            <div style={{ width: '40%', height: '5px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
            <div style={{ width: '100%', height: '4px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          </div>
        </div>
      </div>
    );
  }

  if (id.includes("Créatif") || id.includes("Portfolio")) {
    return (
      <div style={{ width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: '4px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', display: 'grid', gridTemplateColumns: '1fr 2fr', overflow: 'hidden' }}>
        <div style={{ backgroundColor: accentColor, padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.25)', margin: '0 auto 4px auto' }}></div>
          <div style={{ width: '80%', height: '4px', backgroundColor: '#FFFFFF', borderRadius: '2px' }}></div>
          <div style={{ width: '60%', height: '3px', backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '1px', backgroundColor: 'rgba(255,255,255,0.2)', margin: '4px 0' }}></div>
          <div style={{ width: '70%', height: '3px', backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: '2px' }}></div>
          <div style={{ width: '50%', height: '3px', backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: '2px' }}></div>
        </div>
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ width: '50%', height: '6px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          <div style={{ width: '90%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          <div style={{ width: '40%', height: '5px', backgroundColor: accentColor, borderRadius: '2px', marginTop: '4px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
        </div>
      </div>
    );
  }

  // Default compact layout
  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: '4px', padding: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '4px' }}>
        <div style={{ width: '32px', height: '32px', borderRadius: '4px', backgroundColor: accentColor }}></div>
        <div className="flex-col gap-1 flex-1">
          <div style={{ width: '50%', height: '5px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '30%', height: '3px', backgroundColor: '#94A3B8', borderRadius: '2px' }}></div>
          <div style={{ width: '80%', height: '3px', backgroundColor: '#CBD5E1', borderRadius: '2px' }}></div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', flex: 1 }}>
        <div className="flex-col gap-2">
          <div style={{ width: '40%', height: '4px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          <div style={{ width: '40%', height: '4px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
        </div>
        <div className="flex-col gap-2">
          <div style={{ width: '40%', height: '4px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
          <div style={{ width: '40%', height: '4px', backgroundColor: accentColor, borderRadius: '2px' }}></div>
          <div style={{ width: '100%', height: '3px', backgroundColor: '#E2E8F0', borderRadius: '2px' }}></div>
        </div>
      </div>
    </div>
  );
};

const previewOf = (id) => TEMPLATE_PREVIEWS[id] || TEMPLATE_PREVIEWS['Le Polyvalent Pro-Afrique']

// Même CV, coin relevé et ombre déjà dessinés dans l'image : rien à calculer pendant le défilement.
const cardImageOf = (id) => previewOf(id).replace(/\/(\w+)\.jpg.*/, '/carte/$1.webp')

/** Une chemise en carton : le CV est tenu par un trombone, le sceau tombe une fois, quand la fiche arrive. */
function TemplateCard({ template: { id, title, description, badge, accentColor = '#1B3041' }, isSelected, onOpen, onUse }) {
  const card = useRef(null)
  const [isSealed, setIsSealed] = useState(false)
  const [hasNoImage, setHasNoImage] = useState(false)

  useEffect(() => {
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.at(-1).isIntersecting) return
      setIsSealed(true)
      watcher.disconnect()
    }, { threshold: 0.35 })
    watcher.observe(card.current)
    return () => watcher.disconnect()
  }, [])

  return (
    <article ref={card} className={`template-card${isSealed ? ' is-sealed' : ''}`} style={{ '--template-accent': accentColor }}>
      <h2 className="template-card-tab"><span>{title}</span></h2>
      <div className="template-card-papers">
        <button type="button" className="template-card-preview" onClick={onOpen}>
          <span className="template-card-under" />
          <span className="template-card-under"><LetterBehind /></span>
          {hasNoImage
            ? <span className="template-card-fallback"><TemplateThumbnail id={id} accentColor={accentColor} /></span>
            : <img className="template-card-page" src={cardImageOf(id)} alt={title} width="864" height="1184" loading="lazy" decoding="async" onLoad={(event) => event.currentTarget.classList.add('is-loaded')} onError={() => setHasNoImage(true)} />}
          {isSelected && <span className="template-card-chosen"><Check size={16} strokeWidth={3} aria-hidden="true" /> Votre modèle</span>}
        </button>
        <PaperClip />
        <AtsSeal />
      </div>
      <p className="template-card-description">{badge && <span className="template-card-badge">{badge}</span>} {description}</p>
      <div className="template-card-actions">
        <button type="button" className="app-btn relief" onClick={onOpen}><Maximize2 size={16} strokeWidth={2.4} aria-hidden="true" /> Voir en grand</button>
        <button type="button" className="app-btn relief relief--yellow" onClick={onUse}>{isSelected ? 'Continuer' : 'Utiliser'}</button>
      </div>
    </article>
  )
}

/** Les CV en plein écran, l'un à côté de l'autre : le doigt, les flèches ou le clavier passent au suivant ; un appui montre la page de près. */
function TemplateViewer({ templates, startIndex, selectedTemplate, onUse, onClose }) {
  const track = useRef(null)
  const [index, setIndex] = useState(startIndex)
  const [isCloseUp, setIsCloseUp] = useState(false)
  const template = templates[index]

  const show = (next, behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') => {
    const page = track.current.children[next]
    if (page) track.current.scrollTo({ left: page.offsetLeft - (track.current.clientWidth - page.offsetWidth) / 2, behavior })
  }
  useLayoutEffect(() => { show(startIndex, 'instant') }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isCloseUp) return undefined // les flèches parcourent alors la page
    const onKey = (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (step) { event.preventDefault(); show(index + step) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [index, isCloseUp])

  const onScroll = () => {
    const middle = track.current.scrollLeft + track.current.clientWidth / 2
    const distance = (page) => Math.abs(page.offsetLeft + page.offsetWidth / 2 - middle)
    const pages = [...track.current.children]
    setIndex(pages.indexOf(pages.reduce((best, page) => (distance(page) < distance(best) ? page : best))))
  }

  return (
    <AppDialog
      size="viewer"
      title={template.title}
      onClose={onClose}
      footer={(
        <>
          <p className="template-viewer-about">{template.description}</p>
          <button type="button" className="app-btn relief template-viewer-step" onClick={() => show(index - 1)} disabled={index === 0} aria-label="Modèle précédent"><ChevronLeft size={20} aria-hidden="true" /></button>
          <button type="button" className="app-btn relief relief--yellow" data-autofocus onClick={() => onUse(template)}>{template.id === selectedTemplate ? 'Continuer' : 'Utiliser ce modèle'}</button>
          <button type="button" className="app-btn relief template-viewer-step" onClick={() => show(index + 1)} disabled={index === templates.length - 1} aria-label="Modèle suivant"><ChevronRight size={20} aria-hidden="true" /></button>
        </>
      )}
    >
      <div className="template-viewer" style={{ '--template-accent': template.accentColor || '#1B3041' }}>
        <div className="template-viewer-track" ref={track} onScroll={onScroll}>
          {templates.map(({ id, title }, position) => (
            <button key={id} type="button" className="template-viewer-page" tabIndex={position === index ? 0 : -1} onClick={() => (position === index ? setIsCloseUp(true) : show(position))}>
              <img src={previewOf(id)} alt={title} loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
        <p className="template-viewer-count" aria-live="polite">{index + 1} / {templates.length}</p>
        {isCloseUp && (
          <div className="template-viewer-close-up">
            <button type="button" onClick={() => setIsCloseUp(false)}><img src={previewOf(template.id)} alt="Revenir à la page entière" /></button>
          </div>
        )}
      </div>
    </AppDialog>
  )
}

/** Téléphone : les catégories en liste déroulante aux couleurs de l'application. */
function CategoryList({ categories, value, onChange }) {
  const [isOpen, setIsOpen] = useState(false)
  const box = useRef(null)
  const button = useRef(null)
  const current = categories.find((category) => category.value === value)

  useEffect(() => {
    if (!isOpen) return undefined
    const close = (event) => { if (!box.current?.contains(event.target)) setIsOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') { setIsOpen(false); button.current?.focus() } }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', onKey) }
  }, [isOpen])

  return (
    <div className={`category-list${isOpen ? ' is-open' : ''}`} ref={box}>
      <button type="button" ref={button} className="category-list-button" aria-expanded={isOpen} aria-controls="category-list-options" onClick={() => setIsOpen(!isOpen)}>
        <span><small>Catégorie</small>{current.label}</span>
        <ChevronDown size={20} aria-hidden="true" />
      </button>
      {isOpen && (
        <ul id="category-list-options">
          {categories.map((category) => (
            <li key={category.value}>
              <button type="button" aria-pressed={category.value === value} onClick={() => { onChange(category.value); setIsOpen(false); button.current?.focus() }}>
                <span className="category-list-check" aria-hidden="true">{category.value === value && <Check size={18} strokeWidth={3} />}</span>
                {category.label}
                <span className="category-list-count">{category.count}<span className="sr-only"> modèles</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Templates() {
  const navigate = useNavigate()
  const { selectedTemplate, setSelectedTemplate, setAccentColor } = useCVStore()
  const [filterCategory, setFilterCategory] = useState('Tous')

  const templatesList = useTemplateCatalog()

  const categories = [
    { label: 'Tous les modèles', value: 'Tous' },
    { label: 'ATS & Classique', value: 'ATS & Classique' },
    { label: 'Tech & Moderne', value: 'Tech & Moderne' },
    { label: 'Créatif & Design', value: 'Créatif & Design' },
    { label: 'Compact & Spécialisé', value: 'Compact & Spécialisé' }
  ].map((category) => ({ ...category, count: category.value === 'Tous' ? templatesList.length : templatesList.filter((t) => t.category === category.value).length }))

  const filteredTemplates = filterCategory === 'Tous'
    ? templatesList
    : templatesList.filter(t => t.category === filterCategory)

  // Le modèle vu en grand est dans l'adresse : « retour » sur le téléphone referme, sans quitter la page.
  const [params, setParams] = useSearchParams()
  const viewedIndex = filteredTemplates.findIndex((template) => template.id === params.get('voir'))

  const handleSelectTemplate = (tpl) => {
    setSelectedTemplate(tpl.id)
    if (tpl.accentColor) {
      setAccentColor(tpl.accentColor)
    }
    navigate('/editeur')
  }

  return (
    <section className="templates-page" aria-labelledby="templates-heading">
      <header className="templates-heading">
        <div>
          {/* Espace insécable : sur téléphone, le titre tient toujours en deux lignes. */}
          <h1 id="templates-heading">Choisissez un{'\u00a0'}<span>modèle</span></h1>
          <p className="templates-intro">Touchez un CV pour le voir en grand.</p>
        </div>
        <div className="templates-heading-side">
          <GamePromo />
          <p className="templates-result-count" aria-live="polite">
            <strong>{filteredTemplates.length}</strong> modèles
          </p>
        </div>
      </header>

      <section className="templates-catalog" aria-label="Catalogue de modèles">
        <div className="templates-filter templates-filter-desktop" role="group" aria-label="Filtrer par catégorie">
          {categories.map(cat => (
            <button
              key={cat.value}
              type="button"
              className={`templates-filter-button relief${filterCategory === cat.value ? ' relief--yellow' : ''}`}
              onClick={() => setFilterCategory(cat.value)}
              aria-pressed={filterCategory === cat.value}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <CategoryList categories={categories} value={filterCategory} onChange={setFilterCategory} />

        {filteredTemplates.length > 0 ? (
          <div className="templates-grid" aria-live="polite">
            {filteredTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isSelected={selectedTemplate === template.id}
                onOpen={() => setParams({ voir: template.id })}
                onUse={() => handleSelectTemplate(template)}
              />
            ))}
          </div>
        ) : (
          <p className="templates-empty-state" role="status">Aucun modèle ne correspond à cette catégorie.</p>
        )}
      </section>

      {viewedIndex >= 0 && (
        <TemplateViewer
          templates={filteredTemplates}
          startIndex={viewedIndex}
          selectedTemplate={selectedTemplate}
          onUse={handleSelectTemplate}
          onClose={() => setParams({}, { replace: true })}
        />
      )}
    </section>
  )
}
