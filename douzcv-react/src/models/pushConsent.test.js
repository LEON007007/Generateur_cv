// Lancement : npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { addConsent, hasConsent, removeConsent } from './pushConsent.js'

const saved = new Map()
globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }

test('accord : gardé pour chaque personne d’un appareil partagé, ancien format compris', () => {
  assert.equal(hasConsent('user_a'), false)
  saved.set('push-ok', 'user_a') // enregistré par une version précédente
  addConsent('user_b')
  addConsent('user_b')
  assert.deepEqual(['user_a', 'user_b', 'user_'].map(hasConsent), [true, true, false])
  removeConsent('user_a')
  assert.deepEqual(['user_a', 'user_b'].map(hasConsent), [false, true])
})
