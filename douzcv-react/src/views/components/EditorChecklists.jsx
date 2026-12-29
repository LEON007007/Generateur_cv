import React, { useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Plus } from 'lucide-react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { suggestSkills } from '../../models/cvSuggestions'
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
 * concernée. Le pourcentage est celui des points obligatoires, qui débloquent l'espace Candidatures.
 */
export function CvChecklist({ cv }) {
  const [open, setOpen] = useState(false)
  const { percent, complete, total, done: requiredDone, checks } = useMemo(() => getCvCompleteness(cv), [cv])
  const missing = total - requiredDone
  const items = useMemo(() => {
    const base = checks.map((check) => ({ ...check, required: true }))
    const experiences = cv.experiences || []
    const extra = [
      { id: 'location', label: 'Ville', ok: Boolean(cv.personalInfo?.location?.trim()) },
      { id: 'dates', label: 'Dates de chaque expérience', ok: experiences.length > 0 && experiences.every((item) => item.startDate?.trim()) },
      { id: 'missions', label: 'Missions décrites pour chaque expérience', ok: experiences.length > 0 && experiences.every((item) => stripHtml(item.description).length > 20) },
      { id: 'languages', label: 'Au moins une langue', ok: (cv.languages || []).some((item) => item.name?.trim()) }
    ]
    return [...base, ...extra]
  }, [cv, checks])
  const done = items.filter((item) => item.ok)
  const todo = items.filter((item) => !item.ok)

  return (
    <section className={`cv-checklist${open ? ' is-open' : ''}${complete ? ' is-complete' : ''}`} aria-label="Checklist du CV">
      <button type="button" className="cv-checklist-head" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="cv-checklist-ring" style={{ '--done': percent }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Avancement du CV">
          {!complete ? <b>{percent}%</b> : <Check size={20} strokeWidth={3} aria-hidden="true" />}
        </span>
        <span className="cv-checklist-text">
          <strong>Mon CV est-il prêt ?</strong>
          <span>{missing ? `Il reste ${missing} point${missing > 1 ? 's' : ''} à remplir pour pouvoir postuler` : todo.length ? 'Rempli à 100 % : vous pouvez postuler. Quelques conseils pour l’améliorer.' : 'Tout est rempli : votre CV est prêt à être envoyé.'}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {!open && todo[0] && (
        <button type="button" className="cv-checklist-next" onClick={() => openEditorSection(SECTION_OF[todo[0].id])}>
          <i aria-hidden="true"><ArrowRight size={14} strokeWidth={3} /></i> <span>Prochaine étape : <strong>{todo[0].label}</strong></span>
        </button>
      )}
      {open && (
        <div className="cv-checklist-body">
          {todo.length > 0 && (
            <ul className="cv-checklist-todo">
              {todo.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => openEditorSection(SECTION_OF[item.id])}>
                    <i aria-hidden="true"><ArrowRight size={14} strokeWidth={3} /></i>
                    <span>{item.label}</span>
                    <small className={item.required ? 'is-required' : ''}>{item.required ? 'Requis' : 'Conseillé'}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {done.length > 0 && (
            <>
              <p>Déjà fait</p>
              <ul className="cv-checklist-done">
                {done.map((item) => (
                  <li key={item.id}><button type="button" onClick={() => openEditorSection(SECTION_OF[item.id])}><Check size={14} strokeWidth={3} aria-hidden="true" /> {item.label}</button></li>
                ))}
              </ul>
            </>
          )}
        </div>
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
            <Plus size={14} strokeWidth={2.6} aria-hidden="true" /> {skill}
          </button>
        ))}
      </div>
    </div>
  )
}
