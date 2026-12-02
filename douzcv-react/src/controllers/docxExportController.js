import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle
} from 'docx'

/**
 * Export du CV en document Word natif (.docx), modifiable dans Word, LibreOffice ou Google Docs.
 * Seul ce que l'utilisateur a saisi est écrit : aucun texte d'exemple pour un champ vide.
 * Les textes riches (profil, missions, détails des formations) gardent leurs puces, listes
 * numérotées, gras, italique et souligné.
 */
const FONT = 'Calibri'
const TEXT_COLOR = '1E293B'
const MUTED_COLOR = '64748B'
const DARK_COLOR = '0F172A'

const filled = (value) => typeof value === 'string' ? value.trim() !== '' : value != null && value !== false

// « Janv. 2022 – Présent », ou une seule date si l'autre est vide ou identique.
export function formatPeriod(startDate, endDate) {
  const parts = [startDate, endDate].map((part) => String(part || '').trim()).filter(Boolean)
  if (parts.length === 2 && parts[0] === parts[1]) return parts[1]
  return parts.join(' – ')
}

/**
 * HTML de l'éditeur → blocs { kind: 'paragraph' | 'bullet' | 'number', index, runs: [{ text, bold, italics, underline, strike }] }.
 * Les entités (&rsquo;, &nbsp;…) sont décodées par le navigateur.
 */
export function htmlToBlocks(html) {
  if (!filled(html)) return []
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const blocks = []
  let current = null

  const flush = () => {
    if (current && current.runs.some((run) => run.text.trim())) {
      // Espaces en trop au début et à la fin du bloc.
      current.runs[0].text = current.runs[0].text.replace(/^\s+/, '')
      const last = current.runs[current.runs.length - 1]
      last.text = last.text.replace(/\s+$/, '')
      blocks.push(current)
    }
    current = null
  }
  const open = (kind = 'paragraph', index = 0) => { flush(); current = { kind, index, runs: [] } }

  const walk = (node, style, list) => {
    if (node.nodeType === 3) {
      const text = node.nodeValue.replace(/\s+/g, ' ')
      if (!text.trim() && !current) return
      if (!current) open()
      current.runs.push({ text, ...style })
      return
    }
    if (node.nodeType !== 1) return
    const tag = node.tagName.toLowerCase()
    if (tag === 'br') { if (current) current.runs.push({ text: '', break: true }); return }

    const nextStyle = {
      ...style,
      ...(tag === 'strong' || tag === 'b' || /^h[1-6]$/.test(tag) ? { bold: true } : {}),
      ...(tag === 'em' || tag === 'i' ? { italics: true } : {}),
      ...(tag === 'u' ? { underline: {} } : {}),
      ...(tag === 's' ? { strike: true } : {})
    }

    if (tag === 'ul' || tag === 'ol') {
      flush()
      const nextList = { ordered: tag === 'ol', count: 0 }
      node.childNodes.forEach((child) => walk(child, nextStyle, nextList))
      flush()
      return
    }
    if (tag === 'li') {
      const kind = list?.ordered ? 'number' : 'bullet'
      if (list) list.count += 1
      open(kind, list?.count || 1)
      // Une sous-liste éventuelle devient des puces à la suite.
      node.childNodes.forEach((child) => walk(child, nextStyle, list))
      flush()
      return
    }
    if (/^(p|div|h[1-6]|blockquote)$/.test(tag)) {
      // Un paragraphe à l'intérieur d'un élément de liste reste dans cet élément.
      if (!(current && (current.kind === 'bullet' || current.kind === 'number') && tag === 'p')) open()
      node.childNodes.forEach((child) => walk(child, nextStyle, list))
      if (!(current && (current.kind === 'bullet' || current.kind === 'number'))) flush()
      return
    }
    node.childNodes.forEach((child) => walk(child, nextStyle, list))
  }

  doc.body.firstChild.childNodes.forEach((child) => walk(child, {}, null))
  flush()
  return blocks
}

export async function generateNativeDocx({ personalInfo = {}, experiences = [], education = [], skills = [], languages = [], accentColor, selectedTemplate }) {
  const cleanHex = (accentColor || '#1B3041').replace('#', '')
  const primaryColor = /^[0-9a-f]{6}$/i.test(cleanHex) ? cleanHex : '1B3041'
  const children = []

  const run = (text, options = {}) => new TextRun({ text, font: FONT, ...options })

  // Texte riche → paragraphes Word (puces, numéros, gras…).
  const richParagraphs = (html, size = 20) => htmlToBlocks(html).map((block) => new Paragraph({
    ...(block.kind === 'bullet' ? { bullet: { level: 0 } } : {}),
    ...(block.kind === 'number' ? { indent: { left: 360, hanging: 260 } } : {}),
    spacing: { before: 30, after: 30 },
    children: [
      ...(block.kind === 'number' ? [run(`${block.index}. `, { size, color: TEXT_COLOR })] : []),
      ...block.runs.map((item) => item.break
        ? new TextRun({ break: 1 })
        : run(item.text, { size, color: TEXT_COLOR, bold: item.bold, italics: item.italics, underline: item.underline, strike: item.strike }))
    ]
  }))

  const sectionHeader = (title) => new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 240, after: 100 },
    border: { bottom: { color: 'CBD5E1', space: 3, style: BorderStyle.SINGLE, size: 6 } },
    children: [run(title.toUpperCase(), { bold: true, size: 23, color: primaryColor })]
  })

  // Ligne « Intitulé — Organisme (période) » ; les morceaux vides sont omis.
  const entryHeading = (title, organisation, period, sizes) => {
    const runs = []
    if (filled(title)) runs.push(run(title.trim(), { bold: true, size: sizes.title, color: DARK_COLOR }))
    if (filled(organisation)) runs.push(run(`${runs.length ? '  —  ' : ''}${organisation.trim()}`, { bold: sizes.boldOrg, size: sizes.org, color: primaryColor }))
    if (period) runs.push(run(`${runs.length ? '  ' : ''}(${period})`, { size: 19, color: MUTED_COLOR }))
    return new Paragraph({ keepNext: true, spacing: { before: sizes.before, after: 40 }, children: runs })
  }

  // 1. Nom
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(filled).join(' ').trim()
  children.push(new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { before: 0, after: 60 },
    children: [run((fullName || 'Mon CV').toUpperCase(), { bold: true, size: 38, color: primaryColor })]
  }))

  // 2. Titre
  if (filled(personalInfo.title)) {
    children.push(new Paragraph({
      spacing: { before: 0, after: 120 },
      children: [run(personalInfo.title.trim(), { bold: true, size: 24, color: MUTED_COLOR })]
    }))
  }

  // 3. Coordonnées
  const contactParts = [personalInfo.email, personalInfo.phone, personalInfo.location].filter(filled).map((part) => part.trim())
  if (contactParts.length) {
    children.push(new Paragraph({
      spacing: { before: 0, after: 280 },
      border: { bottom: { color: primaryColor, space: 4, style: BorderStyle.SINGLE, size: 12 } },
      children: [run(contactParts.join('   |   '), { size: 20, color: '475569' })]
    }))
  }

  // 4. Profil
  const summary = richParagraphs(personalInfo.summary, 21)
  if (summary.length) children.push(sectionHeader('Profil'), ...summary)

  // 5. Expériences
  const jobs = (experiences || []).filter((exp) => filled(exp.title) || filled(exp.company) || htmlToBlocks(exp.description).length)
  if (jobs.length) {
    children.push(sectionHeader('Expériences professionnelles'))
    jobs.forEach((exp) => {
      children.push(entryHeading(exp.title, exp.company, formatPeriod(exp.startDate, exp.endDate), { title: 22, org: 21, boldOrg: true, before: 120 }))
      children.push(...richParagraphs(exp.description))
    })
  }

  // 6. Formation
  const studies = (education || []).filter((edu) => filled(edu.degree) || filled(edu.school))
  if (studies.length) {
    children.push(sectionHeader('Formation'))
    studies.forEach((edu) => {
      children.push(entryHeading(edu.degree, edu.school, formatPeriod(edu.startDate, edu.endDate), { title: 21, org: 20, boldOrg: false, before: 100 }))
      children.push(...richParagraphs(edu.description))
    })
  }

  // 7. Compétences
  const skillList = (skills || []).filter(filled)
  if (skillList.length) {
    children.push(sectionHeader('Compétences'))
    children.push(new Paragraph({
      spacing: { before: 60, after: 120 },
      children: [run(skillList.join('   •   '), { bold: true, size: 20, color: '334155' })]
    }))
  }

  // 8. Langues
  const languageList = (languages || []).filter((lang) => filled(lang.name))
  if (languageList.length) {
    children.push(sectionHeader('Langues'))
    languageList.forEach((lang) => {
      children.push(new Paragraph({
        bullet: { level: 0 },
        spacing: { before: 30, after: 30 },
        children: [
          run(lang.name.trim(), { bold: true, size: 20, color: DARK_COLOR }),
          ...(filled(lang.level) ? [run(` : ${lang.level.trim()}`, { size: 20, color: '475569' })] : [])
        ]
      }))
    })
  }

  const doc = new Document({
    creator: 'douzCv',
    title: fullName ? `CV - ${fullName}` : 'CV',
    description: `Généré par douzCv avec le modèle ${selectedTemplate || 'Standard'}`,
    styles: { default: { document: { run: { font: FONT } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
      children
    }]
  })

  return Packer.toBlob(doc)
}
