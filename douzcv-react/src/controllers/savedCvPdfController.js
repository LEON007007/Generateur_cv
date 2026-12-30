import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import CVPreview from '../views/components/CVPreview'
import CoverLetterPreview from '../views/components/CoverLetterPreview'
import { ensureLetterStructure } from './coverLetterController'
import { documentName } from '../models/documentName'
import { hasLetterText } from '../models/savedLetters'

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
    const { renderPreviewToPdfBlob } = await import('./pdfExportController')
    return await renderPreviewToPdfBlob(node)
  } finally {
    root.unmount()
    host.remove()
  }
}

/** PDF d'une lettre, sans l'ouvrir dans la page Lettre. template : style utilisé si la lettre n'en a pas. */
export async function renderLetterPdf(coverLetter, personalInfo, { guestUser, template } = {}) {
  const letter = ensureLetterStructure(coverLetter, personalInfo)
  const blob = await renderOffscreen(
    React.createElement(CoverLetterPreview, {
      letter,
      suggestions: letter,
      personalInfo,
      letterTemplateId: coverLetter.letterTemplateId || template || "L'Exécutif"
    }),
    '.cover-letter-preview-container'
  )
  return { kind: 'letter', filename: `${documentName('Lettre', { guestUser, personalInfo })}.pdf`, blob }
}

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

  if (includeLetter && hasLetterText(savedCv.coverLetter)) {
    files.push(await renderLetterPdf(savedCv.coverLetter, personalInfo, { guestUser, template: savedCv.cv.selectedTemplate }))
  }

  return files
}
