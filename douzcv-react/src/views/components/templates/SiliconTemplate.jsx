import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import React from 'react'
import { Mail, Phone, MapPin } from 'lucide-react'

export default function SiliconTemplate({ personalInfo, experiences, education, skills, languages, accentColor }) {
  // Couleur d'accent assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  return (
    <div style={{ color: '#0F172A', fontSize: '13px' }}>
      {/* Modern Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '24px', paddingBottom: '20px', borderBottom: '1px solid #E2E8F0' }}>
        <div className="flex gap-4 items-center">
          {personalInfo.avatar && (
            <div style={{ width: '80px', height: '80px', borderRadius: '16px', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
              <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          <div>
            <div style={{ fontSize: '24px', fontWeight: '600', letterSpacing: '-0.03em', color: ink, lineHeight: 1.1 }}>{personalInfo.title || 'Titre professionnel'}</div>
            <h1 style={{ fontSize: '14px', fontWeight: '400', color: '#475569', margin: '4px 0 0' }}>{personalInfo.firstName} {personalInfo.lastName}</h1>
          </div>
        </div>

        <div className="flex flex-wrap gap-3" style={{ fontSize: '12.5px', color: '#475569' }}>
          {personalInfo.email && <div className="flex items-center gap-1.5"><Mail size={13} color={ink} /><span>{personalInfo.email}</span></div>}
          {personalInfo.phone && <div className="flex items-center gap-1.5"><Phone size={13} color={ink} /><span>{personalInfo.phone}</span></div>}
          {personalInfo.location && <div className="flex items-center gap-1.5"><MapPin size={13} color={ink} /><span>{personalInfo.location}</span></div>}
        </div>
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 260px', gap: '32px' }}>
        {/* Left Column: Summary + Experience */}
        <div>
          {personalInfo.summary && (
            <section style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '8px' }}>
                Profil professionnel
              </h3>
              <div style={{ color: '#334155', lineHeight: '1.6', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(personalInfo.summary) }} />
            </section>
          )}

          <section>
            <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '16px' }}>
              Expériences professionnelles
            </h3>
            <div className="flex-col gap-5">
              {experiences.map(exp => (
                <div key={exp.id} style={{ marginBottom: '18px' }}>
                  <div className="flex justify-between items-baseline flex-wrap gap-1">
                    <strong style={{ fontSize: '14.5px', color: '#0F172A' }}>{exp.title}</strong>
                    <span style={{ fontSize: '12px', color: '#64748B', fontWeight: '400' }}>{dateRange(exp)}</span>
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: '400', color: ink, marginBottom: '6px', fontStyle: 'italic' }}>
                    {exp.company}
                  </div>
                  <div style={{ color: '#475569', lineHeight: '1.55', }} className="rich-text-content" dangerouslySetInnerHTML={{ __html: safeHtml(exp.description) }} />
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Skills, Education, Languages */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Skills with modern Silicon Cards */}
          <section>
            <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '12px' }}>
              Compétences
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {skills.map((s, i) => (
                <span key={i} style={{ backgroundColor: '#F1F5F9', color: '#1E293B', padding: '5px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '500', border: '1px solid #E2E8F0' }}>
                  {s}
                </span>
              ))}
            </div>
          </section>

          {/* Education */}
          <section>
            <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '12px' }}>
              Formation
            </h3>
            {education.map(edu => (
              <div key={edu.id} style={{ marginBottom: '12px' }}>
                <div style={{ fontWeight: '700', fontSize: '13px', color: '#0F172A' }}>{edu.degree}</div>
                <div style={{ fontSize: '12.5px', color: '#475569' }}>{edu.school}</div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>{dateRange(edu)}</div>
              </div>
            ))}
          </section>

          {/* Languages */}
          <section>
            <h3 style={{ fontSize: '15px', fontWeight: '400', textTransform: 'uppercase', color: ink, marginBottom: '12px' }}>
              Langues
            </h3>
            {languages.map(l => (
              <div key={l.id} className="flex justify-between items-center" style={{ fontSize: '12.5px', marginBottom: '6px' }}>
                <span style={{ fontWeight: '500', color: '#1E293B' }}>{l.name}</span>
                <span style={{ fontSize: '11.5px', color: '#64748B' }}>{l.level}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}
