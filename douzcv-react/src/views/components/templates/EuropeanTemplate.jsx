import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import React from 'react'
import { Mail, Phone, MapPin } from 'lucide-react'

/**
 * « L'Européen » : modèle original douzCv à deux colonnes.
 * En-tête (intitulé du poste, nom, photo), bande de coordonnées teintée, puis une colonne
 * principale (profil, expériences et formation avec les dates à gauche) et une colonne latérale
 * (compétences, langues) séparée par un filet. Grands titres du modèle Word : majuscules,
 * graisse normale, précédés d'un petit losange de couleur.
 */
const DATE_COLUMN = '108px'

function Heading({ ink, children }) {
  return (
    <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, margin: '0 0 12px' }}>
      <span aria-hidden="true" style={{ width: '7px', height: '7px', backgroundColor: ink, transform: 'rotate(45deg)', flexShrink: 0 }} />
      {children}
    </h3>
  )
}

/** Une ligne « dates | contenu » (expériences, formation). */
function DatedRow({ period, children }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `${DATE_COLUMN} 1fr`, columnGap: '14px', marginBottom: '14px' }}>
      <div style={{ fontSize: '11.5px', fontWeight: '400', color: '#64748B', lineHeight: 1.5, paddingTop: '2px' }}>{period}</div>
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  )
}

export default function EuropeanTemplate({ personalInfo, experiences, education, skills, languages, accentColor }) {
  // Couleur d'accent assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  const contacts = [
    [personalInfo.email, Mail],
    [personalInfo.phone, Phone],
    [personalInfo.location, MapPin]
  ].filter(([value]) => value)

  return (
    <div style={{ color: '#1F2937', fontSize: '13px' }}>
      {/* En-tête : intitulé du poste, nom, photo à droite */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '24px', marginBottom: '16px' }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: '26px', fontWeight: '600', lineHeight: 1.15, color: ink, margin: 0 }}>
            {personalInfo.title || 'Titre professionnel'}
          </h2>
          <h1 style={{ fontSize: '16px', fontWeight: '400', color: '#334155', margin: '6px 0 0' }}>
            {personalInfo.firstName || 'Prénom'} {personalInfo.lastName || 'Nom'}
          </h1>
          <div style={{ width: '48px', height: '3px', backgroundColor: ink, marginTop: '12px', borderRadius: '2px' }} />
        </div>
        {personalInfo.avatar && (
          <div style={{ flexShrink: 0, width: '96px', height: '96px', borderRadius: '50%', overflow: 'hidden', boxShadow: `0 0 0 3px #FFFFFF, 0 0 0 5px ${ink}` }}>
            <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
      </header>

      {/* Bande de coordonnées */}
      {contacts.length > 0 && (
        <div className="flex flex-wrap items-center" style={{ gap: '6px 22px', backgroundColor: `${ink}0F`, borderRadius: '6px', padding: '10px 14px', marginBottom: '24px', fontSize: '12.5px', color: '#334155' }}>
          {contacts.map(([value, Icon], index) => (
            <div key={index} className="flex items-center gap-2" style={{ minWidth: 0 }}>
              <Icon size={14} color={ink} style={{ flexShrink: 0 }} />
              <span>{value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="cv-preview-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 200px', columnGap: '24px' }}>
        {/* Colonne principale */}
        <div>
          {personalInfo.summary && (
            <section style={{ marginBottom: '22px' }}>
              <Heading ink={ink}>Profil professionnel</Heading>
              <div style={{ fontSize: '13px', lineHeight: 1.6, color: '#374151' }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(personalInfo.summary) }} />
            </section>
          )}

          {experiences.length > 0 && (
            <section style={{ marginBottom: '22px' }}>
              <Heading ink={ink}>Expériences professionnelles</Heading>
              {experiences.map((exp) => (
                <DatedRow key={exp.id} period={dateRange(exp)}>
                  <div style={{ fontSize: '14px', fontWeight: '700', color: '#111827', lineHeight: 1.35 }}>{exp.title}</div>
                  {exp.company && <div style={{ fontSize: '12.5px', fontWeight: '400', fontStyle: 'italic', color: ink, margin: '1px 0 4px' }}>{exp.company}</div>}
                  <div style={{ fontSize: '12.5px', lineHeight: 1.55, color: '#4B5563' }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(exp.description) }} />
                </DatedRow>
              ))}
            </section>
          )}

          {education.length > 0 && (
            <section>
              <Heading ink={ink}>Formation</Heading>
              {education.map((edu) => (
                <DatedRow key={edu.id} period={dateRange(edu)}>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#111827', lineHeight: 1.35 }}>{edu.degree}</div>
                  {edu.school && <div style={{ fontSize: '12.5px', color: '#4B5563' }}>{edu.school}</div>}
                </DatedRow>
              ))}
            </section>
          )}
        </div>

        {/* Colonne latérale */}
        <aside style={{ borderLeft: '1px solid #E2E8F0', paddingLeft: '20px' }}>
          {skills.length > 0 && (
            <section style={{ marginBottom: '22px' }}>
              <Heading ink={ink}>Compétences</Heading>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {skills.map((skill, index) => (
                  <li key={index} style={{ fontSize: '12.5px', color: '#334155', lineHeight: 1.4, padding: '4px 0', borderBottom: '1px dashed #E2E8F0' }}>{skill}</li>
                ))}
              </ul>
            </section>
          )}

          {languages.length > 0 && (
            <section>
              <Heading ink={ink}>Langues</Heading>
              {languages.map((lang) => (
                <div key={lang.id} style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#1F2937' }}>{lang.name}</div>
                  {lang.level && <div style={{ fontSize: '12px', color: '#64748B' }}>{lang.level}</div>}
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
