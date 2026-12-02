/**
 * Import d'un CV existant (PDF, Word .docx, texte ou JSON douzCv) dans l'éditeur.
 *  1. Extraction du texte en gardant les lignes et les puces (PDF reconstruit ligne par ligne).
 *  2. Structuration par l'IA (Gemini) : chaque information va dans le bon champ, sans rien inventer.
 *  3. Si l'IA est indisponible : lecture « simple » par règles (models/cvImportParser).
 */
import { generateWithGemini } from './geminiController'
import { buildImportPrompt, hasContent, IMPORT_SYSTEM_INSTRUCTION, normalizeImportedCv, parseResumeText } from '../models/cvImportParser'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MIN_TEXT_LENGTH = 40

// PDF : les morceaux de texte sont regroupés en lignes d'après leur position verticale.
async function extractPdfText(file) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages = []
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    const lines = []
    let line = ''
    let lastY = null
    let lastEnd = null
    for (const item of content.items) {
      if (typeof item.str !== 'string') continue
      const [, , , , x, y] = item.transform
      const height = Math.abs(item.transform[3]) || item.height || 10
      // Nouvelle ligne quand la position verticale change nettement.
      if (lastY !== null && Math.abs(y - lastY) > height * 0.5) {
        if (line.trim()) lines.push(line.trim())
        line = ''
        lastEnd = null
      }
      // Espace entre deux morceaux séparés horizontalement.
      if (line && lastEnd !== null && x - lastEnd > height * 0.15 && !line.endsWith(' ') && !item.str.startsWith(' ')) line += ' '
      line += item.str
      lastY = y
      lastEnd = x + (item.width || 0)
      if (item.hasEOL) {
        if (line.trim()) lines.push(line.trim())
        line = ''
        lastEnd = null
      }
    }
    if (line.trim()) lines.push(line.trim())
    pages.push(lines.join('\n'))
  }
  return pages.join('\n')
}

// Word : le HTML de mammoth garde les titres, paragraphes et puces (perdus avec le texte brut).
async function extractDocxText(file) {
  const mammothModule = await import('mammoth/mammoth.browser')
  const mammoth = mammothModule.default || mammothModule
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const lines = []
  doc.body.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, td').forEach((element) => {
    // Une cellule de tableau qui contient des paragraphes est lue par ses paragraphes.
    if (element.tagName === 'TD' && element.querySelector('p, li')) return
    const text = element.textContent.replace(/\s+/g, ' ').trim()
    if (text) lines.push(element.tagName === 'LI' ? `• ${text}` : text)
  })
  return lines.join('\n')
}

export async function extractText(file, extension) {
  if (extension === 'pdf') return extractPdfText(file)
  if (extension === 'docx') return extractDocxText(file)
  return file.text()
}

async function structureWithAi(text) {
  const answer = await generateWithGemini({
    prompt: buildImportPrompt(text),
    systemInstruction: IMPORT_SYSTEM_INSTRUCTION,
    maxOutputTokens: 8192,
    json: true
  })
  return normalizeImportedCv(answer)
}

/**
 * Lit un fichier de CV et renvoie { data, method } :
 * data au format de l'éditeur ; method = 'ia' (analyse Gemini) ou 'simple' (lecture par règles).
 */
export async function importCVFile(file) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (file.size > MAX_FILE_SIZE) throw new Error('Ce fichier dépasse 10 Mo. Choisissez un CV plus léger.')

  if (extension === 'json') {
    const data = JSON.parse(await file.text())
    if (!data.personalInfo || typeof data.personalInfo !== 'object') {
      throw new Error('Ce JSON ne contient pas les données d’un CV douzCv.')
    }
    return {
      method: 'json',
      data: {
        personalInfo: data.personalInfo,
        experiences: Array.isArray(data.experiences) ? data.experiences : [],
        education: Array.isArray(data.education) ? data.education : [],
        skills: Array.isArray(data.skills) ? data.skills : [],
        languages: Array.isArray(data.languages) ? data.languages : []
      }
    }
  }

  if (extension === 'doc') throw new Error('Les anciens fichiers Word (.doc) ne sont pas lus. Ouvrez-le dans Word et enregistrez-le en .docx ou en PDF.')
  if (!['pdf', 'docx', 'txt'].includes(extension)) {
    throw new Error('Format non pris en charge. Choisissez un fichier PDF, DOCX, TXT ou JSON douzCv.')
  }

  let text = ''
  try {
    text = (await extractText(file, extension)).trim()
  } catch {
    throw new Error('Impossible de lire ce fichier. Vérifiez qu’il n’est pas protégé par un mot de passe ou endommagé.')
  }
  if (text.replace(/\s/g, '').length < MIN_TEXT_LENGTH) {
    throw new Error(extension === 'pdf'
      ? 'Ce PDF ne contient pas de texte lisible (c’est sans doute une image ou un scan). Importez plutôt la version Word de votre CV.'
      : 'Ce fichier ne contient presque pas de texte.')
  }

  try {
    const data = await structureWithAi(text)
    if (hasContent(data)) return { data, method: 'ia' }
  } catch {
    // IA indisponible (quota, réseau…) : lecture simple ci-dessous.
  }
  return { data: parseResumeText(text), method: 'simple' }
}
