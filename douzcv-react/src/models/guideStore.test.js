import test from 'node:test'
import assert from 'node:assert/strict'

const saved = new Map()
globalThis.window = { localStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } }
const { hasSeenTour, useGuide } = await import('./guideStore.js')

test('guide terminé : seul ce guide est vu ; guide arrêté : plus aucun ne s’ouvre tout seul', () => {
  const user = { id: 'u1' }
  const { start, close } = useGuide.getState()
  start('bienvenue', { user })
  close({ completed: true })
  assert.equal(hasSeenTour(user, 'bienvenue'), true)
  assert.equal(hasSeenTour(user, 'modeles'), false)
  start('modeles', { user })
  close()
  assert.equal(useGuide.getState().tourId, null)
  assert.equal(hasSeenTour(user, 'editeur'), true)
  assert.equal(hasSeenTour({ id: 'u2' }, 'editeur'), false)
})

test('guide relancé avec « ? » puis arrêté : rien n’est enregistré', () => {
  const { start, close } = useGuide.getState()
  start('editeur')
  close()
  assert.equal(hasSeenTour({ id: 'u3' }, 'editeur'), false)
})
