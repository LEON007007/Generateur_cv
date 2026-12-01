import React, { useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronUp, ListChecks, Plus } from 'lucide-react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { CITIES, DEGREES, JOB_TITLES, LANGUAGES, suggestSkills } from '../../models/cvSuggestions'
import '../styles/editor-checklists.css'

const stripHtml = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim()

/** Ouvre une section de l'éditeur (Accordion) et l'amène à l'écran. */
export const openEditorSection = (sectionId) => window.dispatchEvent(new CustomEvent('douzcv:open-section', { detail: sectionId }))

// Élément de la checklist → section de l'éditeur à ouvrir.
const SECTION_OF = {
  name: 'infos', title: 'infos', email: 'infos', phone: 'infos', summary: 'infos', location: 'infos',
  experience: 'experiences', dates: 'experiences', missions: 'experiences',
  education: 'education', skills: 'skills', languages: 'languages'
}

/**
 * Checklist « Mon CV est-il prêt ? » en haut de l'éditeur : chaque point manquant ouvre la section
 * concernée. Les points obligatoires sont ceux qui débloquent l'espace Candidatures.
 */
export function CvChecklist({ cv }) {
  const [open, setOpen] = useState(false)
  const items = useMemo(() => {
    const base = getCvCompleteness(cv).checks.map((check) => ({ ...check, required: true }))
    const experiences = cv.experiences || []
    const extra = [
      { id: 'location', label: 'Ville', ok: Boolean(cv.personalInfo?.location?.trim()) },
      { id: 'dates', label: 'Dates de chaque expérience', ok: experiences.length > 0 && experiences.every((item) => item.startDate?.trim()) },
      { id: 'missions', label: 'Missions décrites pour chaque expérience', ok: experiences.length > 0 && experiences.every((item) => stripHtml(item.description).length > 20) },
      { id: 'languages', label: 'Au moins une langue', ok: (cv.languages || []).some((item) => item.name?.trim()) }
    ]
    return [...base, ...extra]
  }, [cv])
  const done = items.filter((item) => item.ok).length
  const percent = Math.round((done / items.length) * 100)
  const next = items.find((item) => !item.ok)

  return (
    <section className={`cv-checklist${open ? ' is-open' : ''}`} aria-label="Checklist du CV">
      <button type="button" className="cv-checklist-head" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <ListChecks size={18} aria-hidden="true" />
        <span className="cv-checklist-title">Mon CV est-il prêt ?</span>
        <span className="cv-checklist-count">{done}/{items.length}</span>
        {open ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
      </button>
      <div className="cv-checklist-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Avancement du CV">
        <span style={{ width: `${percent}%` }} />
      </div>
      {!open && next && (
        <button type="button" className="cv-checklist-next" onClick={() => openEditorSection(SECTION_OF[next.id])}>
          Prochaine étape : <strong>{next.label}</strong>
        </button>
      )}
      {!open && !next && <p className="cv-checklist-next is-done">Tout est rempli : votre CV est prêt à être envoyé.</p>}
      {open && (
        <ul className="cv-checklist-list">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" className={`cv-checklist-item${item.ok ? ' is-ok' : ''}`} onClick={() => openEditorSection(SECTION_OF[item.id])}>
                <span className="cv-checklist-box" aria-hidden="true">{item.ok && <Check size={13} strokeWidth={3} />}</span>
                <span className="cv-checklist-label">{item.label}</span>
                {!item.ok && <span className={`cv-checklist-tag${item.required ? ' is-required' : ''}`}>{item.required ? 'Requis' : 'Conseillé'}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Compétences à cocher, proposées selon le titre et les expériences du CV. */
export function SkillSuggestions({ personalInfo, experiences, skills, onAdd }) {
  const suggestions = useMemo(
    () => suggestSkills({ title: personalInfo?.title, experiences }, skills),
    [personalInfo?.title, experiences, skills]
  )
  if (!suggestions.length) return null
  return (
    <div className="skill-suggest">
      <p className="skill-suggest-label">Compétences suggérées pour votre métier, cliquez pour les ajouter :</p>
      <div className="skill-suggest-list">
        {suggestions.map((skill) => (
          <button key={skill} type="button" className="skill-suggest-chip" onClick={() => onAdd(skill)}>
            <Plus size={13} aria-hidden="true" /> {skill}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Listes de suggestions partagées par les champs de l'éditeur (balises <datalist>). */
export function EditorDatalists() {
  return (
    <>
      <datalist id="cv-job-titles">{JOB_TITLES.map((value) => <option key={value} value={value} />)}</datalist>
      <datalist id="cv-degrees">{DEGREES.map((value) => <option key={value} value={value} />)}</datalist>
      <datalist id="cv-cities">{CITIES.map((value) => <option key={value} value={value} />)}</datalist>
      <datalist id="cv-languages">{LANGUAGES.map((value) => <option key={value} value={value} />)}</datalist>
    </>
  )
}
