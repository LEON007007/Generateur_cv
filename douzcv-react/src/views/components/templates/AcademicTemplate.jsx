import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import React from 'react'

export default function AcademicTemplate({ personalInfo, experiences, education, skills, languages, accentColor }) {
  // Couleur d'accent assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  return (
    <div style={{ color: '#1F2937', lineHeight: '1.5', fontSize: '13px', fontFamily: "'Merriweather', serif" }}>
      {/* Centered Academic Header */}
      <div style={{ textAlign: 'center', marginBottom: '24px', borderBottom: `2px double ${accentColor}`, paddingBottom: '16px' }}>
        {personalInfo.avatar && (
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', margin: '0 auto 12px auto', overflow: 'hidden', border: `2px solid ${accentColor}` }}>
            <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
        <div style={{ fontStyle: 'italic', fontSize: '15px', color: '#4B5563', marginBottom: '8px' }}>
          <strong style={{ display: 'block', fontSize: '19px', fontWeight: '600', fontStyle: 'normal', color: ink }}>{personalInfo.title || 'Titre professionnel'}</strong>
        </div>
        <h1 style={{ fontSize: '26px', fontWeight: '400', color: '#1F2937', marginBottom: '4px' }}>{personalInfo.firstName} {personalInfo.lastName}</h1>
        <div className="flex justify-center flex-wrap gap-3" style={{ fontSize: '12px', color: '#4B5563' }}>
          {personalInfo.email && <span>{personalInfo.email}</span>}
          {personalInfo.phone && <span>• {personalInfo.phone}</span>}
          {personalInfo.location && <span>• {personalInfo.location}</span>}
        </div>
      </div>

      {/* Summary / Research interests */}
      {personalInfo.summary && (
        <section style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #E5E7EB', paddingBottom: '4px', marginBottom: '8px' }}>
            Profil professionnel
          </h2>
          <div style={{ textAlign: 'justify', color: '#374151', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(personalInfo.summary) }} />
        </section>
      )}

      {/* Education (Prioritized in Academic CVs) */}
      <section style={{ marginBottom: '20px' }}>
        <h2 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #E5E7EB', paddingBottom: '4px', marginBottom: '10px' }}>
          Formation
        </h2>
        {education.map(edu => (
          <div key={edu.id} style={{ marginBottom: '10px' }}>
            <div className="flex justify-between items-baseline flex-wrap">
              <strong>{edu.degree}</strong>
              <span style={{ fontSize: '12px', color: '#6B7280' }}>{dateRange(edu)}</span>
            </div>
            <div style={{ fontStyle: 'italic', color: '#4B5563', fontSize: '12.5px' }}>{edu.school}</div>
          </div>
        ))}
      </section>

      {/* Experience */}
      <section style={{ marginBottom: '20px' }}>
        <h2 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #E5E7EB', paddingBottom: '4px', marginBottom: '10px' }}>
          Expériences professionnelles
        </h2>
        {experiences.map(exp => (
          <div key={exp.id} style={{ marginBottom: '14px' }}>
            <div className="flex justify-between items-baseline flex-wrap">
              <strong>{exp.title}</strong>
              <span style={{ fontSize: '12px', color: '#6B7280' }}>{dateRange(exp)}</span>
            </div>
            <div style={{ fontWeight: '400', color: ink, fontStyle: 'italic', fontSize: '12.5px', marginBottom: '4px' }}>{exp.company}</div>
            <div style={{ color: '#374151', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(exp.description) }} />
          </div>
        ))}
      </section>

      {/* Skills and Languages */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #E5E7EB', paddingBottom: '3px', marginBottom: '6px' }}>
            Compétences
          </h2>
          <p style={{ color: '#374151', fontSize: '12.5px' }}>{skills.join(', ')}</p>
        </div>
        <div>
          <h2 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, borderBottom: '1px solid #E5E7EB', paddingBottom: '3px', marginBottom: '6px' }}>
            Langues
          </h2>
          <p style={{ color: '#374151', fontSize: '12.5px' }}>{languages.map(l => `${l.name} (${l.level})`).join(', ')}</p>
        </div>
      </div>
    </div>
  )
}
