import {
  AlignmentType,
  BorderStyle,
  Document,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Tab,
  TabStopType,
  TextRun,
  TextWrappingSide,
  TextWrappingType,
  VerticalPositionRelativeFrom
} from 'docx'
import { buildTemplateLayout } from './docxTemplateLayouts'
import { inkOn } from '../models/cvColors'
import { cvFonts, cvStyle } from '../models/cvStyles'
import { PAGE, WORD_FONTS, eighths, filled, halfPoints, hex, px } from './docxUnits'

/**
 * Export du CV en document Word natif (.docx), modifiable dans Word, LibreOffice ou Google Docs.
 * La mise en page reprend celle du modèle choisi dans l'application : une seule colonne, avec de vrais
 * titres Word et sans tableau, pour rester lisible par les logiciels de recrutement (ATS).
 * Seul ce que l'utilisateur a saisi est écrit : aucun texte d'exemple pour un champ vide.
 */

// « Janv. 2022 – Présent », ou une seule date si l'autre est vide ou identique.
export function formatPeriod(startDate, endDate) {
  const parts = [startDate, endDate].map((part) => String(part || '').trim()).filter(Boolean)
  if (parts.length === 2 && parts[0] === parts[1]) return parts[1]
  return parts.join(' – ')
}

/**
 * HTML de l'éditeur → blocs { kind: 'paragraph' | 'bullet' | 'number', list, runs: [{ text, bold, italics, underline, strike }] }.
 * Les entités (&rsquo;, &nbsp;…) sont décodées par le navigateur.
 */
export function htmlToBlocks(html) {
  if (!filled(html)) return []
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const blocks = []
  let current = null
  let listCount = 0

  const flush = () => {
    if (current && current.runs.some((run) => run.text.trim())) {
      current.runs[0].text = current.runs[0].text.replace(/^\s+/, '')
      const last = current.runs[current.runs.length - 1]
      last.text = last.text.replace(/\s+$/, '')
      blocks.push(current)
    }
    current = null
  }
  const open = (kind = 'paragraph', list = 0) => { flush(); current = { kind, list, runs: [] } }
  const inItem = () => current && current.kind !== 'paragraph'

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
      listCount += 1
      const nextList = { ordered: tag === 'ol', id: listCount }
      node.childNodes.forEach((child) => walk(child, nextStyle, nextList))
      flush()
      return
    }
    if (tag === 'li') {
      open(list?.ordered ? 'number' : 'bullet', list?.id || 0)
      // Une sous-liste éventuelle devient des puces à la suite.
      node.childNodes.forEach((child) => walk(child, nextStyle, list))
      flush()
      return
    }
    if (/^(p|div|h[1-6]|blockquote)$/.test(tag)) {
      // Un paragraphe à l'intérieur d'un élément de liste reste dans cet élément.
      if (!(inItem() && tag === 'p')) open()
      node.childNodes.forEach((child) => walk(child, nextStyle, list))
      if (!inItem()) flush()
      return
    }
    node.childNodes.forEach((child) => walk(child, nextStyle, list))
  }

  doc.body.firstChild.childNodes.forEach((child) => walk(child, {}, null))
  flush()
  return blocks
}

// ─── Photo recadrée (rond, coins arrondis, carré) ───────────────────────────────────────────
const canBuildImages = () => typeof document !== 'undefined' && typeof createImageBitmap === 'function'

function canvasPng(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  draw(canvas.getContext('2d'), size)
  return new Promise((resolve) => canvas.toBlob(async (blob) => resolve(blob ? new Uint8Array(await blob.arrayBuffer()) : null), 'image/png'))
}

function shapePath(ctx, shape, size) {
  ctx.beginPath()
  if (shape === 'circle') ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  else if (shape === 'square' || typeof ctx.roundRect !== 'function') ctx.rect(0, 0, size, size)
  else ctx.roundRect(0, 0, size, size, size * 0.1)
}

async function buildAvatars(url) {
  if (!filled(url) || !canBuildImages()) return {}
  try {
    const response = await fetch(url)
    if (!response.ok) return {}
    const bitmap = await createImageBitmap(await response.blob())
    const size = 360
    const scale = Math.max(size / bitmap.width, size / bitmap.height)
    const draw = (shape) => canvasPng(size, (ctx) => {
      shapePath(ctx, shape, size)
      ctx.clip()
      ctx.drawImage(bitmap, (size - bitmap.width * scale) / 2, (size - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale)
    })
    const shapes = ['circle', 'rounded', 'square']
    const images = await Promise.all(shapes.map(draw))
    return Object.fromEntries(shapes.map((shape, index) => [shape, images[index]]).filter(([, data]) => data))
  } catch {
    return {} // Photo inaccessible : le CV est exporté sans elle.
  }
}

// ─── Boîte à outils Word partagée par les mises en page ─────────────────────────────────────
const lineFor = (lineHeight) => Math.round(240 * lineHeight / 1.2)

export function createKit({ accent, barColor, font, headFont, assets }) {
  let listInstance = 0

  /** Bordure : épaisseur en px, espace en points. */
  const border = (color, width = 1, style = BorderStyle.SINGLE, space = 4) => ({ style, size: eighths(width), color: hex(color), space })

  const run = (text, s = {}) => new TextRun({
    text,
    font: s.font || font,
    size: halfPoints(s.size || 13),
    color: hex(s.color, '1E293B'),
    bold: s.bold,
    italics: s.italics,
    underline: s.underline,
    strike: s.strike,
    allCaps: s.caps,
    characterSpacing: s.letter ? Math.round(s.letter * 15) : undefined,
    shading: s.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: hex(s.fill) } : undefined,
    border: s.border
  })

  const para = (children, p = {}) => new Paragraph({
    children: children.filter(Boolean),
    alignment: p.align,
    heading: p.heading,
    keepNext: p.keepNext,
    spacing: { before: px(p.before || 0), after: px(p.after || 0), line: p.line ? lineFor(p.line) : undefined },
    indent: p.indent,
    border: p.border,
    shading: p.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: hex(p.fill) } : undefined,
    tabStops: p.tabStops
  })

  const spacer = (heightPx = 4) => new Paragraph({ spacing: { before: 0, after: 0, line: Math.max(20, px(heightPx)), lineRule: 'exact' }, children: [new TextRun({ text: '', size: 2 })] })

  const image = (data, width, height = width) => data ? new ImageRun({ type: 'png', data, transformation: { width, height } }) : null
  /** Photo posée à droite ou à gauche de la page ; le texte passe à côté. */
  const floatingImage = (data, size, side) => new ImageRun({
    type: 'png',
    data,
    transformation: { width: size, height: size },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: side === 'left' ? HorizontalPositionAlign.LEFT : HorizontalPositionAlign.RIGHT },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
      wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES },
      margins: { left: side === 'left' ? 0 : 200000, right: side === 'left' ? 200000 : 0 }
    }
  })

  /** Texte riche de l'éditeur → paragraphes (puces, listes numérotées, gras, italique…). */
  const rich = (html, s = {}, p = {}) => {
    const blocks = htmlToBlocks(html)
    const numbered = new Map()
    return blocks.map((block) => {
      const runs = block.runs.map((item) => {
        if (item.break) return new TextRun({ break: 1 })
        return run(item.text, { ...s, bold: item.bold || s.bold, italics: item.italics || s.italics, underline: item.underline, strike: item.strike })
      })
      const left = p.indent?.left || 0
      let numbering
      if (block.kind === 'bullet') numbering = { reference: 'cv-bullets', level: 0 }
      if (block.kind === 'number') {
        if (!numbered.has(block.list)) numbered.set(block.list, (listInstance += 1))
        numbering = { reference: 'cv-numbers', level: 0, instance: numbered.get(block.list) }
      }
      return new Paragraph({
        children: runs,
        numbering,
        alignment: p.align,
        indent: numbering ? { left: left + 300, hanging: 220 } : p.indent,
        border: p.border,
        shading: p.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: hex(p.fill) } : undefined,
        spacing: { before: 0, after: px(p.after ?? 2), line: lineFor(p.line || 1.5) }
      })
    })
  }

  /** Ligne avec un texte à gauche et la période calée à droite (tabulation à droite). */
  const dated = (runs, period, dateStyle = {}, p = {}) => para([
    ...runs,
    filled(period) ? new TextRun({ children: [new Tab()] }) : null,
    filled(period) ? run(period, dateStyle) : null
  ], { ...p, tabStops: filled(period) ? [{ type: TabStopType.RIGHT, position: PAGE.width - 2 * PAGE.margin }] : undefined })

  return { accent, barColor, headFont, assets, border, run, para, spacer, image, floatingImage, rich, dated, px }
}

// ─── Export ────────────────────────────────────────────────────────────────────────────────
export async function generateNativeDocx({
  personalInfo = {}, experiences = [], education = [], skills = [], languages = [],
  accentColor, selectedTemplate, fontFamily
}) {
  // Accent assombri si besoin pour rester lisible (même règle que l'aperçu).
  const accent = hex(inkOn(accentColor))
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(filled).join(' ').trim()
  const style = cvStyle(selectedTemplate)
  const fonts = cvFonts(style, fontFamily)
  const kit = createKit({
    accent,
    barColor: hex(accentColor),
    font: WORD_FONTS[fonts.text],
    headFont: WORD_FONTS[fonts.head],
    assets: { avatars: await buildAvatars(personalInfo.avatar) }
  })

  const cv = {
    info: personalInfo,
    fullName,
    experiences: (experiences || []).filter((exp) => filled(exp.title) || filled(exp.company) || htmlToBlocks(exp.description).length),
    education: (education || []).filter((edu) => filled(edu.degree) || filled(edu.school)),
    skills: (skills || []).filter(filled).map((skill) => skill.trim()),
    languages: (languages || []).filter((lang) => filled(lang.name)),
    period: (item) => formatPeriod(item.startDate, item.endDate)
  }

  const doc = new Document({
    creator: 'douzCv',
    title: fullName ? `CV - ${fullName}` : 'CV',
    description: `Généré par douzCv avec le modèle ${selectedTemplate || "L'Exécutif"}`,
    styles: {
      default: {
        document: {
          run: { font: WORD_FONTS[fonts.text], size: 20, color: '1E293B' },
          paragraph: { spacing: { before: 0, after: 0 } }
        }
      }
    },
    numbering: {
      config: [
        {
          reference: 'cv-bullets',
          levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 220 } } } }]
        },
        {
          reference: 'cv-numbers',
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 260 } } } }]
        }
      ]
    },
    sections: [{
      properties: {
        page: {
          size: { width: PAGE.width, height: PAGE.height },
          margin: { top: PAGE.margin, right: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, header: 300, footer: 300 }
        }
      },
      children: buildTemplateLayout(style, kit, cv)
    }]
  })

  return Packer.toBlob(doc)
}
