import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import React from 'react'

export default function CompactOnePageTemplate({ personalInfo, experiences, education, skills, languages, accentColor }) {
  // Couleur d'accent assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  return (
    <div style={{ color: '#1E293B', fontSize: '12px', lineHeight: '1.4' }}>
      {/* Ultra Compact Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `2px solid ${accentColor}`, paddingBottom: '8px', marginBottom: '12px' }}>
        <div className="flex items-center gap-3">
          {personalInfo.avatar && (
            <div style={{ width: '48px', height: '48px', borderRadius: '4px', overflow: 'hidden', border: `1px solid ${accentColor}` }}>
              <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          <div>
            <div style={{ fontSize: '17px', fontWeight: '600', color: ink, lineHeight: 1.15 }}>{personalInfo.title || 'Titre professionnel'}</div>
            <h1 style={{ fontSize: '14px', fontWeight: '400', color: '#334155', margin: '3px 0 0' }}>{personalInfo.firstName} {personalInfo.lastName}</h1>
          </div>
        </div>
        <div style={{ fontSize: '11px', color: '#64748B', textAlign: 'right', lineHeight: '1.4' }}>
          <div>{personalInfo.email} • <span style={{ whiteSpace: 'nowrap' }}>{personalInfo.phone}</span></div>
          <div>{personalInfo.location}</div>
        </div>
      </div>

      {/* Summary */}
      {personalInfo.summary && (
        <section style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '13px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #CBD5E1', paddingBottom: '2px', marginBottom: '6px' }}>
            Profil professionnel
          </div>
          <div style={{ fontSize: '11.5px', color: '#334155' }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(personalInfo.summary) }} />
        </section>
      )}

      {/* Experience Section */}
      <section style={{ marginBottom: '12px' }}>
        <div style={{ fontSize: '13px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #CBD5E1', paddingBottom: '2px', marginBottom: '6px' }}>
          Expériences professionnelles
        </div>
        {experiences.map(exp => (
          <div key={exp.id} style={{ marginBottom: '8px' }}>
            <div className="flex justify-between items-baseline">
              <strong style={{ fontSize: '12.5px', color: '#0F172A' }}>{exp.title} — {exp.company}</strong>
              <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '400' }}>{dateRange(exp)}</span>
            </div>
            <div style={{ color: '#475569', fontSize: '11.5px', marginTop: '1px', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(exp.description) }} />
          </div>
        ))}
      </section>

      {/* Formation, Compétences et Langues sur 3 colonnes */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 0.8fr', gap: '14px', borderTop: '1px solid #E2E8F0', paddingTop: '8px' }}>
        <section>
          <div style={{ fontSize: '13px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '4px' }}>
            Formation
          </div>
          {education.map(edu => (
            <div key={edu.id} style={{ marginBottom: '4px', fontSize: '11px' }}>
              <strong>{edu.degree}</strong>, {edu.school} ({dateRange(edu)})
            </div>
          ))}
        </section>

        <section>
          <div style={{ fontSize: '13px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '4px' }}>
            Compétences
          </div>
          <p style={{ fontSize: '11px', color: '#334155' }}>
            {skills.join(' • ')}
          </p>
        </section>

        <section>
          <div style={{ fontSize: '13px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '4px' }}>
            Langues
          </div>
          <div style={{ fontSize: '11px', color: '#334155' }}>
            {languages.map(l => (
              <div key={l.id}>{l.name}: {l.level}</div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
