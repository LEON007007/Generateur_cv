import test from 'node:test'
import assert from 'node:assert/strict'
import { preloadAll } from './preloader.js'

test('avance à chaque tâche et finit à 1, même si une tâche échoue', async () => {
  const steps = []
  await preloadAll([
    () => Promise.resolve(),
    () => Promise.reject(new Error('réseau')),
    () => { throw new Error('immédiate') },
    () => 'synchrone'
  ], (value) => steps.push(value))
  assert.deepEqual(steps, [0.25, 0.5, 0.75, 1])
})

test('aucune tâche : terminé tout de suite', async () => {
  await preloadAll([])
})
