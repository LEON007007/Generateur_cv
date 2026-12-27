import { AlignmentType, BorderStyle, HeadingLevel, Paragraph } from 'docx'
import { filled, tint } from './docxUnits'
import { SECTION_TITLES, languagesLine } from '../models/cvStyles'

/**
 * Mise en page Word des 12 modèles : la même feuille en une colonne que l'aperçu (templates/CvSheet.jsx),
 * avec les styles de models/cvStyles.js. Uniquement des paragraphes : aucun tableau, que beaucoup de
 * logiciels de recrutement (ATS) lisent mal. Tailles en px CSS.
 */
const DARK = '111827'
const BODY = '1F2937'
const SOFT = '4B5563'

const look = (s, color, font) => ({ size: s.size, bold: s.weight >= 600, italics: s.italic, caps: s.caps, letter: s.letter, color, font })

/** Trait horizontal sur toute la largeur. */
const rule = (k, color, width, after) => new Paragraph({
  spacing: { before: 0, after: k.px(after), line: 20, lineRule: 'exact' },
  border: { bottom: k.border(color, width, BorderStyle.SINGLE, 0) },
  children: []
})

function header(k, cv, s, ink) {
  const { info, fullName } = cv
  const center = s.align === 'center'
  const align = center ? AlignmentType.CENTER : AlignmentType.LEFT
  const photo = k.assets.avatars?.[s.photo.shape]
  const contacts = [info.email, info.phone, info.location].filter(filled).map((value) => value.trim()).join(' | ')

  // Centré : la photo au-dessus. Sinon, elle flotte à côté du texte (pas de tableau).
  const lines = [
    filled(info.title) && [k.run(info.title.trim(), look(s.job, s.darkJob ? DARK : ink, k.headFont)), { line: 1.15 }],
    fullName && [k.run(fullName, look(s.name, s.name.accent ? ink : DARK, k.headFont)), { before: 5, after: 4, line: 1.2, heading: HeadingLevel.TITLE }],
    contacts && [k.run(contacts, { size: s.size - 0.5, color: SOFT }), {}]
  ].filter(Boolean)
  const out = photo && center ? [k.para([k.image(photo, s.photo.size)], { align, after: 10 })] : []
  lines.forEach(([run, options], index) => {
    const floating = photo && !center && index === 0 ? k.floatingImage(photo, s.photo.size, s.photo.side) : null
    const last = index === lines.length - 1
    out.push(k.para([floating, run], {
      align,
      ...options,
      ...(last ? {
        after: photo && !center ? 0 : s.headRule ? s.gap : s.gap + 4,
        border: s.headRule && !(photo && !center) ? { bottom: k.border(ink, s.headRule.width / (s.headRule.double ? 3 : 1), s.headRule.double ? BorderStyle.DOUBLE : BorderStyle.SINGLE, 10) } : undefined
      } : {})
    }))
  })
  // Photo à côté du texte : le trait et la première rubrique commencent sous elle.
  if (photo && !center) {
    out.push(k.spacer(Math.max(8, s.photo.size - 64)))
    if (s.headRule) out.push(rule(k, ink, s.headRule.width, s.gap))
  }
  return out
}

const sectionTitle = (k, s, key, ink, first) => k.para(
  [k.run(SECTION_TITLES[key], look(s.h, ink, k.headFont))],
  {
    before: first ? 0 : s.gap - 4,
    after: s.tight ? 4 : 7,
    align: s.h.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    keepNext: true,
    heading: HeadingLevel.HEADING_1,
    fill: s.h.band ? tint(ink, 0.1) : undefined,
    indent: s.h.bar ? { left: k.px(12) } : undefined,
    border: {
      ...(s.h.rule && { bottom: k.border(ink, s.h.rule, BorderStyle.SINGLE, 2) }),
      ...(s.h.over && { top: k.border(ink, s.h.over, BorderStyle.SINGLE, 4) }),
      ...(s.h.bar && { left: k.border(ink, s.h.bar, BorderStyle.SINGLE, 7) })
    }
  }
)

function entries(k, s, cv, list, roleKey, placeKey) {
  const small = { size: s.size - 0.5, color: SOFT }
  return list.flatMap((item, index) => {
    const role = k.run((item[roleKey] || '').trim(), { size: s.tight ? s.size : s.size + 1, bold: true, color: DARK })
    const place = (item[placeKey] || '').trim()
    const period = cv.period(item)
    const spacing = { before: index ? (s.tight ? 5 : 9) : 0, keepNext: true }
    const text = k.rich(item.description, { size: s.size, color: BODY }, { line: s.tight ? 1.35 : 1.45 })
    if (s.entry === 'below') {
      const under = [place, period].filter(Boolean).join(', ')
      return [k.para([role], spacing), ...(under ? [k.para([k.run(under, { size: s.size, color: SOFT })], { after: 2 })] : []), ...text]
    }
    if (s.entry === 'line') return [k.dated([role, place && k.run(`, ${place}`, { size: s.size, color: DARK })], period, small, spacing), ...text]
    return [k.dated([role], period, small, spacing), ...(place ? [k.para([k.run(place, { size: s.size, color: SOFT })], { after: 2 })] : []), ...text]
  })
}

/** Paragraphes Word du CV, dans l'ordre des rubriques du modèle. */
export function buildTemplateLayout(s, k, cv) {
  const ink = k.accent
  const line = (text) => (text ? [k.para([k.run(text, { size: s.size, color: BODY })], { line: 1.45 })] : [])
  const content = {
    summary: k.rich(cv.info.summary, { size: s.size, color: BODY }, { line: 1.45 }),
    experiences: entries(k, s, cv, cv.experiences, 'title', 'company'),
    education: entries(k, s, cv, cv.education, 'degree', 'school'),
    skills: line(cv.skills.join(', ')),
    languages: line(languagesLine(cv.languages))
  }
  const keys = s.order.filter((key) => content[key].length)
  return [
    ...(s.topBar ? [rule(k, k.barColor, s.topBar, 18)] : []),
    ...header(k, cv, s, ink),
    ...keys.flatMap((key, index) => [sectionTitle(k, s, key, ink, index === 0), ...content[key]])
  ]
}
