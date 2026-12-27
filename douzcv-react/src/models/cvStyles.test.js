import test from 'node:test'
import assert from 'node:assert/strict'
import { TEMPLATE_CATALOG, TEMPLATE_PREVIEWS } from './templateCatalog.js'
import { SECTION_TITLES, cvFonts, cvStyle, languagesLine } from './cvStyles.js'
import { CV_FONTS, ttfFor } from './cvFonts.js'

test('chaque modèle a son propre style, les cinq rubriques, un aperçu et des polices exportables', () => {
  const seen = new Set()
  for (const { id } of TEMPLATE_CATALOG) {
    const style = cvStyle(id)
    seen.add(JSON.stringify(style))
    assert.deepEqual([...style.order].sort(), Object.keys(SECTION_TITLES).sort(), id)
    assert.ok(TEMPLATE_PREVIEWS[id], id)
    const { text, head } = cvFonts(style, 'Poppins')
    for (const [font, weight] of [[text, 400], [text, 700], [head, style.job.weight], [head, style.h.weight]]) {
      assert.ok(CV_FONTS[font].ttf[weight], `${id} : ${font} ${weight}`)
    }
  }
  assert.equal(seen.size, TEMPLATE_CATALOG.length)
})

test('tailles et graisses dans les repères d’un CV (points)', () => {
  const pt = (px) => Math.round(px * 7.5) / 10
  for (const { id } of TEMPLATE_CATALOG) {
    const { size, role, job, name, h } = cvStyle(id)
    assert.ok(pt(size) >= 10 && pt(size) <= 12, `${id} : texte ${pt(size)}`)
    assert.ok(h.size > role, `${id} : rubrique ${pt(h.size)}, poste ${pt(role)}`)
    assert.ok(pt(name.size) >= 14 && name.size < job.size && pt(job.size) <= 24, `${id} : nom ${pt(name.size)}, métier ${pt(job.size)}`)
    assert.ok([job, name, h].every(({ weight }) => weight === 400 || weight === 700), id)
  }
})

test('anciens noms, modèles retirés et noms inconnus gardent une mise en page', () => {
  assert.deepEqual(cvStyle('Le Créatif Studio'), cvStyle('Le Créatif'))
  assert.deepEqual(cvStyle('Le Tech Lead'), cvStyle('Le Silicon Valley'))
  assert.deepEqual(cvStyle('Inconnu'), cvStyle("L'Exécutif"))
})

test('police choisie par la personne : prioritaire sur celle du modèle', () => {
  const style = cvStyle("L'Exécutif")
  assert.deepEqual(cvFonts(style, 'Inter'), { text: 'Lora', head: 'Lora' })
  assert.deepEqual(cvFonts(style, 'Lato'), { text: 'Lato', head: 'Lato' })
  assert.deepEqual(cvFonts(style, 'Playfair Display'), { text: 'Lora', head: 'Playfair Display' })
})

test('fichier de police le plus proche ; langue sans niveau', () => {
  assert.equal(ttfFor('Lato', 800).key, 'Lato 700')
  assert.equal(ttfFor('Lora', 600, true).key, 'Lora 700i')
  assert.equal(ttfFor('Arial'), null)
  assert.equal(languagesLine([{ name: 'Duala', level: '' }, { name: 'Anglais', level: 'B2' }]), 'Duala, Anglais (B2)')
})
