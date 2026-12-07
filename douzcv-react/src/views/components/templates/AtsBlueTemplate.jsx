import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import React from 'react'
import { Mail, Phone, MapPin } from 'lucide-react'

/**
 * « L'ATS Bleu » : une seule colonne, lisible par les logiciels de recrutement (ATS).
 * Grands titres repris du modèle Word « CV ATS bleu » : Profil professionnel, Expériences
 * professionnelles, Formation, Compétences, Langues. En-tête identique aux autres modèles
 * douzCv : intitulé du poste en grand, puis le nom, puis les coordonnées.
 */
// Grands titres comme dans le modèle Word : majuscules, graisse normale, sans espacement de lettres
const sectionTitle = (ink) => ({
  fontSize: '15px',
  fontWeight: '400',
  textTransform: 'uppercase',
  color: ink,
  borderBottom: `1.5px solid ${ink}33`,
  paddingBottom: '4px',
  margin: '0 0 12px'
})

const listStyle = { margin: 0, paddingLeft: '18px', listStyleType: 'disc', fontSize: '13px', lineHeight: 1.55, color: '#374151' }

export default function AtsBlueTemplate({ personalInfo, experiences, education, skills, languages, accentColor }) {
  // Couleur d'accent assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  const h = sectionTitle(ink)
  const contacts = [
    [personalInfo.email, Mail],
    [personalInfo.phone, Phone],
    [personalInfo.location, MapPin]
  ].filter(([value]) => value)

  return (
    <div style={{ color: '#1F2937' }}>
      {/* En-tête : intitulé du poste, nom, coordonnées */}
      <header style={{ display: 'flex', alignItems: 'center', gap: '22px', marginBottom: '18px' }}>
        {personalInfo.avatar && (
          <div style={{ flexShrink: 0, width: '92px', height: '92px', borderRadius: '50%', overflow: 'hidden', border: `3px solid ${accentColor}` }}>
            <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: '25px', fontWeight: '600', lineHeight: 1.2, color: ink, margin: '0 0 10px' }}>
            {personalInfo.title || 'Titre professionnel'}
          </h2>
          <h1 style={{ fontSize: '16px', fontWeight: '400', margin: '0 0 10px', color: '#334155' }}>
            {personalInfo.firstName || 'Prénom'} {personalInfo.lastName || 'Nom'}
          </h1>
          <div className="flex flex-wrap items-center" style={{ gap: '6px 18px', fontSize: '13px', color: '#4B5563' }}>
            {contacts.map(([value, Icon], index) => (
              <div key={index} className="flex items-center gap-2" style={{ minWidth: 0 }}>
                <Icon size={14} color={ink} style={{ flexShrink: 0 }} />
                <span>{value}</span>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div style={{ height: '3px', backgroundColor: accentColor, borderRadius: '2px', marginBottom: '22px' }} />

      {/* Profil professionnel */}
      {personalInfo.summary && (
        <section style={{ marginBottom: '22px' }}>
          <h3 style={h}>Profil professionnel</h3>
          <div style={{ fontSize: '13.5px', lineHeight: 1.6, color: '#374151' }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(personalInfo.summary) }} />
        </section>
      )}

      {/* Expériences professionnelles */}
      {experiences.length > 0 && (
        <section style={{ marginBottom: '22px' }}>
          <h3 style={h}>Expériences professionnelles</h3>
          {experiences.map((exp) => (
            <div key={exp.id} style={{ marginBottom: '16px' }}>
              <div className="flex justify-between items-baseline flex-wrap" style={{ gap: '2px 12px' }}>
                <div style={{ fontSize: '15px', fontWeight: '700', color: '#111827' }}>{exp.title}</div>
                <div style={{ fontSize: '12px', fontWeight: '400', color: '#6B7280' }}>{dateRange(exp)}</div>
              </div>
              <div style={{ fontSize: '13px', fontWeight: '400', color: ink, margin: '1px 0 5px', fontStyle: 'italic' }}>{exp.company}</div>
              <div style={{ fontSize: '13px', lineHeight: 1.55, color: '#374151' }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(exp.description) }} />
            </div>
          ))}
        </section>
      )}

      {/* Formation */}
      {education.length > 0 && (
        <section style={{ marginBottom: '22px' }}>
          <h3 style={h}>Formation</h3>
          {education.map((edu) => {
            const period = dateRange(edu)
            return (
              <div key={edu.id} style={{ marginBottom: '10px' }}>
                <div style={{ fontSize: '14px', fontWeight: '700', color: '#111827' }}>{edu.degree}</div>
                <div style={{ fontSize: '13px', color: '#4B5563' }}>
                  {edu.school}
                  {period !== '' && <span style={{ color: '#6B7280' }}>{edu.school ? ' | ' : ''}{period}</span>}
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Compétences */}
      {skills.length > 0 && (
        <section style={{ marginBottom: '22px' }}>
          <h3 style={h}>Compétences</h3>
          <ul style={{ ...listStyle, columns: 2, columnGap: '28px' }}>
            {skills.map((skill, index) => (
              <li key={index} style={{ breakInside: 'avoid', marginBottom: '3px' }}>{skill}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Langues */}
      {languages.length > 0 && (
        <section>
          <h3 style={h}>Langues</h3>
          <ul style={listStyle}>
            {languages.map((lang) => (
              <li key={lang.id} style={{ marginBottom: '3px' }}>
                <strong style={{ color: '#1F2937' }}>{lang.name}</strong>
                {lang.level && <span> : {lang.level}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
