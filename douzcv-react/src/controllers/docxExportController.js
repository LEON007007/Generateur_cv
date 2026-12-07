import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Tab,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlignTable,
  WidthType
} from 'docx'
import { buildTemplateLayout } from './docxTemplateLayouts'
import { inkOn } from '../models/cvColors'
import { PAGE, WORD_FONTS, eighths, filled, halfPoints, hex, mix, px } from './docxUnits'

/**
 * Export du CV en document Word natif (.docx), modifiable dans Word, LibreOffice ou Google Docs.
 * La mise en page reprend celle du modèle choisi dans l'application (en-tête, colonnes, bandeaux,
 * couleurs, étiquettes de compétences, photo, icônes) avec des tableaux Word sans bordure.
 * Seul ce que l'utilisateur a saisi est écrit : aucun texte d'exemple pour un champ vide.
 */

export { PAGE, filled, hex, mix, tint } from './docxUnits'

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

// ─── Images : photo recadrée (rond, coins arrondis, carré), initiales, icônes ───────────────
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
  else ctx.roundRect(0, 0, size, size, size * (shape === 'rounded-lg' ? 0.2 : 0.08))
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
    const shapes = ['circle', 'rounded', 'rounded-lg', 'square']
    const images = await Promise.all(shapes.map(draw))
    return Object.fromEntries(shapes.map((shape, index) => [shape, images[index]]).filter(([, data]) => data))
  } catch {
    return {} // Photo inaccessible : le CV est exporté sans elle.
  }
}

function buildInitials(text, { shape, fill, border, color }) {
  if (!canBuildImages()) return null
  return canvasPng(240, (ctx, size) => {
    shapePath(ctx, shape, size)
    ctx.fillStyle = `#${fill}`
    ctx.fill()
    if (border) { ctx.lineWidth = size * 0.05; ctx.strokeStyle = `#${border}`; ctx.stroke() }
    ctx.fillStyle = `#${color}`
    ctx.font = `800 ${Math.round(size * 0.34)}px Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, size / 2, size / 2 + size * 0.02)
  })
}

async function buildIcons(colors) {
  if (!canBuildImages()) return {}
  try {
    const [{ createElement }, { renderToStaticMarkup }, lucide] = await Promise.all([
      import('react'), import('react-dom/server'), import('lucide-react')
    ])
    const names = { mail: lucide.Mail, phone: lucide.Phone, pin: lucide.MapPin, globe: lucide.Globe, user: lucide.User, briefcase: lucide.Briefcase, graduation: lucide.GraduationCap }
    const icons = {}
    for (const color of colors) {
      for (const [name, Icon] of Object.entries(names)) {
        const svg = renderToStaticMarkup(createElement(Icon, { size: 96, color: `#${color}`, strokeWidth: 2 }))
        const image = new Image()
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
        await image.decode()
        const data = await canvasPng(96, (ctx, size) => ctx.drawImage(image, 0, 0, size, size))
        if (data) icons[`${name}:${color}`] = data
      }
    }
    return icons
  } catch {
    return {} // Sans icônes, les coordonnées restent lisibles.
  }
}

// ─── Boîte à outils Word partagée par les mises en page ─────────────────────────────────────
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER }
const NBSP = ' '
const lineFor = (lineHeight) => Math.round(240 * lineHeight / 1.2)

export function createKit({ accent, bandAccent, font, assets }) {
  let listInstance = 0
  let cellDepth = 0
  /** Construit le contenu d'une cellule de tableau. */
  const inCell = (build) => { cellDepth += 1; try { return build() } finally { cellDepth -= 1 } }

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
    // « Lier au suivant » dans une cellule ferait repousser toute la rangée à la page suivante.
    keepNext: cellDepth ? undefined : p.keepNext,
    keepLines: p.keepLines,
    spacing: { before: px(p.before || 0), after: px(p.after || 0), line: p.line ? lineFor(p.line) : undefined },
    indent: p.indent,
    border: p.border,
    shading: p.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: hex(p.fill) } : undefined,
    tabStops: p.tabStops
  })

  const spacer = (heightPx = 4) => new Paragraph({ spacing: { before: 0, after: 0, line: Math.max(20, px(heightPx)), lineRule: 'exact' }, children: [new TextRun({ text: '', size: 2 })] })

  const image = (data, width, height = width) => data ? new ImageRun({ type: 'png', data, transformation: { width, height } }) : null
  const icon = (name, color, size = 13) => image(assets.icons?.[`${name}:${hex(color)}`], size, size)

  /** Texte riche de l'éditeur → paragraphes (puces, listes numérotées, gras, italique…). */
  const rich = (html, s = {}, p = {}) => {
    const blocks = htmlToBlocks(html)
    const numbered = new Map()
    return blocks.map((block, index) => {
      const runs = block.runs.map((item, runIndex) => {
        if (item.break) return new TextRun({ break: 1 })
        let text = item.text
        if (p.quote && index === 0 && runIndex === 0) text = `« ${text}`
        if (p.quote && index === blocks.length - 1 && runIndex === block.runs.length - 1) text = `${text} »`
        return run(text, { ...s, bold: item.bold || s.bold, italics: item.italics || s.italics, underline: item.underline, strike: item.strike })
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
  const dated = (runs, period, width, dateStyle = {}, p = {}) => para([
    ...runs,
    filled(period) ? new TextRun({ children: [new Tab()] }) : null,
    filled(period) ? run(period, dateStyle) : null
  ], { ...p, tabStops: filled(period) ? [{ type: TabStopType.RIGHT, position: Math.max(600, width - (p.indent?.left || 0)) }] : undefined })

  /** Étiquettes de compétences : fond coloré (et bordure) autour de chaque mot. */
  const chips = (items, s = {}, p = {}) => {
    const list = (items || []).filter(filled)
    if (!list.length) return []
    const runs = []
    list.forEach((item, index) => {
      // Espaces insécables + « coupure facultative sans largeur » (U+200B) : la ligne ne se coupe
      // qu'entre deux étiquettes, jamais au milieu d'un mot.
      if (index) runs.push(run(`${NBSP}${NBSP}​`, { size: s.size || 12 }))
      runs.push(run(`${NBSP}${(s.prefix || '') + item.trim()}${NBSP}`.replace(/ /g, NBSP), {
        ...s,
        border: s.borderColor ? border(s.borderColor, 1, BorderStyle.SINGLE, 0) : undefined
      }))
    })
    return [para(runs, { line: 1.9, after: 4, ...p })]
  }

  /**
   * Rangée de colonnes : [{ width (twips), children, fill, padding: [haut, droite, bas, gauche] px,
   * borders, valign }]. Les tableaux sont sans bordure et de largeur fixe.
   */
  const columns = (cells, o = {}) => new Table({
    layout: TableLayoutType.FIXED,
    width: { size: cells.reduce((total, cell) => total + cell.width, 0), type: WidthType.DXA },
    columnWidths: cells.map((cell) => cell.width),
    borders: NO_BORDERS,
    alignment: o.align,
    indent: o.indent ? { size: o.indent, type: WidthType.DXA } : undefined,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    rows: [new TableRow({
      cantSplit: o.cantSplit,
      height: o.minHeight ? { value: o.minHeight, rule: HeightRule.ATLEAST } : undefined,
      children: cells.map((cell) => {
        const [top = 0, right = 0, bottom = 0, left = 0] = cell.padding || []
        const children = cell.children.filter(Boolean)
        // Une cellule Word doit finir par un paragraphe.
        if (!children.length || children[children.length - 1] instanceof Table) children.push(spacer(1))
        return new TableCell({
          width: { size: cell.width, type: WidthType.DXA },
          children,
          shading: cell.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: hex(cell.fill) } : undefined,
          margins: { top: px(top), right: px(right), bottom: px(bottom), left: px(left), marginUnitType: WidthType.DXA },
          verticalAlign: cell.valign || VerticalAlignTable.TOP,
          borders: cell.borders || { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER }
        })
      })
    })]
  })

  /** Bloc titre + nom, précédé de la photo si elle existe. */
  const withAvatar = (width, avatar, paragraphs, o = {}) => {
    if (!avatar?.data) return paragraphs
    const box = px(avatar.size + (o.gap ?? 16))
    const photo = { width: box, children: [para([image(avatar.data, avatar.size)], o.avatarRight ? { align: AlignmentType.RIGHT } : {})], valign: VerticalAlignTable.CENTER }
    const text = { width: Math.max(600, width - box), children: paragraphs, valign: VerticalAlignTable.CENTER }
    // avatarRight : photo à droite du texte (L'Européen) ; sinon à gauche, comme avant.
    return [columns(o.avatarRight ? [text, photo] : [photo, text])]
  }

  const contactList = (info) => [
    ['mail', info.email], ['phone', info.phone], ['pin', info.location]
  ].filter(([, value]) => filled(value)).map(([name, value]) => ({ icon: name, text: value.trim() }))

  /** Coordonnées sur une ligne (icône + texte), séparées par un espace large. */
  const contactsInline = (info, s = {}, p = {}) => {
    const items = contactList(info)
    if (!items.length) return []
    const runs = []
    items.forEach((item, index) => {
      if (index) runs.push(run(s.separator ?? '     ', s))
      if (s.iconColor) runs.push(icon(item.icon, s.iconColor, s.iconSize || 12), run(NBSP, s))
      runs.push(run(item.text, s))
    })
    return [para(runs, p)]
  }

  /** Coordonnées l'une sous l'autre. */
  const contactsStacked = (info, s = {}, p = {}) => contactList(info).map((item) => para([
    s.iconColor ? icon(item.icon, s.iconColor, s.iconSize || 13) : null,
    s.iconColor ? run(`${NBSP}${NBSP}`, s) : null,
    run(item.text, s)
  ], { after: 3, ...p }))

  return { accent, bandAccent, font, assets, inCell, border, run, para, spacer, image, icon, rich, dated, chips, columns, withAvatar, contactsInline, contactsStacked, NBSP, px }
}

// ─── Export ────────────────────────────────────────────────────────────────────────────────
export async function generateNativeDocx({
  personalInfo = {}, experiences = [], education = [], skills = [], languages = [],
  accentColor, selectedTemplate, fontFamily
}) {
  // Accent assombri si besoin pour rester lisible (même règle que l'aperçu) ; sur le bandeau
  // sombre du Tech Lead il est au contraire éclairci.
  const accent = hex(inkOn(accentColor))
  const bandAccent = hex(inkOn(accentColor, '#0F172A'))
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(filled).join(' ').trim()
  const initials = `${(personalInfo.firstName || '').trim()[0] || ''}${(personalInfo.lastName || '').trim()[0] || ''}`.toUpperCase()

  const [avatars, icons, creativeInitials, portfolioInitials] = await Promise.all([
    buildAvatars(personalInfo.avatar),
    buildIcons([accent, bandAccent, 'FFFFFF']),
    initials ? buildInitials(initials, { shape: 'circle', fill: mix(accent, 'FFFFFF', 0.15), border: mix(accent, 'FFFFFF', 0.4), color: 'FFFFFF' }) : null,
    initials ? buildInitials(initials, { shape: 'rounded-lg', fill: accent, color: 'FFFFFF' }) : null
  ])

  const kit = createKit({
    accent,
    bandAccent,
    font: WORD_FONTS[fontFamily] || 'Poppins',
    assets: { avatars, icons, initials: { creative: creativeInitials, portfolio: portfolioInitials } }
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

  const layout = buildTemplateLayout(selectedTemplate, kit, cv)
  const margin = layout.margin ?? PAGE.margin
  // Après un tableau final, Word ajouterait un paragraphe de taille normale (parfois sur une page
  // de plus) : on termine par un paragraphe minuscule.
  if (layout.children[layout.children.length - 1] instanceof Table) layout.children.push(kit.spacer(1))

  const doc = new Document({
    creator: 'douzCv',
    title: fullName ? `CV - ${fullName}` : 'CV',
    description: `Généré par douzCv avec le modèle ${selectedTemplate || "L'Exécutif"}`,
    styles: {
      default: {
        document: {
          run: { font: kit.font, size: 20, color: '1E293B' },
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
          margin: { top: margin, right: margin, bottom: margin, left: margin, header: 300, footer: 300 },
          ...(layout.pageBorders ? { borders: layout.pageBorders } : {})
        }
      },
      children: layout.children
    }]
  })

  return Packer.toBlob(doc)
}
