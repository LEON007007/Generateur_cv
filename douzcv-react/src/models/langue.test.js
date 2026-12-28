import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// public/langue.js tourne tel quel dans un faux navigateur : seule la traduction d'un texte est testée ici.
const file = (path) => readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8')
const stored = { langue: 'en', 'langue-en': file('langue/en.json') }
const root = { closest: () => null, querySelectorAll: () => [], setAttribute() {}, hasAttribute: () => false, nodeType: 1 }
const window = { dispatchEvent() {}, addEventListener() {} }
vm.runInNewContext(file('langue.js'), {
  window, Event, setTimeout, NodeFilter: { SHOW_TEXT: 4 },
  localStorage: { getItem: (key) => stored[key] ?? null, setItem() {} },
  document: { documentElement: root, addEventListener() {}, querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => false }) },
  MutationObserver: class { observe() {} },
  fetch: () => new Promise(() => {})
})
const { t } = window.langue

test('texte connu, avec ses espaces et l’une ou l’autre apostrophe', () => {
  assert.equal(t('Se connecter'), 'Log in')
  assert.equal(t(' Paramètres '), ' Settings ')
  assert.equal(t("Aujourd'hui"), 'Today')
})

test('texte à trous, date, rapport sur plusieurs lignes', () => {
  assert.equal(t('ÉTAPE 3 SUR 4'), 'STEP 3 OF 4')
  assert.equal(t('20 sites lus et 283 annonces ouvertes pour vous (Douala et télétravail). 34 vous ressemblent : voici les 10 premières.'), '20 sites read and 283 open listings for you (Douala and remote work). 34 match you: here are the first 10.')
  assert.equal(t('mardi 30 décembre à 9 h'), 'Tuesday 30 December, 09:00')
  assert.equal(t('Candidatures parties depuis hier :\n- Comptable, Wouri Finance'), 'Applications sent since yesterday:\n- Comptable, Wouri Finance')
})

test('texte inconnu : laissé en français', () => {
  assert.equal(t('Nous recherchons un comptable pour notre agence de Douala.'), 'Nous recherchons un comptable pour notre agence de Douala.')
})
