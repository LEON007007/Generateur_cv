import { jsPDF } from 'jspdf'
import { saveAs } from 'file-saver'
import { A4_WIDTH, A4_HEIGHT } from './cvPaginationController'
import { CV_FONTS, ttfFor } from '../models/cvFonts'

function replaceEditableFieldsWithText(root) {
  root.querySelectorAll('input, textarea, select').forEach((field) => {
    const text = field instanceof HTMLSelectElement
      ? field.options[field.selectedIndex]?.text || field.value
      : field.value
    // Champ de lettre sur sa propre ligne (destinataire, entreprise…) : il le reste dans le PDF.
    const block = field.matches('textarea') || field.matches('.cover-letter-editable:not(.cover-letter-editable--inline)')
    const replacement = document.createElement(block ? 'div' : 'span')

    replacement.className = `${field.className} pdf-static-field`
    replacement.textContent = text || ''
    replacement.style.cssText = field.style.cssText
    replacement.style.display = block ? 'block' : 'inline'
    replacement.style.whiteSpace = 'pre-wrap'
    replacement.style.height = 'auto'
    replacement.style.minHeight = field.matches('textarea') ? '0' : replacement.style.minHeight
    replacement.style.resize = 'none'
    replacement.removeAttribute('placeholder')
    field.replaceWith(replacement)
  })
}

// ─── Le PDF est écrit en vrai texte, à la même place que dans l'aperçu ────────────────────────
// Texte sélectionnable et lisible par les logiciels de recrutement (ATS), polices intégrées, traits et
// fonds dessinés : aucune photo de la page, aucun texte caché.

/** « rgb(17 24 39 / 50%) » posé sur du papier blanc → [r, g, b], ou null si transparent. */
function onPaper(color, opacity = 1) {
  const [r, g, b, a = 1] = (color.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number)
  const alpha = a * opacity
  return alpha ? [r, g, b].map((c) => Math.round(255 + (c - 255) * alpha)) : null
}

/** Marque d'un élément de liste, comme à l'écran : « • », « 1. » ou rien. */
function listMark(li) {
  const type = getComputedStyle(li).listStyleType
  if (type === 'none') return ''
  if (type !== 'decimal') return '•'
  return `${[...li.parentElement.children].filter((el) => el.tagName === 'LI').indexOf(li) + 1}.`
}

/**
 * Lignes de texte affichées, avec leur position (px, depuis le coin haut gauche de `root`) et leur style.
 * Chaque nœud de texte est découpé en mots, regroupés par ligne ; un texte justifié reste mot par mot.
 */
function collectTextLines(root) {
  root.normalize()
  const origin = root.getBoundingClientRect()
  const range = document.createRange()
  const measure = document.createElement('canvas').getContext('2d')
  const lines = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const markedItems = new Set()

  while (walker.nextNode()) {
    const node = walker.currentNode
    const parent = node.parentElement
    if (!node.nodeValue.trim() || !parent) continue
    const style = getComputedStyle(parent)
    const color = onPaper(style.color)
    if (style.visibility === 'hidden' || style.display === 'none' || !color) continue

    const size = parseFloat(style.fontSize)
    measure.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = measure.measureText('x')
    const look = {
      size, color,
      family: style.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
      weight: Number(style.fontWeight) || 400,
      italic: style.fontStyle !== 'normal',
      underline: Boolean(parent.closest('u, a')),
      strike: Boolean(parent.closest('s, strike, del'))
    }
    const place = (rect) => ({
      left: rect.left - origin.left, right: rect.right - origin.left, top: rect.top - origin.top,
      baseline: rect.top - origin.top + rect.height * ascent / (ascent + descent)
    })

    // Un mot trop long pour la ligne (lien, adresse) est coupé à l'écran : il l'est au même endroit ici.
    const shown = (text) => (style.textTransform === 'uppercase' ? text.toLocaleUpperCase('fr-FR') : text)
    const pieces = []
    const rectsOf = (start, end) => {
      range.setStart(node, start)
      range.setEnd(node, end)
      return [...range.getClientRects()].filter((rect) => rect.width > 0)
    }
    for (const match of node.nodeValue.matchAll(/\S+/g)) {
      const rects = rectsOf(match.index, match.index + match[0].length)
      if (rects.length === 1) pieces.push({ text: shown(match[0]), rect: rects[0], space: true })
      else {
        [...match[0]].reduce((offset, char, index) => {
          const [rect] = rectsOf(match.index + offset, match.index + offset + char.length)
          if (rect) pieces.push({ text: shown(char), rect, space: index === 0 })
          return offset + char.length
        }, 0)
      }
    }

    const justified = style.textAlign === 'justify'
    let line = null
    for (const { text, rect, space } of pieces) {
      const at = place(rect)
      if (line && Math.abs(at.top - line.top) < size * 0.5 && !(justified && space)) {
        line.text += (space ? ' ' : '') + text
        line.right = at.right
      } else {
        line = { ...look, ...at, text }
        lines.push(line)
      }
    }

    const item = parent.closest('li')
    const mark = item && pieces.length && !markedItems.has(item) ? listMark(item) : ''
    if (mark) {
      markedItems.add(item)
      const at = place(pieces[0].rect)
      const width = measure.measureText(mark).width
      const left = item.getBoundingClientRect().left - origin.left - width - size * 0.6
      lines.splice(lines.findIndex((l) => l.top === at.top && l.left === at.left), 0, { ...look, ...at, underline: false, strike: false, text: mark, left, right: left + width })
    }
  }
  return lines
}

const fontFiles = new Map() // un fichier de police n'est téléchargé qu'une fois par visite

function loadFontFile(url) {
  if (!fontFiles.has(url)) {
    // Réseau lent : 20 s au plus par essai, deux essais.
    const download = async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (!response.ok) throw new Error(`Police ${response.status}`)
      return new Uint8Array(await response.arrayBuffer())
    }
    const file = download().catch(download).then((bytes) => {
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      return btoa(binary)
    })
    file.catch(() => fontFiles.delete(url))
    fontFiles.set(url, file)
  }
  return fontFiles.get(url)
}

/** Ajoute au PDF les polices des lignes ; renvoie de quoi choisir celle d'une ligne. */
async function embedFonts(pdf, lines) {
  const embedded = new Set()
  const wanted = new Map(lines.map((line) => ttfFor(line.family, line.weight, line.italic)).filter(Boolean).map((file) => [file.key, file.url]))
  await Promise.all([...wanted].map(async ([key, url]) => {
    try {
      pdf.addFileToVFS(`${key}.ttf`, await loadFontFile(url))
      pdf.addFont(`${key}.ttf`, key, 'normal')
      embedded.add(key)
    } catch {
      /* police inaccessible : une police standard du PDF la remplace, le texte reste lisible */
    }
  }))
  return (line) => {
    const key = ttfFor(line.family, line.weight, line.italic)?.key
    if (embedded.has(key)) {
      pdf.setFont(key, 'normal')
      const { metadata } = pdf.getFont()
      return (char) => metadata.characterToGlyph(char.codePointAt(0)) > 0
    }
    const style = `${line.weight >= 600 ? 'bold' : ''}${line.italic ? (CV_FONTS[line.family]?.serif ? 'italic' : 'oblique') : ''}`
    pdf.setFont(CV_FONTS[line.family]?.serif ? 'times' : 'helvetica', style.replace('oblique', 'italic') || 'normal')
    return (char) => /[\x20-\x7e\xa0-\xffŒœŠšŸŽž–—‘’‚“”„†‡•…‰‹›€™]/.test(char)
  }
}

const SYMBOLS = { '→': '->', '←': '<-', '⇒': '=>', '−': '-', '‐': '-', '‑': '-', '‒': '-', '″': '"', '′': "'" }

/** Un caractère absent de la police (flèche, emoji) est remplacé par un équivalent, sinon retiré. */
function writable(text, has) {
  return [...text.normalize('NFC').replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '')]
    .map((char) => {
      if (char === ' ' || has(char)) return char
      const other = SYMBOLS[char] || char.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      return [...other].every(has) ? other : ''
    })
    .join('')
}

function writeLines(pdf, lines, pickFont) {
  const points = pdf.internal.scaleFactor
  for (const line of lines) {
    const page = Math.floor((line.top + 1) / A4_HEIGHT)
    if (page < 0 || page >= pdf.getNumberOfPages()) continue
    const text = writable(line.text, pickFont(line))
    if (!text.trim()) continue
    pdf.setPage(page + 1)
    pdf.setFontSize(line.size * points)
    pdf.setTextColor(...line.color)
    // L'écart avec la largeur à l'écran (interlettrage, crénage) est réparti entre les lettres.
    const width = line.right - line.left
    const charSpace = (width - pdf.getTextWidth(text)) / [...text].length
    const y = line.baseline - page * A4_HEIGHT
    pdf.text(text, line.left, y, { charSpace })
    pdf.setFillColor(...line.color)
    if (line.underline) pdf.rect(line.left, y + line.size * 0.12, width, line.size * 0.06, 'F')
    if (line.strike) pdf.rect(line.left, y - line.size * 0.28, width, line.size * 0.06, 'F')
  }
}

/** Photo ou signature, recadrée comme à l'écran (object-fit, coins arrondis), sur fond blanc. */
async function drawableImage(img, width, height, style) {
  const bitmap = await createImageBitmap(await (await fetch(img.src)).blob())
  const density = 3
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const radius = style.borderTopLeftRadius.endsWith('%') ? canvas.width * parseFloat(style.borderTopLeftRadius) / 100 : parseFloat(style.borderTopLeftRadius) * density
  ctx.beginPath()
  ctx.roundRect(0, 0, canvas.width, canvas.height, Math.min(radius, canvas.width / 2, canvas.height / 2))
  ctx.clip()
  const ratios = [canvas.width / bitmap.width, canvas.height / bitmap.height]
  const scale = style.objectFit === 'contain' ? Math.min(...ratios) : Math.max(...ratios)
  const [x, y] = style.objectPosition.split(' ').map((part) => parseFloat(part) / 100)
  ctx.drawImage(bitmap, (canvas.width - bitmap.width * scale) * x, (canvas.height - bitmap.height * scale) * y, bitmap.width * scale, bitmap.height * scale)
  return canvas.toDataURL('image/jpeg', 0.92)
}

/** Fonds, traits et images de l'aperçu. */
async function drawShapes(pdf, root) {
  const origin = root.getBoundingClientRect()
  const pages = pdf.getNumberOfPages()
  // Un élément à cheval sur plusieurs pages est dessiné sur chacune (le papier coupe ce qui dépasse).
  const onPages = (top, height, draw) => {
    for (let page = Math.max(0, Math.floor(top / A4_HEIGHT)); page < pages && page * A4_HEIGHT < top + height - 0.5; page += 1) {
      pdf.setPage(page + 1)
      draw(top - page * A4_HEIGHT)
    }
  }
  const fill = (color, x, top, width, height) => {
    if (!color || width <= 0 || height <= 0) return
    onPages(top, height, (y) => { pdf.setFillColor(...color); pdf.rect(x, y, width, height, 'F') })
  }

  for (const element of root.querySelectorAll('*')) {
    const rect = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    if (!rect.width || !rect.height || style.visibility === 'hidden') continue
    const { width, height } = rect
    const x = rect.left - origin.left
    const top = rect.top - origin.top
    const opacity = Number(style.opacity)

    if (element.tagName === 'IMG') {
      try {
        const data = await drawableImage(element, width, height, style)
        onPages(top, height, (y) => pdf.addImage(data, 'JPEG', x, y, width, height))
      } catch {
        /* image inaccessible : le document est créé sans elle */
      }
      continue
    }
    fill(onPaper(style.backgroundColor, opacity), x, top, width, height)
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const size = parseFloat(style[`border${side}Width`])
      const kind = style[`border${side}Style`]
      if (!size || kind === 'none') continue
      const color = onPaper(style[`border${side}Color`], opacity)
      const line = (offset, thickness) => {
        if (side === 'Top') fill(color, x, top + offset, width, thickness)
        if (side === 'Bottom') fill(color, x, top + height - offset - thickness, width, thickness)
        if (side === 'Left') fill(color, x + offset, top, thickness, height)
        if (side === 'Right') fill(color, x + width - offset - thickness, top, thickness, height)
      }
      if (kind === 'double') { line(0, size / 3); line(size * 2 / 3, size / 3) } else line(0, size)
    }
  }
}

/**
 * Lettre de plus d'une page : un bloc coupé par une fin de page est repoussé en haut de la page
 * suivante, pour que chaque page garde ses marges (haut et bas) sans ligne coupée.
 * Renvoie le nombre de pages.
 */
function addLetterPageMargins(root, marginTop, marginBottom) {
  const isLeaf = (el) => {
    const style = getComputedStyle(el)
    const stacked = style.display === 'block' || (style.display === 'flex' && style.flexDirection === 'column')
    return !stacked || ![...el.children].some((c) => getComputedStyle(c).display !== 'inline')
  }
  const visit = (parent) => {
    for (const child of [...parent.children]) {
      if (getComputedStyle(child).position === 'absolute') continue
      const rect = child.getBoundingClientRect()
      const top = rect.top - root.getBoundingClientRect().top
      const page = Math.floor(top / A4_HEIGHT)
      if (top + rect.height <= (page + 1) * A4_HEIGHT - marginBottom) continue
      if (!isLeaf(child)) { visit(child); continue }
      const spacer = document.createElement('div')
      spacer.style.cssText = `height: ${(page + 1) * A4_HEIGHT + marginTop - top}px; flex: none;`
      parent.insertBefore(spacer, child)
    }
  }
  visit(root)
  return Math.max(1, Math.ceil((root.scrollHeight - 1) / A4_HEIGHT))
}

/**
 * Rend un élément DOM (aperçu A4) en PDF et renvoie le fichier (Blob), sans le télécharger.
 *
 * CV : l'aperçu est déjà paginé (data-page-count, blocs repoussés par cvPaginationController).
 * Le clone garde la même largeur, les mêmes marges et les mêmes décalages : le PDF a exactement
 * les mêmes pages que l'aperçu, sans ligne coupée entre deux pages.
 */
export async function renderPreviewToPdfBlob(sourceElement, { title = '' } = {}) {
  if (!sourceElement) {
    throw new Error('Aucun aperçu à exporter.')
  }

  try {
    await document.fonts.ready
  } catch {
    /* polices déjà disponibles */
  }

  const pageCount = Number(sourceElement.dataset.pageCount) || 0
  const sourceStyles = getComputedStyle(sourceElement)

  const offScreenContainer = document.createElement('div')
  offScreenContainer.style.cssText = `
    position: fixed;
    left: -10000px;
    top: 0;
    width: ${A4_WIDTH}px;
    height: auto;
    overflow: visible;
    z-index: -1;
    background: white;
  `

  const clone = sourceElement.cloneNode(true)
  replaceEditableFieldsWithText(clone)

  // CV paginé : hauteur exacte de N pages. CV et lettre gardent les marges de l'aperçu
  // (2 cm, comme les CV) ; autres aperçus : 40 px.
  const sourcePadding = `padding: ${sourceStyles.paddingTop} ${sourceStyles.paddingRight} ${sourceStyles.paddingBottom} ${sourceStyles.paddingLeft} !important;`
  const geometry = pageCount
    ? `height: ${pageCount * A4_HEIGHT}px !important; min-height: 0 !important; overflow: hidden !important; ${sourcePadding}`
    : `min-height: ${A4_HEIGHT}px !important; overflow: visible !important;
       ${sourceElement.classList.contains('letter-doc') ? sourcePadding : 'padding: 40px !important;'}`

  clone.style.cssText = `
    width: ${A4_WIDTH}px !important;
    min-width: ${A4_WIDTH}px !important;
    max-width: ${A4_WIDTH}px !important;
    ${geometry}
    margin: 0 !important;
    transform: none !important;
    transition: none !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    position: relative !important;
    background: white !important;
    font-family: ${sourceElement.style.fontFamily || "'Poppins', sans-serif"} !important;
  `
  // Hauteur de remplissage posée par la pagination (colonnes colorées jusqu'en bas de page)
  const fillHeight = sourceElement.style.getPropertyValue('--cv-fill-height')
  if (fillHeight) clone.style.setProperty('--cv-fill-height', fillHeight)

  clone.querySelectorAll(
    '.word-page-break-divider, .floating-zoom-controls, .cover-letter-no-print'
  ).forEach((el) => el.remove())

  offScreenContainer.appendChild(clone)
  document.body.appendChild(offScreenContainer)

  // Page zoomée (ex. texte agrandi dans les réglages du téléphone) : la copie annule ce zoom,
  // pour que les positions soient relevées à 100 %.
  const pageZoom = offScreenContainer.currentCSSZoom ?? offScreenContainer.getBoundingClientRect().width / A4_WIDTH
  if (Math.abs(pageZoom - 1) > 0.01) clone.style.setProperty('zoom', String(1 / pageZoom), 'important')

  await new Promise((resolve) => setTimeout(resolve, 200))

  // Lettre : marges sur chaque page, puis hauteur arrondie à un nombre entier de pages
  let pages = pageCount
  if (sourceElement.classList.contains('letter-doc')) {
    pages = addLetterPageMargins(clone, parseFloat(sourceStyles.paddingTop), parseFloat(sourceStyles.paddingBottom))
    clone.style.setProperty('height', `${pages * A4_HEIGHT}px`, 'important')
  }

  try {
    if (!pages) pages = Math.max(1, Math.ceil((clone.scrollHeight - 1) / A4_HEIGHT))
    const pdf = new jsPDF({ unit: 'px', format: [A4_WIDTH, A4_HEIGHT], orientation: 'portrait', hotfixes: ['px_scaling'], compress: true })
    while (pdf.getNumberOfPages() < pages) pdf.addPage()

    const lines = collectTextLines(clone)
    const pickFont = await embedFonts(pdf, lines)
    await drawShapes(pdf, clone)
    writeLines(pdf, lines, pickFont)

    // Dans un CV, le nom est le titre principal (h1) : il est aussi écrit comme auteur du document.
    pdf.setProperties({ title, author: clone.querySelector('h1')?.textContent.trim() || '', creator: 'douzCv' })
    pdf.setLanguage('fr-FR')
    return pdf.output('blob')
  } finally {
    document.body.removeChild(offScreenContainer)
  }
}

/**
 * Exporte un élément DOM (aperçu A4) en PDF et le télécharge.
 */
export async function exportPreviewToPdf(sourceElement, filename) {
  const pdfBlob = await renderPreviewToPdfBlob(sourceElement, { title: String(filename || '').replace(/\.pdf$/i, '') })
  saveAs(pdfBlob, filename)
}
