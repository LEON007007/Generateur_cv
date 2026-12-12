import test from 'node:test'
import assert from 'node:assert/strict'
import { TEMPLATE_CATALOG, applyTemplateSettings } from './templateCatalog.js'

test('sans réglage : catalogue du code, même ordre', () => {
  assert.deepEqual(applyTemplateSettings(TEMPLATE_CATALOG).map((t) => t.id), TEMPLATE_CATALOG.map((t) => t.id))
})

test('réglages : masqué retiré, sauf le modèle gardé ; nom, badge et ordre appliqués', () => {
  const [a, b, c] = TEMPLATE_CATALOG
  const settings = [
    { template_id: a.id, hidden: true },
    { template_id: c.id, position: 0, title: 'Premier', badge: 'Top' }
  ]
  const list = applyTemplateSettings(TEMPLATE_CATALOG, settings)
  assert.equal(list[0].id, c.id)
  assert.equal(list[0].title, 'Premier')
  assert.equal(list[0].badge, 'Top')
  assert.equal(list[1].id, b.id)
  assert.ok(!list.some((t) => t.id === a.id))
  assert.ok(applyTemplateSettings(TEMPLATE_CATALOG, settings, { keep: a.id }).some((t) => t.id === a.id))
})
