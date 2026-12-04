// html2pdf (≈ 1 Mo) est chargé seulement au moment d'un export PDF, pas au démarrage de l'application.
const loadHtml2pdf = () => import('html2pdf.js').then((module) => module.default)
import { saveAs } from 'file-saver'
import { A4_WIDTH, A4_HEIGHT } from './cvPaginationController'

function replaceEditableFieldsWithText(root) {
  root.querySelectorAll('input, textarea, select').forEach((field) => {
    const text = field instanceof HTMLSelectElement
      ? field.options[field.selectedIndex]?.text || field.value
      : field.value
    const replacement = document.createElement(field.matches('textarea') ? 'div' : 'span')

    replacement.className = `${field.className} pdf-static-field`
    replacement.textContent = text || ''
    replacement.style.cssText = field.style.cssText
    replacement.style.display = field.matches('textarea') ? 'block' : 'inline'
    replacement.style.whiteSpace = 'pre-wrap'
    replacement.style.height = 'auto'
    replacement.style.minHeight = field.matches('textarea') ? '0' : replacement.style.minHeight
    replacement.style.resize = 'none'
    replacement.removeAttribute('placeholder')
    field.replaceWith(replacement)
  })
}

/**
 * Rend un élément DOM (aperçu A4) en PDF et renvoie le fichier (Blob), sans le télécharger.
 *
 * CV : l'aperçu est déjà paginé (data-page-count, blocs repoussés par cvPaginationController).
 * Le clone garde la même largeur, les mêmes marges et les mêmes décalages : le PDF est découpé
 * exactement aux mêmes endroits que l'aperçu, sans ligne coupée entre deux pages.
 *
 * Pour une pièce jointe d'e-mail, une échelle de 1,5 et une qualité JPEG de 0,85
 * gardent le fichier léger.
 */
export async function renderPreviewToPdfBlob(sourceElement, { scale = 2, quality = 0.98 } = {}) {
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

  // CV paginé : hauteur exacte de N pages et marges identiques à l'aperçu.
  // Lettre (non paginée) : comportement d'origine, marges de 40 px.
  const geometry = pageCount
    ? `height: ${pageCount * A4_HEIGHT}px !important; min-height: 0 !important; overflow: hidden !important;
       padding: ${sourceStyles.paddingTop} ${sourceStyles.paddingRight} ${sourceStyles.paddingBottom} ${sourceStyles.paddingLeft} !important;`
    : `min-height: ${A4_HEIGHT}px !important; padding: 40px !important; overflow: visible !important;`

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
    font-family: ${sourceElement.style.fontFamily || "'Inter', sans-serif"} !important;
  `
  // Hauteur de remplissage posée par la pagination (colonnes colorées jusqu'en bas de page)
  const fillHeight = sourceElement.style.getPropertyValue('--cv-fill-height')
  if (fillHeight) clone.style.setProperty('--cv-fill-height', fillHeight)

  clone.querySelectorAll(
    '.word-page-break-divider, .floating-zoom-controls, .cover-letter-no-print'
  ).forEach((el) => el.remove())

  offScreenContainer.appendChild(clone)
  document.body.appendChild(offScreenContainer)

  await new Promise((resolve) => setTimeout(resolve, 200))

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
    const html2pdf = await loadHtml2pdf()
    const pdf = await html2pdf().set(opt).from(clone).toPdf().get('pdf')
    // Sécurité : un arrondi ne doit jamais ajouter une page blanche à la fin.
    if (pageCount) {
      while (pdf.internal.getNumberOfPages() > pageCount) pdf.deletePage(pdf.internal.getNumberOfPages())
    }
    return pdf.output('blob')
  } finally {
    document.body.removeChild(offScreenContainer)
  }
}

/**
 * Exporte un élément DOM (aperçu A4) en PDF et le télécharge.
 */
export async function exportPreviewToPdf(sourceElement, filename) {
  const pdfBlob = await renderPreviewToPdfBlob(sourceElement)
  saveAs(pdfBlob, filename)
}
