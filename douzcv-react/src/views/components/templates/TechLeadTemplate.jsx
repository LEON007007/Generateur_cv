import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import React from 'react'
import { Mail, Phone, MapPin } from 'lucide-react'

const BAND = '#0F172A'

export default function TechLeadTemplate({ personalInfo, experiences, education, skills, languages, accentColor }) {
  // Couleur d'accent assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  // Sur le bandeau sombre, l'accent est éclairci si besoin (bleu nuit, charbon…)
  const bandInk = inkOn(accentColor, BAND)
  return (
    <div style={{ color: '#0F172A', fontSize: '13px', boxSizing: 'border-box' }}>
      {/* Dark Tech Header */}
      {/* Bandeau élargi de son retrait intérieur : le texte s'aligne sur la marge de 2 cm de la feuille */}
      <div style={{ backgroundColor: BAND, color: '#FFFFFF', padding: '28px 32px', margin: '0 -32px', borderBottom: `4px solid ${bandInk}` }}>
        <div className="flex justify-between items-start flex-wrap gap-4">
          <div className="flex gap-4">
            {personalInfo.avatar && (
              <div style={{ width: '80px', height: '80px', borderRadius: '8px', overflow: 'hidden', border: `2px solid ${bandInk}` }}>
                <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <div>
            <h2 style={{ fontSize: '22px', fontWeight: '600', color: '#FFFFFF', letterSpacing: '-0.02em', margin: 0, lineHeight: 1.15 }}>
              {personalInfo.title || 'Titre professionnel'}
            </h2>
            <h1 style={{ fontSize: '14px', fontWeight: '400', color: '#94A3B8', margin: '4px 0 0' }}>{personalInfo.firstName} {personalInfo.lastName}</h1>
          </div>
          </div>

          <div className="flex-col gap-1" style={{ fontSize: '12px', color: '#CBD5E1', textAlign: 'right' }}>
            {personalInfo.email && <div className="flex items-center justify-end gap-2"><Mail size={13} color={bandInk} /><span>{personalInfo.email}</span></div>}
            {personalInfo.phone && <div className="flex items-center justify-end gap-2"><Phone size={13} color={bandInk} /><span>{personalInfo.phone}</span></div>}
            {personalInfo.location && <div className="flex items-center justify-end gap-2"><MapPin size={13} color={bandInk} /><span>{personalInfo.location}</span></div>}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ padding: '28px 0 0', backgroundColor: '#FFFFFF' }}>
        {/* Profile */}
        {personalInfo.summary && (
          <section style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '8px' }}>
              // Profil professionnel
            </h3>
            <div style={{ color: '#334155', lineHeight: '1.6', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(personalInfo.summary) }} />
          </section>
        )}

        {/* 2-Column Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 240px', gap: '28px' }}>
          {/* Left: Experience */}
          <section>
            <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '14px' }}>
              // Expériences professionnelles
            </h3>
            <div className="flex-col gap-4">
              {experiences.map(exp => (
                <div key={exp.id} style={{ marginBottom: '16px', borderLeft: `2px solid ${accentColor}`, paddingLeft: '12px' }}>
                  <div className="flex justify-between items-baseline flex-wrap gap-1">
                    <strong style={{ fontSize: '14px', color: '#0F172A' }}>{exp.title}</strong>
                    <span style={{ fontSize: '11.5px', color: '#64748B', fontFamily: 'monospace' }}>{dateRange(exp)}</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: ink, fontWeight: '400', marginBottom: '4px', fontStyle: 'italic' }}>{exp.company}</div>
                  <div style={{ color: '#475569', lineHeight: '1.5', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(exp.description) }} />
                </div>
              ))}
            </div>
          </section>

          {/* Droite : Compétences, Formation, Langues */}
          <div className="flex-col gap-5">
            {skills.length > 0 && (
              <section>
                <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '10px' }}>
                  // Compétences
                </h3>
                <div className="flex flex-wrap gap-1">
                  {skills.map((s, i) => (
                    <span key={i} style={{ backgroundColor: '#F1F5F9', color: '#0F172A', border: '1px solid #E2E8F0', padding: '3px 8px', borderRadius: '4px', fontSize: '11px', fontFamily: 'monospace' }}>
                      #{s}
                    </span>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '10px' }}>
                // Formation
              </h3>
              {education.map(edu => (
                <div key={edu.id} style={{ marginBottom: '10px' }}>
                  <div style={{ fontWeight: '700', fontSize: '13px', color: '#0F172A' }}>{edu.degree}</div>
                  <div style={{ fontSize: '12px', color: '#64748B' }}>{edu.school}</div>
                  <div style={{ fontSize: '11px', color: '#64748B', fontFamily: 'monospace' }}>{dateRange(edu)}</div>
                </div>
              ))}
            </section>

            <section>
              <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '8px' }}>
                // Langues
              </h3>
              {languages.map(l => (
                <div key={l.id} className="flex justify-between items-center" style={{ fontSize: '12px', marginBottom: '4px' }}>
                  <span>{l.name}</span>
                  <span style={{ color: '#64748B', fontFamily: 'monospace' }}>{l.level}</span>
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
