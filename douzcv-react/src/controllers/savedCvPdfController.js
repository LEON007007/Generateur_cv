import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import CVPreview from '../views/components/CVPreview'
import CoverLetterPreview from '../views/components/CoverLetterPreview'
import { renderPreviewToPdfBlob } from './pdfExportController'
import { ensureLetterStructure } from './coverLetterController'
import { documentName } from '../models/documentName'

// Qualité « e-mail » : fichiers légers (≈ 300 à 600 Ko par document).
const EMAIL_PDF_OPTIONS = { scale: 1.5, quality: 0.85 }

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Monte un composant hors écran, attend sa mise en page (polices, pagination), puis le rend en PDF.
async function renderOffscreen(element, selector) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-12000px;top:0;width:900px;pointer-events:none;'
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    // Routeur en mémoire : certains aperçus (lettre) contiennent des liens de navigation.
    root.render(React.createElement(MemoryRouter, null, element))
    await nextFrame()
    try { await document.fonts.ready } catch { /* polices déjà prêtes */ }
    await nextFrame()
    await wait(250)
    const node = host.querySelector(selector)
    if (!node) throw new Error('Aperçu introuvable pour le PDF.')
    return await renderPreviewToPdfBlob(node, EMAIL_PDF_OPTIONS)
  } finally {
    root.unmount()
    host.remove()
  }
}

const hasLetterContent = (letter = {}) => Boolean((letter.body || '').replace(/<[^>]*>/g, '').trim())

/**
 * PDF d'un CV de Mes CV (et de sa lettre si elle est rédigée), pour les pièces jointes.
 * @returns {Promise<{ filename: string, blob: Blob, kind: 'cv' | 'letter' }[]>}
 */
export async function renderSavedCvPdfs(savedCv, { includeLetter = true, guestUser } = {}) {
  const { personalInfo } = savedCv.cv
  const files = []

  const cvBlob = await renderOffscreen(
    React.createElement(CVPreview, { cv: savedCv.cv, chrome: false, showPlaceholders: false }),
    '.cv-preview-container'
  )
  files.push({ kind: 'cv', filename: `${documentName('CV', { guestUser, personalInfo })}.pdf`, blob: cvBlob })

  if (includeLetter && hasLetterContent(savedCv.coverLetter)) {
    const letter = ensureLetterStructure(savedCv.coverLetter, personalInfo)
    const letterBlob = await renderOffscreen(
      React.createElement(CoverLetterPreview, {
        letter,
        suggestions: letter,
        personalInfo,
        letterTemplateId: savedCv.coverLetter.letterTemplateId || savedCv.cv.selectedTemplate || "L'Exécutif"
      }),
      '.cover-letter-preview-container'
    )
    files.push({ kind: 'letter', filename: `${documentName('Lettre', { guestUser, personalInfo })}.pdf`, blob: letterBlob })
  }

  return files
}

export { hasLetterContent }
