import React from 'react'
import { dateRange } from './dateRange'
import { safeHtml } from '../../../models/safeHtml'
import { inkOn } from '../../../models/cvColors'
import { CV_FONTS } from '../../../models/cvFonts'
import { SECTION_TITLES, cvFonts, cvStyle, languagesLine } from '../../../models/cvStyles'

const DARK = '#111827'
const BODY = '#1F2937'
const SOFT = '#4B5563'
const RADIUS = { circle: '50%', rounded: '10px', square: 0 }

const textStyle = (t) => ({
  fontSize: t.size,
  fontWeight: t.weight,
  fontStyle: t.italic ? 'italic' : 'normal',
  textTransform: t.caps ? 'uppercase' : 'none',
  letterSpacing: t.letter ? `${t.letter}px` : 'normal'
})

const Html = ({ html, style }) => (
  <div className="rich-text-content" style={style} dangerouslySetInnerHTML={{ __html: safeHtml(html) }} />
)

/** La feuille des 12 modèles : métier, nom, coordonnées, puis les rubriques, en une seule colonne. */
export default function CvSheet({ template, fontFamily, personalInfo, experiences, education, skills, languages, accentColor }) {
  const s = cvStyle(template)
  const fonts = cvFonts(s, fontFamily)
  const head = { fontFamily: CV_FONTS[fonts.head].css }
  // Couleur choisie, assombrie si besoin pour rester lisible sur la feuille blanche
  const ink = inkOn(accentColor)
  const small = s.size - 0.5
  const center = s.align === 'center'

  const entry = (item, role, place) => {
    const period = dateRange(item)
    const title = { fontSize: s.tight ? s.size : s.size + 1, fontWeight: 700, color: DARK, margin: 0, lineHeight: 1.35 }
    const heading = (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px' }}>
        <h3 style={title}>{role}{s.entry === 'line' && place && <span style={{ fontWeight: 400 }}>, {place}</span>}</h3>
        <span style={{ fontSize: small, color: SOFT, whiteSpace: 'nowrap' }}>{period}</span>
      </div>
    )
    return (
      <div key={item.id} style={{ marginBottom: s.tight ? 7 : 13 }}>
        {s.entry === 'below' ? <h3 style={title}>{role}</h3> : heading}
        {s.entry === 'below' && <div style={{ color: SOFT }}>{place}{place && period !== '' && ', '}{period}</div>}
        {s.entry === 'right' && <div style={{ color: SOFT }}>{place}</div>}
        {item.description && <Html html={item.description} style={{ marginTop: s.tight ? 1 : 4 }} />}
      </div>
    )
  }

  const sections = {
    summary: personalInfo.summary && <Html html={personalInfo.summary} />,
    experiences: experiences.length > 0 && experiences.map((item) => entry(item, item.title, item.company)),
    education: education.length > 0 && education.map((item) => entry(item, item.degree, item.school)),
    skills: skills.length > 0 && <p style={{ margin: 0 }}>{skills.join(', ')}</p>,
    languages: languages.length > 0 && <p style={{ margin: 0 }}>{languagesLine(languages)}</p>
  }

  const sectionTitle = {
    ...head, ...textStyle(s.h),
    color: ink, lineHeight: 1.25, margin: `0 0 ${s.tight ? 4 : 8}px`, textAlign: s.h.center ? 'center' : 'left',
    ...(s.h.rule && { borderBottom: `${s.h.rule}px solid ${ink}`, paddingBottom: '3px' }),
    ...(s.h.over && { borderTop: `${s.h.over}px solid ${ink}`, paddingTop: '6px' }),
    ...(s.h.bar && { borderLeft: `${s.h.bar}px solid ${ink}`, paddingLeft: '10px' }),
    ...(s.h.band && { backgroundColor: `${ink}1A`, padding: '5px 10px', margin: '0 -10px 9px' })
  }

  const photo = personalInfo.avatar && (
    <img
      src={personalInfo.avatar}
      alt=""
      style={{ width: s.photo.size, height: s.photo.size, flexShrink: 0, objectFit: 'cover', borderRadius: RADIUS[s.photo.shape] }}
    />
  )
  const contacts = [personalInfo.email, personalInfo.phone, personalInfo.location].filter(Boolean)

  return (
    <div style={{ fontFamily: CV_FONTS[fonts.text].css, fontSize: s.size, lineHeight: s.tight ? 1.4 : 1.55, color: BODY, '--cv-gap': `${s.gap}px` }}>
      {s.topBar && <div style={{ height: s.topBar, backgroundColor: accentColor, marginBottom: '26px' }} />}
      <header
        style={{
          display: 'flex', gap: center ? '12px' : '24px', alignItems: 'center', marginBottom: s.gap,
          flexDirection: center ? 'column' : s.photo.side === 'left' ? 'row' : 'row-reverse',
          ...(s.headRule && { borderBottom: `${s.headRule.width}px ${s.headRule.double ? 'double' : 'solid'} ${ink}`, paddingBottom: '14px' })
        }}
      >
        {photo}
        <div style={{ flex: center ? 'none' : 1, minWidth: 0, maxWidth: '100%', textAlign: s.align }}>
          {personalInfo.title && <p style={{ ...head, ...textStyle(s.job), margin: 0, lineHeight: 1.15, color: s.darkJob ? DARK : ink }}>{personalInfo.title}</p>}
          <h1 style={{ ...head, ...textStyle(s.name), margin: s.tight ? '2px 0' : '6px 0 5px', lineHeight: 1.25, color: s.name.accent ? ink : DARK }}>
            {personalInfo.firstName} {personalInfo.lastName}
          </h1>
          <p style={{ margin: 0, fontSize: small, color: SOFT }}>
            {contacts.map((contact, index) => (
              <React.Fragment key={index}>{index > 0 && ' | '}<span>{contact}</span></React.Fragment>
            ))}
          </p>
        </div>
      </header>

      {s.order.map((key) => sections[key] && (
        <section key={key} style={{ marginBottom: s.gap }}>
          <h2 style={sectionTitle}>{SECTION_TITLES[key]}</h2>
          {sections[key]}
        </section>
      ))}
    </div>
  )
}
