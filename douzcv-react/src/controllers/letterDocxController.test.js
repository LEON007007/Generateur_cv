import { test } from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { generateLetterDocx } from './letterDocxController.js'
import { ensureLetterStructure } from './coverLetterController.js'

const personalInfo = { firstName: 'Awa', lastName: 'Mbarga', title: 'Comptable', email: 'awa@example.com', phone: '+237 600 00 00 00', location: 'Douala, Cameroun' }
const letterFor = (more) => ensureLetterStructure({ jobTitle: 'Comptable', companyName: 'Brasseries & Fils', letterDate: '2026-12-28', body: 'Premier paragraphe.\n\nSecond paragraphe <important>.', ...more }, personalInfo)

async function read(options) {
  const blob = await generateLetterDocx({ personalInfo, letterTemplateId: "L'Exécutif", ...options })
  const zip = await JSZip.loadAsync(await blob.arrayBuffer())
  const xml = await zip.file('word/document.xml').async('string')
  const texts = [...xml.matchAll(/<w:p[ >].*?<\/w:p>/gs)].map(([p]) => [...p.matchAll(/<w:t[^>]*>(.*?)<\/w:t>/gs)].map((m) => m[1]).join(''))
  return { zip, xml, texts }
}

test('Word : toute la lettre est écrite, dans l’ordre, avec des marges de 2,5 cm', async () => {
  const { xml, texts } = await read({ letter: letterFor() })
  assert.deepEqual(texts, [
    'Awa Mbarga', 'Comptable', 'awa@example.com · +237 600 00 00 00 · Douala, Cameroun', 'Brasseries &amp; Fils',
    'Douala, le 28 décembre 2026', 'Objet : Candidature au poste de Comptable', 'Madame, Monsieur,',
    'Premier paragraphe.', 'Second paragraphe &lt;important&gt;.',
    'Je vous prie d\'agréer, Madame, Monsieur, l\'expression de mes salutations distinguées.'.replaceAll('\'', '&apos;'), 'Awa Mbarga'
  ])
  assert.match(xml, /<w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/)
})

test('Word : la signature dessinée remplace le nom ; signature introuvable = erreur claire', async () => {
  const signatureImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const { zip, texts } = await read({ letter: letterFor({ signatureImage }) })
  assert.equal(texts.at(-1), '')
  assert.equal(zip.file(/word\/media\/.+\.png/).length, 1)
  await assert.rejects(read({ letter: letterFor({ signatureImage: 'data:invalide' }) }), /signature/)
})
