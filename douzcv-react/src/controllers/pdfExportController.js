import html2pdf from 'html2pdf.js'
import { saveAs } from 'file-saver'
import { A4_WIDTH, A4_HEIGHT } from './cvPaginationController'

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

// ─── Calque de texte invisible (lecture par les logiciels de recrutement, ATS) ─────────────
// Le PDF est une image de l'aperçu : sans texte, un ATS ne peut rien lire. On pose donc par-dessus
// chaque ligne de texte, invisible, à la même place et à la même largeur que sur l'image : le CV
// reste identique à l'écran, mais il devient lisible, sélectionnable et consultable (Ctrl+F).

// Caractères en plus du Latin-1 que les polices standard du PDF (WinAnsi) savent écrire.
const WIN_ANSI_EXTRA = 'ŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™'
const SYMBOLS = { '→': '->', '←': '<-', '⇒': '=>', '−': '-', '‐': '-', '‑': '-', '‒': '-', '″': '"', '′': "'" }

/** Une ligne contenant un seul caractère hors WinAnsi serait illisible : on le remplace. */
function toWinAnsi(text) {
  return text
    .normalize('NFC')
    .replace(/[\s   ]+/g, ' ')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, (ch) => {
      if (WIN_ANSI_EXTRA.includes(ch)) return ch
      if (ch in SYMBOLS) return SYMBOLS[ch]
      const base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '')
      return /^[\x20-\x7e\xa0-\xff]+$/.test(base) ? base : ''
    })
}

/**
 * Lignes de texte de l'aperçu avec leur position (px, depuis le coin haut gauche de `root`).
 * Chaque nœud de texte est découpé en mots, puis les mots sont regroupés par ligne affichée.
 */
function collectTextLines(root) {
  const origin = root.getBoundingClientRect()
  const range = document.createRange()
  const lines = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)

  while (walker.nextNode()) {
    const node = walker.currentNode
    const value = node.nodeValue
    if (!value || !value.trim() || !node.parentElement) continue
    const style = getComputedStyle(node.parentElement)
    if (style.visibility === 'hidden' || style.display === 'none') continue
    const fontSize = parseFloat(style.fontSize) || 12
    const upper = style.textTransform === 'uppercase'

    // Un mot très long (adresse e-mail, lien) peut être coupé sur deux lignes à l'écran : il est
    // gardé entier, sur sa première ligne, pour qu'un ATS le lise d'un seul tenant.
    const pieces = []
    const words = /\S+/g
    let match
    while ((match = words.exec(value))) {
      range.setStart(node, match.index)
      range.setEnd(node, match.index + match[0].length)
      const rect = [...range.getClientRects()].find((r) => r.width > 0)
      if (rect) pieces.push({ text: match[0], rect })
    }

    let line = null
    for (const piece of pieces) {
      const { rect } = piece
      const sameLine = line && Math.abs(rect.top - line.top) < fontSize * 0.5
      if (sameLine) {
        line.text += ' ' + piece.text
        line.right = Math.max(line.right, rect.right)
        line.bottom = Math.max(line.bottom, rect.bottom)
      } else {
        if (line) lines.push(line)
        line = { text: piece.text, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, fontSize, upper }
      }
    }
    if (line) lines.push(line)
  }

  return lines.map((l) => ({
    text: l.upper ? l.text.toLocaleUpperCase('fr-FR') : l.text,
    x: l.left - origin.left,
    top: l.top - origin.top,
    // Ligne de base : environ un quart de la hauteur du texte au-dessus du bas
    baseline: l.bottom - origin.top - (l.bottom - l.top) * 0.25,
    width: l.right - l.left,
    fontSize: l.fontSize
  }))
}

/** Écrit les lignes, invisibles, sur les pages du PDF (même découpage que l'image : 1 page = A4_HEIGHT px). */
function addInvisibleTextLayer(pdf, lines) {
  const pages = pdf.internal.getNumberOfPages()
  const pointsPerUnit = pdf.internal.scaleFactor
  pdf.setFont('helvetica', 'normal')
  for (const line of lines) {
    const text = toWinAnsi(line.text).trim()
    if (!text) continue
    const page = Math.floor((line.top + 1) / A4_HEIGHT) + 1
    if (page < 1 || page > pages) continue
    pdf.setPage(page)
    pdf.setFontSize(line.fontSize * pointsPerUnit)
    const natural = pdf.getTextWidth(text)
    const horizontalScale = natural > 0 ? Math.min(3, Math.max(0.3, line.width / natural)) : 1
    pdf.text(text, line.x, line.baseline - (page - 1) * A4_HEIGHT, { renderingMode: 'invisible', horizontalScale })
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
 * Le PDF contient l'image de l'aperçu et, par-dessus, son texte invisible (lisible par les ATS).
 *
 * CV : l'aperçu est déjà paginé (data-page-count, blocs repoussés par cvPaginationController).
 * Le clone garde la même largeur, les mêmes marges et les mêmes décalages : le PDF est découpé
 * exactement aux mêmes endroits que l'aperçu, sans ligne coupée entre deux pages.
 *
 * Pour une pièce jointe d'e-mail, une échelle de 1,5 et une qualité JPEG de 0,85
 * gardent le fichier léger.
 */
export async function renderPreviewToPdfBlob(sourceElement, { scale = 2, quality = 0.98, title = '' } = {}) {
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

  // Page zoomée (ex. texte agrandi dans les réglages du téléphone) : html2canvas agrandit alors le rendu,
  // le coupe à droite et décale les mots. La copie annule ce zoom pour être photographiée à 100 %
  // (sur la copie elle-même : html2pdf la recopie dans son propre conteneur).
  const pageZoom = offScreenContainer.currentCSSZoom ?? offScreenContainer.getBoundingClientRect().width / A4_WIDTH
  if (Math.abs(pageZoom - 1) > 0.01) clone.style.setProperty('zoom', String(1 / pageZoom), 'important')

  await new Promise((resolve) => setTimeout(resolve, 200))

  // Lettre : marges sur chaque page, puis hauteur arrondie à un nombre entier de pages
  let pages = pageCount
  if (sourceElement.classList.contains('letter-doc')) {
    pages = addLetterPageMargins(clone, parseFloat(sourceStyles.paddingTop), parseFloat(sourceStyles.paddingBottom))
    clone.style.setProperty('height', `${pages * A4_HEIGHT}px`, 'important')
  }

  // Positions du texte relevées sur le clone, tel qu'il sera photographié
  const textLines = collectTextLines(clone)

  const opt = {
    margin: 0,
    image: { type: 'jpeg', quality },
    html2canvas: {
      scale,
      useCORS: true,
      logging: false,
      width: A4_WIDTH,
      windowWidth: A4_WIDTH,
      backgroundColor: '#FFFFFF'
    },
    // Les sauts de page sont déjà calculés : html2pdf découpe simplement toutes les 1123 px.
    pagebreak: { mode: [] },
    jsPDF: { unit: 'px', format: [A4_WIDTH, A4_HEIGHT], orientation: 'portrait', hotfixes: ['px_scaling'] }
  }

  try {
    const pdf = await html2pdf().set(opt).from(clone).toPdf().get('pdf')
    // Sécurité : un arrondi ne doit jamais ajouter une page blanche à la fin.
    if (pages) {
      while (pdf.internal.getNumberOfPages() > pages) pdf.deletePage(pdf.internal.getNumberOfPages())
    }
    addInvisibleTextLayer(pdf, textLines)
    if (title) pdf.setProperties({ title, creator: 'douzCv' })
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
