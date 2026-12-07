import { AlignmentType, BorderStyle, Paragraph, VerticalAlignTable } from 'docx'
import { MONO, PAGE, SERIF, filled, mix, px, tint } from './docxUnits'

/**
 * Mises en page Word des 14 modèles de CV (voir views/components/templates/*.jsx).
 * Chaque fonction reçoit la boîte à outils Word (k) et le contenu du CV (cv), et renvoie
 * { children, margin?, pageBorders? }. Tailles en px CSS, comme dans les modèles.
 */

const CONTENT = PAGE.width - 2 * PAGE.margin

// Nom du modèle (y compris les anciens noms) → mise en page.
const TEMPLATE_KEYS = {
  'Le Créatif': 'creative', 'Le Créatif Studio': 'creative',
  'Le Minimaliste (ATS)': 'minimalist', 'Le Minimaliste Pur': 'minimalist',
  "L'Académique & Recherche": 'academic', "L'Académique": 'academic',
  'Le Tech Lead': 'techlead', 'Le Tech Lead / Dev': 'techlead',
  'Le Silicon Valley': 'silicon', 'Le Silicon': 'silicon',
  "L'Ingénieur & Industriel": 'engineer', "L'Ingénieur": 'engineer',
  "L'Élégant Prestige": 'prestige', 'Le Prestige': 'prestige',
  'Le Portfolio Visuel': 'portfolio', 'Le Portfolio': 'portfolio',
  'Le Condensé 1-Page': 'compact', 'Le Condensé': 'compact',
  "L'International / Expat": 'international', "L'International": 'international',
  'Le Polyvalent Pro-Afrique': 'proafrique', 'Pro-Afrique': 'proafrique',
  "L'ATS Bleu": 'atsbleu',
  "L'Européen": 'europeen'
}
export const templateKey = (name) => TEMPLATE_KEYS[name] || 'executive'

// ─── Briques communes ──────────────────────────────────────────────────────────────────────
// Trait horizontal (séparateur sous l'en-tête).
const rule = (k, color, width, before = 0, after = 0, style = BorderStyle.SINGLE) => new Paragraph({
  spacing: { before: px(before), after: px(after), line: 20, lineRule: 'exact' },
  border: { bottom: k.border(color, width, style, 0) },
  children: []
})

// Grands titres repris du modèle Word « CV bleu » : majuscules, graisse normale, sans espacement de lettres.
const heading = (k, text, h, first) => k.para([
  ...(h.icon ? [k.icon(h.icon, h.color || k.accent, 16), k.run('  ', { size: h.size })] : []),
  k.run(`${h.prefix || ''}${text}`, { size: Math.max(h.size || 0, h.minSize ?? 15), color: h.color || k.accent, caps: h.caps !== false, font: h.font, italics: h.italics })
], {
  before: first ? 0 : (h.before ?? 22),
  after: h.after ?? 8,
  keepNext: true,
  indent: h.indent,
  border: h.rule ? { bottom: k.border(h.rule.color, h.rule.width || 1, h.rule.style || BorderStyle.SINGLE, 3) } : undefined
})

/** Sections empilées : seules celles qui ont du contenu sont écrites. */
const sections = (k, h, list) => list
  .filter(([, content]) => content.length)
  .flatMap(([title, content, override], index) => [heading(k, title, { ...h, ...override }, index === 0), ...content])

const avatar = (k, shape, size) => ({ data: k.assets.avatars?.[shape], size })

/** Colonne principale + colonne latérale ; l'écart est une marge intérieure de la première cellule. */
const split = (k, total, sidePx, gapPx, main, side, o = {}) => {
  const sideWidth = px(sidePx)
  const firstWidth = total - sideWidth
  const cells = o.sideFirst
    ? [{ width: sideWidth, children: k.inCell(() => side(sideWidth - px(o.sidePadding?.[1] || 0) - px(o.sidePadding?.[3] || 0))), padding: o.sidePadding, fill: o.sideFill },
        { width: firstWidth, children: k.inCell(() => main(firstWidth - px(o.mainPadding?.[1] || 0) - px(o.mainPadding?.[3] || 0))), padding: o.mainPadding }]
    : [{ width: firstWidth, children: k.inCell(() => main(firstWidth - px(gapPx))), padding: [0, gapPx, 0, 0] },
        { width: sideWidth, children: k.inCell(() => side(sideWidth)) }]
  return k.columns(cells, { minHeight: o.minHeight, indent: o.indent })
}

/** Colonnes de largeurs relatives (bas de page des modèles Minimaliste, Académique, Ingénieur, Condensé). */
const grid = (k, total, ratios, gapPx, builders) => {
  const sum = ratios.reduce((a, b) => a + b, 0)
  const widths = ratios.map((ratio) => Math.round(total * ratio / sum))
  return k.columns(builders.map((build, index) => {
    const last = index === builders.length - 1
    return { width: widths[index], padding: [0, last ? 0 : gapPx, 0, 0], children: k.inCell(() => build(widths[index] - (last ? 0 : px(gapPx)))) }
  }))
}

function experienceList(k, cv, width, e) {
  const out = []
  cv.experiences.forEach((exp, index) => {
    // Avec un filet vertical (Tech Lead, Créatif), le poste est placé dans une cellule bordée à gauche.
    const inner = e.rail ? width - px(e.rail.gap) : width
    const entry = []
    const titleRuns = [k.run(exp.title || '', e.title)]
    if (e.inline && filled(exp.company)) titleRuns.push(k.run(`${filled(exp.title) ? ' — ' : ''}${exp.company.trim()}`, e.inlineCompany || e.title))
    entry.push(k.dated(titleRuns, cv.period(exp), inner, e.date, { before: index && !e.rail ? (e.gap ?? 16) : 0, after: 1, keepNext: true }))
    if (!e.inline && filled(exp.company)) entry.push(k.para([k.run(exp.company.trim(), e.company)], { after: 3, keepNext: true }))
    entry.push(...k.rich(exp.description, e.desc, { line: e.line || 1.5 }))
    if (e.rail) {
      if (index) out.push(k.spacer(e.gap ?? 16))
      out.push(k.columns([{
        width,
        padding: [0, 0, 2, e.rail.gap],
        borders: { left: k.border(e.rail.color, e.rail.width || 2, BorderStyle.SINGLE, 0) },
        children: entry
      }], { cantSplit: false }))
    } else {
      out.push(...entry)
    }
    if (e.dashed && index < cv.experiences.length - 1) out.push(rule(k, e.dashed, 1, 0, 0, BorderStyle.DASHED))
  })
  return out
}

function educationList(k, cv, width, d) {
  const out = []
  cv.education.forEach((edu, index) => {
    const before = index ? (d.gap ?? 10) : 0
    const period = cv.period(edu)
    const school = filled(edu.school) ? edu.school.trim() : ''
    const degree = filled(edu.degree) ? edu.degree.trim() : ''
    if (d.variant === 'academic') {
      out.push(k.dated([k.run(degree, d.degree)], period, width, d.date, { before, keepNext: true }))
      if (school) out.push(k.para([k.run(school, d.school)]))
    } else if (d.variant === 'right') {
      out.push(k.dated([k.run(degree, d.degree), school ? k.run(`${degree ? ', ' : ''}${school}`, d.school) : null].filter(Boolean), period, width, d.date, { before }))
    } else if (d.variant === 'engineer') {
      out.push(k.para([k.run(degree, d.degree)], { before, keepNext: true }))
      const line = [school, period ? `(${period})` : ''].filter(Boolean).join(' ')
      if (line) out.push(k.para([k.run(line, d.school)]))
    } else if (d.variant === 'compact') {
      out.push(k.para([
        k.run(degree, d.degree),
        school ? k.run(`${degree ? ', ' : ''}${school}`, d.school) : null,
        period ? k.run(` (${period})`, d.school) : null
      ].filter(Boolean), { before: index ? 4 : 0 }))
    } else {
      if (degree) out.push(k.para([k.run(degree, d.degree)], { before, keepNext: true }))
      if (school) out.push(k.para([k.run(school, d.school)], { before: degree ? 0 : before, keepNext: Boolean(period) }))
      if (period) out.push(k.para([k.run(period, d.date)], { before: degree || school ? 0 : before }))
    }
    out.push(...k.rich(edu.description, d.desc || d.school, { line: 1.4 }))
  })
  return out
}

const languageRows = (k, cv, width, s) => cv.languages.map((lang) => k.dated(
  [k.run(lang.name.trim(), s.name)],
  filled(lang.level) ? (s.badge ? `${k.NBSP}${lang.level.trim()}${k.NBSP}` : lang.level.trim()) : '',
  width, s.level, { after: s.after ?? 4 }
))

const languageText = (cv, format = 'paren') => cv.languages.map((lang) => {
  const level = filled(lang.level) ? lang.level.trim() : ''
  if (!level) return lang.name.trim()
  return format === 'colon' ? `${lang.name.trim()}: ${level}` : `${lang.name.trim()} (${level})`
})

const textLine = (k, text, s, p) => (filled(text) ? [k.para([k.run(text, s)], p)] : [])

const titleLine = (k, cv, s, p = {}) => textLine(k, cv.info.title?.trim(), s, p)
const nameLine = (k, cv, s, p = {}) => textLine(k, cv.fullName, s, p)

// ─── 1. L'Exécutif ─────────────────────────────────────────────────────────────────────────
function executive(k, cv) {
  const a = k.accent
  const h = { size: 13, letter: 1.3, rule: { color: 'E5E7EB' }, after: 10, before: 26 }
  const header = [
    ...titleLine(k, cv, { size: 25, bold: true, color: a }, { after: 10, line: 1.15 }),
    ...nameLine(k, cv, { size: 16, color: '334155' }, { after: 8 }),
    ...k.contactsInline(cv.info, { size: 13, color: '4B5563', iconColor: a, iconSize: 14 })
  ]
  return {
    children: [
      ...k.withAvatar(CONTENT, avatar(k, 'circle', 100), header, { gap: 24 }),
      rule(k, a, 3, 20, 24),
      split(k, CONTENT, 260, 32,
        (w) => sections(k, h, [
          ['Profil professionnel', k.rich(cv.info.summary, { size: 13.5, color: '374151' }, { line: 1.6 })],
          ['Expériences professionnelles', experienceList(k, cv, w, {
            title: { size: 15, bold: true, color: '111827' }, date: { size: 12, color: '6B7280' },
            company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '374151' }, gap: 18
          })]
        ]),
        (w) => sections(k, h, [
          ['Compétences', k.chips(cv.skills, { size: 12, color: '1F2937', fill: 'F3F4F6', borderColor: 'E5E7EB' })],
          ['Formation', educationList(k, cv, w, { degree: { size: 14, bold: true, color: '111827' }, school: { size: 13, color: '4B5563' }, date: { size: 12, color: '6B7280' }, gap: 12 })],
          ['Langues', languageRows(k, cv, w, { name: { size: 13, color: '1F2937' }, level: { size: 12, color: '6B7280' }, after: 6 })]
        ]))
    ]
  }
}

// ─── 2. Le Créatif : barre latérale colorée sur toute la hauteur ─────────────────────────────
function creative(k, cv) {
  const a = k.accent
  const soft = (alpha) => mix(a, 'FFFFFF', alpha) // blanc transparent posé sur la couleur
  const sideHeading = { size: 13, minSize: 13, color: 'FFFFFF', rule: { color: soft(0.2) }, after: 8, before: 22 }
  const mainHeading = { size: 14, letter: 1.1, after: 10, before: 26 }
  const photo = k.assets.avatars?.circle || k.assets.initials?.creative
  const center = { align: AlignmentType.CENTER }
  const rail = { color: tint(a, 0.15), width: 2, gap: 16 }

  return {
    // Colonnes élargies de leur retrait intérieur : le texte s'aligne sur la marge de 2 cm (comme l'aperçu).
    children: [split(k, CONTENT + px(20 + 28), 240, 0,
      (w) => sections(k, mainHeading, [
        ['Profil professionnel', k.rich(cv.info.summary, { size: 13.5, color: '374151' }, { line: 1.6 }), { icon: 'user' }],
        ['Expériences professionnelles', experienceList(k, cv, w, {
          title: { size: 15, bold: true, color: '111827' }, date: { size: 12, color: '6B7280' },
          company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '4B5563' }, gap: 20, rail
        }), { icon: 'briefcase' }],
        ['Formation', educationList(k, cv, w, {
          degree: { size: 14, bold: true, color: '111827' }, school: { size: 13, color: '4B5563' }, date: { size: 12, color: '6B7280' }, gap: 12
        }), { icon: 'graduation' }]
      ]),
      (w) => [
        ...(photo ? [k.para([k.image(photo, 72)], { ...center, after: 10 })] : []),
        ...titleLine(k, cv, { size: 15, bold: true, color: 'FFFFFF' }, { ...center, after: 4, line: 1.25 }),
        ...nameLine(k, cv, { size: 12, color: 'FFFFFF' }, { ...center, after: 6 }),
        ...sections(k, sideHeading, [
          ['Contact', k.contactsStacked(cv.info, { size: 12, color: 'FFFFFF', iconColor: 'FFFFFF' }, { after: 5 })],
          ['Compétences', k.chips(cv.skills, { size: 11, color: 'FFFFFF', fill: soft(0.15) })],
          ['Langues', languageRows(k, cv, w, { name: { size: 12, color: 'FFFFFF' }, level: { size: 11, color: 'FFFFFF' }, after: 5 })]
        ]).map((paragraph, index) => (index === 0 ? [k.spacer(14), paragraph] : [paragraph])).flat()
      ],
      { sideFirst: true, sideFill: a, sidePadding: [32, 20, 32, 20], mainPadding: [32, 28, 32, 28], indent: -px(20), minHeight: PAGE.height - 2 * PAGE.margin - px(64) - 200 })]
  }
}

// ─── 3. Le Minimaliste (ATS) ───────────────────────────────────────────────────────────────
function minimalist(k, cv) {
  const a = k.accent
  const center = { align: AlignmentType.CENTER }
  const h = { size: 13, letter: 1, rule: { color: 'D1D5DB' }, after: 8, before: 24 }
  const photo = k.assets.avatars?.circle
  const contacts = [cv.info.email, cv.info.phone, cv.info.location].filter(filled).map((part) => part.trim()).join('   •   ')
  return {
    children: [
      ...(photo ? [k.para([k.image(photo, 70)], { ...center, after: 10 })] : []),
      ...titleLine(k, cv, { size: 23, bold: true, color: a }, { ...center, after: 4, line: 1.15 }),
      ...nameLine(k, cv, { size: 14, color: '374151', caps: true, letter: 0.7 }, { ...center, after: 6 }),
      ...textLine(k, contacts, { size: 12.5, color: '4B5563' }, center),
      rule(k, '111827', 1, 14, 24),
      ...sections(k, h, [
        ['Profil professionnel', k.rich(cv.info.summary, { size: 13.5, color: '374151' }, { line: 1.6 })],
        ['Expériences professionnelles', experienceList(k, cv, CONTENT, {
          inline: true, title: { size: 14.5, bold: true, color: '111827' }, inlineCompany: { size: 14.5, color: '4B5563' },
          date: { size: 12.5, bold: true, color: '4B5563' }, desc: { size: 13.5, color: '374151' }, gap: 16
        })],
        ['Formation', educationList(k, cv, CONTENT, { variant: 'right', degree: { size: 13.5, bold: true, color: '111827' }, school: { size: 13.5, color: '4B5563' }, date: { size: 12.5, color: '4B5563' }, gap: 8 })]
      ]),
      ...(cv.skills.length || cv.languages.length ? [k.spacer(18), grid(k, CONTENT, [1, 1], 20, [
        () => sections(k, h, [['Compétences', textLine(k, cv.skills.join(' • '), { size: 13.5, color: '374151' }, { line: 1.5 })]]),
        () => sections(k, h, [['Langues', textLine(k, languageText(cv).join(' • '), { size: 13.5, color: '374151' }, { line: 1.5 })]])
      ])] : [])
    ]
  }
}

// ─── 4. L'Académique : tout en police à empattements ────────────────────────────────────────
function academic(k, cv) {
  const a = k.accent
  const serif = (s) => ({ font: SERIF, ...s })
  const center = { align: AlignmentType.CENTER }
  const h = { size: 14, letter: 0.7, rule: { color: 'E5E7EB' }, after: 8, before: 20, font: SERIF }
  const photo = k.assets.avatars?.circle
  const contacts = [cv.info.email, cv.info.phone, cv.info.location].filter(filled).map((part) => part.trim()).join('   •   ')
  return {
    children: [
      ...(photo ? [k.para([k.image(photo, 80)], { ...center, after: 10 })] : []),
      ...titleLine(k, cv, serif({ size: 19, bold: true, color: a }), { ...center, after: 6 }),
      ...nameLine(k, cv, serif({ size: 26, bold: true, color: '1F2937' }), { ...center, after: 4 }),
      ...textLine(k, contacts, serif({ size: 12, color: '4B5563' }), center),
      rule(k, a, 1, 14, 24, BorderStyle.DOUBLE),
      ...sections(k, h, [
        ['Profil professionnel', k.rich(cv.info.summary, serif({ size: 13, color: '374151' }), { line: 1.5, align: AlignmentType.JUSTIFIED })],
        ['Formation', educationList(k, cv, CONTENT, {
          variant: 'academic', degree: serif({ size: 13, bold: true, color: '1F2937' }), date: serif({ size: 12, color: '6B7280' }),
          school: serif({ size: 12.5, italics: true, color: '4B5563' }), desc: serif({ size: 12.5, color: '374151' }), gap: 10
        })],
        ['Expériences professionnelles', experienceList(k, cv, CONTENT, {
          title: serif({ size: 13, bold: true, color: '1F2937' }), date: serif({ size: 12, color: '6B7280' }),
          company: serif({ size: 12.5, italics: true, color: a }), desc: serif({ size: 13, color: '374151' }), gap: 14
        })]
      ]),
      ...(cv.skills.length || cv.languages.length ? [k.spacer(16), grid(k, CONTENT, [1, 1], 16, [
        () => sections(k, { ...h, size: 13, letter: 0 }, [['Compétences', textLine(k, cv.skills.join(', '), serif({ size: 12.5, color: '374151' }), { line: 1.5 })]]),
        () => sections(k, { ...h, size: 13, letter: 0 }, [['Langues', textLine(k, languageText(cv).join(', '), serif({ size: 12.5, color: '374151' }), { line: 1.5 })]])
      ])] : [])
    ]
  }
}

// ─── 5. Le Tech Lead : bandeau sombre ──────────────────────────────────────────────────────
function techlead(k, cv) {
  const a = k.accent
  const dark = '0F172A'
  const h = { size: 13, letter: 1, prefix: '// ', after: 10, before: 24 }
  // Bandeau élargi de son retrait intérieur (32 px) : le texte s'aligne sur la marge de 2 cm.
  const bandInner = CONTENT
  const contactWidth = px(230)
  const identity = [
    ...titleLine(k, cv, { size: 22, bold: true, color: 'FFFFFF' }, { line: 1.15 }),
    ...nameLine(k, cv, { size: 14, color: '94A3B8' }, { before: 4 })
  ]
  const band = k.columns([{
    width: CONTENT + px(64),
    fill: dark,
    padding: [28, 32, 28, 32],
    borders: { bottom: k.border(k.bandAccent || a, 4, BorderStyle.SINGLE, 0) },
    children: [
      k.columns([
        { width: bandInner - contactWidth, children: k.withAvatar(bandInner - contactWidth, avatar(k, 'rounded', 80), identity) },
        { width: contactWidth, children: k.contactsStacked(cv.info, { size: 12, color: 'CBD5E1', iconColor: k.bandAccent || a }, { align: AlignmentType.RIGHT }) }
      ])
    ]
  }], { indent: -px(32) })
  const body = [
    k.spacer(28),
    ...sections(k, h, [['Profil professionnel', k.rich(cv.info.summary, { size: 13, color: '334155' }, { line: 1.6 })]]),
    ...(filled(cv.info.summary) ? [k.spacer(20)] : []),
    split(k, bandInner, 240, 28,
        (w) => sections(k, h, [['Expériences professionnelles', experienceList(k, cv, w, {
          title: { size: 14, bold: true, color: dark }, date: { size: 11.5, color: '64748B', font: MONO },
          company: { size: 12.5, italics: true, color: a }, desc: { size: 13, color: '475569' }, gap: 16, rail: { color: a, width: 2, gap: 12 }
        })]]),
        (w) => sections(k, h, [
          ['Compétences', k.chips(cv.skills, { size: 11, color: dark, fill: 'F1F5F9', borderColor: 'E2E8F0', font: MONO, prefix: '#' })],
          ['Formation', educationList(k, cv, w, { degree: { size: 13, bold: true, color: dark }, school: { size: 12, color: '64748B' }, date: { size: 11, color: '64748B', font: MONO }, gap: 10 })],
          ['Langues', languageRows(k, cv, w, { name: { size: 12, color: dark }, level: { size: 12, color: '64748B', font: MONO } })]
        ]))
  ]
  return { children: [band, ...body] }
}

// ─── 6. Le Silicon ─────────────────────────────────────────────────────────────────────────
function silicon(k, cv) {
  const a = k.accent
  const h = { size: 12, letter: 1.2, after: 10, before: 24 }
  const contactWidth = px(240)
  const identity = [
    ...titleLine(k, cv, { size: 24, bold: true, color: a }, { line: 1.1 }),
    ...nameLine(k, cv, { size: 14, color: '475569' }, { before: 4 })
  ]
  return {
    children: [
      k.columns([
        { width: CONTENT - contactWidth, children: k.withAvatar(CONTENT - contactWidth, avatar(k, 'rounded-lg', 80), identity), valign: VerticalAlignTable.CENTER },
        { width: contactWidth, children: k.contactsStacked(cv.info, { size: 12.5, color: '475569', iconColor: a }, { align: AlignmentType.RIGHT }), valign: VerticalAlignTable.CENTER }
      ]),
      rule(k, 'E2E8F0', 1, 18, 24),
      split(k, CONTENT, 260, 32,
        (w) => sections(k, h, [
          ['Profil professionnel', k.rich(cv.info.summary, { size: 13, color: '334155' }, { line: 1.6 })],
          ['Expériences professionnelles', experienceList(k, cv, w, {
            title: { size: 14.5, bold: true, color: '0F172A' }, date: { size: 12, color: '64748B' },
            company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '475569' }, gap: 18
          })]
        ]),
        (w) => sections(k, h, [
          ['Compétences', k.chips(cv.skills, { size: 12, color: '1E293B', fill: 'F1F5F9', borderColor: 'E2E8F0' })],
          ['Formation', educationList(k, cv, w, { degree: { size: 13, bold: true, color: '0F172A' }, school: { size: 12.5, color: '475569' }, date: { size: 11.5, color: '64748B' }, gap: 12 })],
          ['Langues', languageRows(k, cv, w, { name: { size: 12.5, color: '1E293B' }, level: { size: 11.5, color: '64748B' }, after: 6 })]
        ]))
    ]
  }
}

// ─── 7. L'Ingénieur ────────────────────────────────────────────────────────────────────────
function engineer(k, cv) {
  const a = k.accent
  const h = { size: 13, letter: 1, rule: { color: 'E2E8F0' }, after: 10, before: 22 }
  const contactWidth = px(230)
  const identity = [
    ...titleLine(k, cv, { size: 21, bold: true, color: a }, { line: 1.12 }),
    ...nameLine(k, cv, { size: 14, color: '334155' }, { before: 4 })
  ]
  const languages = languageText(cv).join(', ')
  return {
    children: [
      new Paragraph({ spacing: { before: 0, after: px(18), line: 20, lineRule: 'exact' }, border: { top: k.border(a, 6, BorderStyle.SINGLE, 0) }, children: [] }),
      k.columns([
        { width: CONTENT - contactWidth, children: k.withAvatar(CONTENT - contactWidth, avatar(k, 'square', 70), identity), valign: VerticalAlignTable.CENTER },
        { width: contactWidth, children: k.contactsStacked(cv.info, { size: 12, color: '475569', iconColor: a }, { after: 3 }) }
      ]),
      rule(k, 'CBD5E1', 2, 16, 20),
      ...(filled(cv.info.summary) ? [
        heading(k, 'Profil professionnel', h, true),
        ...k.rich(cv.info.summary, { size: 13, color: '334155' }, {
          line: 1.55, fill: 'F8FAFC', indent: { left: px(14), right: px(14) }, border: { left: k.border(a, 3, BorderStyle.SINGLE, 10) }, after: 0
        }),
        k.spacer(20)
      ] : []),
      ...sections(k, h, [['Expériences professionnelles', experienceList(k, cv, CONTENT, {
        title: { size: 14, bold: true, color: '0F172A' }, date: { size: 12, bold: true, color: '64748B' },
        company: { size: 12.5, italics: true, color: a }, desc: { size: 13, color: '475569' }, gap: 14
      })]]),
      ...(cv.education.length || cv.skills.length || cv.languages.length ? [k.spacer(22), grid(k, CONTENT, [1, 1], 20, [
        (w) => sections(k, h, [['Formation', educationList(k, cv, w, { variant: 'engineer', degree: { size: 13, bold: true, color: '1E293B' }, school: { size: 12, color: '64748B' }, gap: 8 })]]),
        () => sections(k, h, [
          ['Compétences', k.chips(cv.skills, { size: 11.5, bold: true, color: '1E293B', fill: 'F1F5F9', borderColor: 'CBD5E1' })],
          ['Langues', languages ? [k.para([k.run(languages, { size: 12, color: '475569' })])] : []]
        ])
      ])] : [])
    ]
  }
}

// ─── 8. Le Prestige : titres à empattements, sans cadre ──────────────────────────────────────
function prestige(k, cv) {
  const a = k.accent
  const center = { align: AlignmentType.CENTER }
  const margin = PAGE.margin
  const width = PAGE.width - 2 * margin
  const h = { size: 15, letter: 1.2, font: SERIF, rule: { color: tint(a, 0.19) }, after: 12, before: 22 }
  const photo = k.assets.avatars?.circle
  return {
    margin,
    children: [
      ...(photo ? [k.para([k.image(photo, 80)], { ...center, after: 14 })] : []),
      ...titleLine(k, cv, { size: 24, bold: true, italics: true, color: a, font: SERIF }, { ...center, after: 4, line: 1.15 }),
      ...nameLine(k, cv, { size: 14, color: '52525B', caps: true, letter: 1.1 }, { ...center, after: 10 }),
      ...k.contactsInline(cv.info, { size: 12, color: '71717A', iconColor: a }, center),
      k.spacer(8),
      k.columns([{ width: px(60), borders: { bottom: k.border(a, 2, BorderStyle.SINGLE, 0) }, children: [k.spacer(10)] }], { align: AlignmentType.CENTER }),
      k.spacer(24),
      ...(filled(cv.info.summary) ? [
        k.para([k.run('Profil professionnel', { size: 15, bold: true, color: a, caps: true, letter: 1.2, font: SERIF })], { ...center, after: 10, keepNext: true }),
        ...k.rich(cv.info.summary, { size: 13.5, italics: true, color: '3F3F46' }, { ...center, line: 1.65, quote: true, indent: { left: px(20), right: px(20) } }),
        k.spacer(24)
      ] : []),
      split(k, width, 240, 32,
        (w) => sections(k, h, [['Expériences professionnelles', experienceList(k, cv, w, {
          title: { size: 14.5, bold: true, color: '09090B' }, date: { size: 12, color: '71717A' },
          company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '52525B' }, gap: 18
        })]]),
        (w) => sections(k, h, [
          ['Formation', educationList(k, cv, w, { degree: { size: 13, bold: true, color: '09090B' }, school: { size: 12, color: '52525B' }, date: { size: 11, color: '71717A' }, gap: 12 })],
          ['Compétences', k.chips(cv.skills, { size: 11.5, color: '27272A', borderColor: tint(a, 0.25) })],
          ['Langues', languageRows(k, cv, w, { name: { size: 12, color: '18181B' }, level: { size: 12, italics: true, color: '71717A' } })]
        ]))
    ]
  }
}

// ─── 9. Le Portfolio ───────────────────────────────────────────────────────────────────────
function portfolio(k, cv) {
  const a = k.accent
  const h = { size: 12, letter: 1.2, prefix: '// ', after: 10, before: 24 }
  // Encadré élargi de son retrait intérieur (24 px) : le texte s'aligne sur la marge de 2 cm.
  const inner = CONTENT
  const photo = k.assets.avatars?.['rounded-lg'] || k.assets.initials?.portfolio
  const identity = [
    ...titleLine(k, cv, { size: 24, bold: true, color: a }, { line: 1.1 }),
    ...nameLine(k, cv, { size: 14, color: '52525B' }, { before: 4 }),
    ...k.contactsInline(cv.info, { size: 12, color: '71717A', iconColor: a }, { before: 8 })
  ]
  const frame = k.border(tint(a, 0.12), 1, BorderStyle.SINGLE, 0)
  return {
    children: [
      k.columns([{
        width: CONTENT + px(48),
        fill: 'FAFAFA',
        padding: [24, 24, 24, 24],
        borders: { top: frame, bottom: frame, left: frame, right: frame },
        children: k.withAvatar(inner, { data: photo, size: 64 }, identity, { gap: 20 })
      }], { indent: -px(24) }),
      k.spacer(28),
      ...sections(k, h, [['Profil professionnel', k.rich(cv.info.summary, { size: 13.5, color: '3F3F46' }, { line: 1.6 })]]),
      ...(filled(cv.info.summary) ? [k.spacer(24)] : []),
      split(k, CONTENT, 240, 28,
        (w) => sections(k, h, [['Expériences professionnelles', experienceList(k, cv, w, {
          title: { size: 14.5, bold: true, color: '09090B' }, date: { size: 11.5, color: '71717A' },
          company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '52525B' }, gap: 14, dashed: 'E4E4E7'
        })]]),
        (w) => sections(k, h, [
          ['Compétences', k.chips(cv.skills, { size: 11.5, bold: true, color: a, fill: tint(a, 0.07) })],
          ['Formation', educationList(k, cv, w, { degree: { size: 13, bold: true, color: '18181B' }, school: { size: 12, color: '71717A' }, date: { size: 11, color: '71717A' }, gap: 10 })],
          ['Langues', languageRows(k, cv, w, { name: { size: 12, color: '18181B' }, level: { size: 12, color: '71717A' } })]
        ]))
    ]
  }
}

// ─── 10. Le Condensé 1-Page ────────────────────────────────────────────────────────────────
function compact(k, cv) {
  const a = k.accent
  const contactWidth = px(260)
  const identity = [
    ...titleLine(k, cv, { size: 17, bold: true, color: a }, { line: 1.15 }),
    ...nameLine(k, cv, { size: 14, color: '334155' }, { before: 3 })
  ]
  const contactTop = [cv.info.email, cv.info.phone].filter(filled).map((part) => part.trim()).join(' • ')
  const columnHeading = { size: 13, minSize: 13, after: 4, before: 0 }
  return {
    children: [
      k.columns([
        { width: CONTENT - contactWidth, children: k.withAvatar(CONTENT - contactWidth, avatar(k, 'rounded', 48), identity, { gap: 12 }), valign: VerticalAlignTable.CENTER },
        {
          width: contactWidth,
          valign: VerticalAlignTable.CENTER,
          children: [
            ...textLine(k, contactTop, { size: 11, color: '64748B' }, { align: AlignmentType.RIGHT }),
            ...textLine(k, cv.info.location?.trim(), { size: 11, color: '64748B' }, { align: AlignmentType.RIGHT })
          ]
        }
      ]),
      rule(k, a, 2, 8, 12),
      ...(filled(cv.info.summary) ? [heading(k, 'Profil professionnel', { size: 13, minSize: 13, rule: { color: 'CBD5E1' }, after: 6 }, true), ...k.rich(cv.info.summary, { size: 11.5, color: '334155' }, { line: 1.4 }), k.spacer(10)] : []),
      ...sections(k, { size: 13, minSize: 13, rule: { color: 'CBD5E1' }, after: 6 }, [['Expériences professionnelles', experienceList(k, cv, CONTENT, {
        inline: true, title: { size: 12.5, bold: true, color: '0F172A' }, date: { size: 11, bold: true, color: '64748B' },
        desc: { size: 11.5, color: '475569' }, gap: 8, line: 1.4
      })]]),
      ...(cv.education.length || cv.skills.length || cv.languages.length ? [
        rule(k, 'E2E8F0', 1, 12, 8),
        grid(k, CONTENT, [1.2, 1.2, 0.8], 14, [
          () => sections(k, columnHeading, [['Formation', educationList(k, cv, 0, { variant: 'compact', degree: { size: 11, bold: true, color: '1E293B' }, school: { size: 11, color: '1E293B' } })]]),
          () => sections(k, columnHeading, [['Compétences', textLine(k, cv.skills.join(' • '), { size: 11, color: '334155' }, { line: 1.4 })]]),
          () => sections(k, columnHeading, [['Langues', languageText(cv, 'colon').map((text) => k.para([k.run(text, { size: 11, color: '334155' })]))]])
        ])
      ] : [])
    ]
  }
}

// ─── 11. L'International ───────────────────────────────────────────────────────────────────
function international(k, cv) {
  const a = k.accent
  const h = { size: 12.5, letter: 1, rule: { color: 'E2E8F0' }, after: 10, before: 22 }
  // Encadré élargi de son retrait intérieur : le texte s'aligne sur la marge de 2 cm.
  const bandInner = CONTENT
  const contactWidth = px(220)
  const identity = [
    k.para([k.icon('globe', a, 14), k.run('  PROFIL INTERNATIONAL & MOBILITÉ', { size: 12, bold: true, color: a })], { after: 4 }),
    ...titleLine(k, cv, { size: 22, bold: true, color: a }, { line: 1.15 }),
    ...nameLine(k, cv, { size: 15, color: '334155' }, { before: 4 })
  ]
  const box = k.border('E2E8F0', 1, BorderStyle.SINGLE, 0)
  return {
    children: [
      k.columns([{
        width: CONTENT + px(6 + 56),
        fill: tint(a, 0.063),
        padding: [24, 28, 24, 28],
        borders: { left: k.border(a, 6, BorderStyle.SINGLE, 0) },
        children: [k.columns([
          { width: bandInner - contactWidth, children: k.withAvatar(bandInner - contactWidth, avatar(k, 'circle', 72), identity), valign: VerticalAlignTable.CENTER },
          { width: contactWidth, children: k.contactsStacked(cv.info, { size: 12, color: '334155', iconColor: a }, { after: 4 }), valign: VerticalAlignTable.CENTER }
        ])]
      }], { indent: -px(6 + 28) }),
      k.spacer(24),
      ...sections(k, { ...h, rule: null, after: 6 }, [['Profil professionnel', k.rich(cv.info.summary, { size: 13, color: '334155' }, { line: 1.6 })]]),
      ...(filled(cv.info.summary) ? [k.spacer(22)] : []),
      split(k, CONTENT, 240, 28,
        (w) => sections(k, h, [['Expériences professionnelles', experienceList(k, cv, w, {
          title: { size: 14.5, bold: true, color: '0F172A' }, date: { size: 12, bold: true, color: '64748B' },
          company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '475569' }, gap: 18
        })]]),
        (w) => [
          ...(cv.languages.length ? [k.columns([{
            width: w,
            fill: 'F8FAFC',
            padding: [14, 14, 10, 14],
            borders: { top: box, bottom: box, left: box, right: box },
            children: [
              heading(k, 'Langues', { ...h, size: 12, rule: null }, true),
              ...languageRows(k, cv, w - px(28), { name: { size: 12, bold: true, color: '0F172A' }, level: { size: 11, bold: true, color: a, fill: tint(a, 0.08) }, badge: true, after: 6 })
            ]
          }]), k.spacer(20)] : []),
          ...sections(k, { ...h, size: 12 }, [
            ['Compétences', k.chips(cv.skills, { size: 11.5, color: '1E293B', fill: 'F1F5F9' })],
            ['Formation', educationList(k, cv, w, { degree: { size: 12.5, bold: true, color: '0F172A' }, school: { size: 12, color: '64748B' }, date: { size: 11, color: '64748B' }, gap: 10 })]
          ])
        ])
    ]
  }
}

// ─── 12. Pro-Afrique ───────────────────────────────────────────────────────────────────────
function proafrique(k, cv) {
  const a = k.accent
  const h = { size: 13, letter: 1, rule: { color: 'E5E7EB' }, after: 8, before: 22 }
  const contactWidth = px(240)
  const identity = [
    ...titleLine(k, cv, { size: 22, bold: true, color: a }, { line: 1.15 }),
    ...nameLine(k, cv, { size: 15, color: '2C4A63' }, { before: 4 })
  ]
  return {
    children: [
      k.columns([
        { width: CONTENT - contactWidth, children: k.withAvatar(CONTENT - contactWidth, avatar(k, 'rounded', 70), identity), valign: VerticalAlignTable.CENTER },
        { width: contactWidth, children: k.contactsStacked(cv.info, { size: 12.5, color: '4B5563', iconColor: a }, { after: 3 }), valign: VerticalAlignTable.CENTER }
      ]),
      rule(k, a, 3, 18, 22),
      ...sections(k, h, [['Profil professionnel', k.rich(cv.info.summary, { size: 13, color: '374151' }, { line: 1.6 })]]),
      ...(filled(cv.info.summary) ? [k.spacer(22)] : []),
      split(k, CONTENT, 250, 30,
        (w) => sections(k, h, [['Expériences professionnelles', experienceList(k, cv, w, {
          title: { size: 14.5, bold: true, color: '1B3041' }, date: { size: 12, bold: true, color: '6B7280' },
          company: { size: 13, italics: true, color: a }, desc: { size: 13, color: '4B5563' }, gap: 18
        })]]),
        (w) => sections(k, h, [
          ['Formation', educationList(k, cv, w, { degree: { size: 13, bold: true, color: '1B3041' }, school: { size: 12, color: '4B5563' }, date: { size: 11, color: '6B7280' }, gap: 10 })],
          ['Compétences', k.chips(cv.skills, { size: 11.5, color: '1B3041', fill: 'F3F4F6', borderColor: 'E5E7EB' })],
          ['Langues', languageRows(k, cv, w, { name: { size: 12, color: '1B3041' }, level: { size: 12, bold: true, color: '6B7280' } })]
        ]))
    ]
  }
}

// ─── 13. L'ATS Bleu : une colonne, grands titres du modèle Word « CV ATS bleu » ──────────────
const escapeHtml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const htmlList = (items) => (items.length ? `<ul>${items.join('')}</ul>` : '')

function atsbleu(k, cv) {
  const a = k.accent
  const h = { size: 13, letter: 1.3, rule: { color: tint(a, 0.2) }, after: 10, before: 22 }
  const body = { size: 13, color: '374151' }
  const header = [
    ...titleLine(k, cv, { size: 25, bold: true, color: a }, { after: 10, line: 1.2 }),
    ...nameLine(k, cv, { size: 16, color: '334155' }, { after: 8 }),
    ...k.contactsInline(cv.info, { size: 13, color: '4B5563', iconColor: a, iconSize: 14 })
  ]
  const half = Math.ceil(cv.skills.length / 2)
  const skillColumn = (list) => k.rich(htmlList(list.map((skill) => `<li>${escapeHtml(skill)}</li>`)), body, { line: 1.4, after: 3 })
  const skills = cv.skills.length
    ? [grid(k, CONTENT, [1, 1], 28, [() => skillColumn(cv.skills.slice(0, half)), () => skillColumn(cv.skills.slice(half))])]
    : []
  const languages = k.rich(htmlList(cv.languages.map((lang) => {
    const level = filled(lang.level) ? ` : ${escapeHtml(lang.level.trim())}` : ''
    return `<li><strong>${escapeHtml(lang.name.trim())}</strong>${level}</li>`
  })), body, { line: 1.4, after: 3 })
  const education = []
  cv.education.forEach((edu, index) => {
    const degree = filled(edu.degree) ? edu.degree.trim() : ''
    const school = filled(edu.school) ? edu.school.trim() : ''
    const period = cv.period(edu)
    if (degree) education.push(k.para([k.run(degree, { size: 14, bold: true, color: '111827' })], { before: index ? 10 : 0, keepNext: true }))
    if (school || period) {
      education.push(k.para([
        school ? k.run(school, { size: 13, color: '4B5563' }) : null,
        period ? k.run(`${school ? ' | ' : ''}${period}`, { size: 13, color: '6B7280' }) : null
      ].filter(Boolean), { before: degree ? 0 : (index ? 10 : 0) }))
    }
    education.push(...k.rich(edu.description, { size: 12.5, color: '4B5563' }, { line: 1.4 }))
  })

  return {
    children: [
      ...k.withAvatar(CONTENT, avatar(k, 'circle', 92), header, { gap: 22 }),
      rule(k, a, 3, 18, 22),
      ...sections(k, h, [
        ['Profil professionnel', k.rich(cv.info.summary, { size: 13.5, color: '374151' }, { line: 1.6 })],
        ['Expériences professionnelles', experienceList(k, cv, CONTENT, {
          title: { size: 15, bold: true, color: '111827' }, date: { size: 12, bold: true, color: '6B7280' },
          company: { size: 13, italics: true, color: a }, desc: body, gap: 16, line: 1.55
        })],
        ['Formation', education],
        ['Compétences', skills],
        ['Langues', languages]
      ])
    ]
  }
}

// ─── 14. L'Européen : modèle original, dates à gauche, colonne latérale à droite ──────────────
function europeen(k, cv) {
  const a = k.accent
  const h = { size: 15, after: 10, before: 22 }
  const dateWidth = px(108 + 14)
  // Ligne « dates | contenu » : tableau sans bordure à deux cellules.
  const dated = (period, children, width, index) => [
    ...(index ? [k.spacer(14)] : []),
    k.columns([
      { width: dateWidth, padding: [2, 14, 0, 0], children: [k.para([k.run(period || '', { size: 11.5, color: '64748B' })])] },
      { width: width - dateWidth, children }
    ])
  ]
  const header = [
    ...titleLine(k, cv, { size: 26, bold: true, color: a }, { line: 1.15 }),
    ...nameLine(k, cv, { size: 16, color: '334155' }, { before: 6 }),
    k.columns([{ width: px(48), borders: { bottom: k.border(a, 3, BorderStyle.SINGLE, 0) }, children: [k.spacer(8)] }])
  ]
  const contacts = k.columns([{
    width: CONTENT,
    fill: tint(a, 0.06),
    padding: [10, 14, 10, 14],
    children: k.contactsInline(cv.info, { size: 12.5, color: '334155', iconColor: a, iconSize: 14 })
  }])
  return {
    children: [
      ...k.withAvatar(CONTENT, avatar(k, 'circle', 96), header, { gap: 24, avatarRight: true }),
      k.spacer(16),
      contacts,
      k.spacer(24),
      split(k, CONTENT, 200 + 20, 24,
        (w) => sections(k, h, [
          ['Profil professionnel', k.rich(cv.info.summary, { size: 13, color: '374151' }, { line: 1.6 })],
          ['Expériences professionnelles', cv.experiences.flatMap((exp, index) => dated(cv.period(exp), [
            k.para([k.run(exp.title || '', { size: 14, bold: true, color: '111827' })], { keepNext: true }),
            ...(filled(exp.company) ? [k.para([k.run(exp.company.trim(), { size: 12.5, italics: true, color: a })], { after: 3 })] : []),
            ...k.rich(exp.description, { size: 12.5, color: '4B5563' }, { line: 1.5 })
          ], w, index))],
          ['Formation', cv.education.flatMap((edu, index) => dated(cv.period(edu), [
            k.para([k.run(filled(edu.degree) ? edu.degree.trim() : '', { size: 13.5, bold: true, color: '111827' })]),
            ...(filled(edu.school) ? [k.para([k.run(edu.school.trim(), { size: 12.5, color: '4B5563' })])] : [])
          ], w, index))]
        ]),
        (w) => [k.columns([{
          width: w,
          padding: [0, 0, 0, 20],
          borders: { left: k.border('E2E8F0', 1, BorderStyle.SINGLE, 0) },
          children: sections(k, h, [
            ['Compétences', cv.skills.map((skill) => k.para([k.run(skill, { size: 12.5, color: '334155' })], { before: 3, after: 3, border: { bottom: k.border('E2E8F0', 1, BorderStyle.DASHED, 3) } }))],
            ['Langues', cv.languages.flatMap((lang) => [
              k.para([k.run(lang.name.trim(), { size: 12.5, bold: true, color: '1F2937' })], { before: 4 }),
              ...(filled(lang.level) ? [k.para([k.run(lang.level.trim(), { size: 12, color: '64748B' })])] : [])
            ])]
          ])
        }])])
    ]
  }
}

const LAYOUTS = { europeen, executive, creative, minimalist, academic, techlead, silicon, engineer, prestige, portfolio, compact, international, proafrique, atsbleu }

export function buildTemplateLayout(templateName, kit, cv) {
  return LAYOUTS[templateKey(templateName)](kit, cv)
}
