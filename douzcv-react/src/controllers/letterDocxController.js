import { AlignmentType, BorderStyle, Document, ImageRun, Packer, PageBorderOffsetFrom, Paragraph, TextRun } from 'docx'
import { PAGE, WORD_FONTS, eighths, filled, hex, px } from './docxUnits.js'
import { formatLetterDateDisplay } from './coverLetterController.js'
import { getCoverLetterTemplate } from '../models/coverLetterTemplates.js'

/**
 * Lettre de motivation en document Word modifiable, avec la mise en page de l'aperçu (CoverLetterPreview) :
 * marges de 2,5 cm ; destinataire, date et signature dans la colonne de droite ; alinéas de 1,25 cm.
 */
const MARGIN = 1417 // 2,5 cm
const RIGHT_COLUMN = { left: (PAGE.width - 2 * MARGIN) / 2 }
const FIRST_LINE = { firstLine: 709 } // 1,25 cm
const GREY = '64748B'
const pt = (value) => Math.round(value * 2) // points → demi-points

const lines = (text) => String(text || '').split(/\n+/).map((line) => line.trim()).filter(Boolean)

async function signatureRun(url) {
  const response = await fetch(url).catch(() => null)
  if (!response?.ok) throw new Error('Votre signature n’a pas pu être chargée. Vérifiez votre connexion, puis réessayez.')
  // Dessinée dans SignaturePad : toujours un PNG de 560 × 180.
  return new ImageRun({ type: 'png', data: await response.arrayBuffer(), transformation: { width: 220, height: 71 } })
}

/** `letter` : lettre complète (ensureLetterStructure). Renvoie le fichier .docx. */
export async function generateLetterDocx({ letter, personalInfo = {}, letterTemplateId }) {
  const { accentColor, fontFamily, layout } = getCoverLetterTemplate(letterTemplateId)
  const family = fontFamily.split(',')[0]
  const font = family === 'Inter' ? 'Arial' : WORD_FONTS[family] || 'Arial'
  const size = layout === 'minimal' ? 10.5 : 12
  const fullName = [personalInfo.firstName, personalInfo.lastName].filter(filled).join(' ')
  const contact = [personalInfo.email, personalInfo.phone, personalInfo.location].filter(filled).join(' · ')

  const run = (text, options = {}) => new TextRun({ text, ...options })
  const para = (children, { before = 0, after = 0, line = 1.5, ...options } = {}) => new Paragraph({
    children: [].concat(children),
    spacing: { before: px(before), after: px(after), line: Math.round(200 * line) },
    ...options
  })

  const senderAlign = { alignment: layout === 'prestige' ? AlignmentType.CENTER : AlignmentType.LEFT, line: 1.25 }
  const small = { size: pt(10), color: GREY }
  const recipient = [
    ...lines(letter.recipientName).map((text) => run(text)),
    ...lines(letter.companyName).map((text) => run(text, { bold: true })),
    ...lines(letter.recipientAddress).map((text) => run(text, small))
  ]
  const text = { alignment: AlignmentType.JUSTIFIED, indent: FIRST_LINE, line: 1.24 } // même interligne que le PDF : même nombre de pages
  const body = lines(letter.body)

  const children = [
    ...(fullName ? [para(run(fullName, { bold: true, size: pt(layout === 'prestige' ? 14 : 13), color: hex(accentColor) }), senderAlign)] : []),
    ...[personalInfo.title, contact].filter(filled).map((value) => para(run(value, small), { ...senderAlign, before: 4 })),
    ...recipient.map((item, index) => para(item, { indent: RIGHT_COLUMN, before: index ? 0 : 32 })),
    para(run([letter.place, formatLetterDateDisplay(letter.letterDate)].filter(filled).join(', le '), { size: pt(10.5), color: '475569' }), { indent: RIGHT_COLUMN, before: recipient.length ? 18 : 32, after: 20 }),
    ...(filled(letter.subject) ? [para([run('Objet : ', { bold: true }), run(letter.subject, { bold: true })], { after: 24 })] : []),
    para(run(letter.salutation), { after: 12 }),
    ...body.map((line) => para(run(line), { ...text, after: 9 })),
    // La formule de politesse et la signature restent sur la même page.
    para(run(letter.closing), { ...text, before: 14, after: 22, keepNext: true, keepLines: true }),
    para(filled(letter.signatureImage) ? await signatureRun(letter.signatureImage) : run(letter.signatureName, { bold: true }), { indent: RIGHT_COLUMN, line: 1.2 })
  ]

  return Packer.toBlob(new Document({
    creator: 'douzCv',
    title: fullName ? `Lettre de motivation - ${fullName}` : 'Lettre de motivation',
    styles: { default: { document: { run: { font, size: pt(size), color: '0B1320', language: { value: 'fr-FR' } } } } },
    sections: [{
      properties: {
        page: {
          size: { width: PAGE.width, height: PAGE.height },
          margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
          ...(layout === 'sidebar' && {
            borders: {
              pageBorders: { offsetFrom: PageBorderOffsetFrom.PAGE },
              pageBorderLeft: { style: BorderStyle.SINGLE, size: eighths(6), color: hex(accentColor), space: 0 }
            }
          })
        }
      },
      children
    }]
  }))
}
