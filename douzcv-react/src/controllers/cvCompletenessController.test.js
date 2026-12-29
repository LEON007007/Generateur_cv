import test from 'node:test'
import assert from 'node:assert/strict'
import { toApplicationCv } from './cloudSyncController.js'
import { getCvCompleteness, requireCompleteCv } from './cvCompletenessController.js'

const full = {
  personalInfo: { firstName: 'Leon', lastName: 'Atangana', title: 'Comptable', email: 'leon@example.com', phone: '+237 6 00 00 00 00', summary: '<p>Comptable depuis six ans.</p>' },
  experiences: [{ title: 'Comptable', company: 'Mboa', startDate: '2020', description: '<ul><li>Clôture mensuelle des comptes</li></ul>' }],
  education: [{ degree: 'BTS', school: 'Université de Douala' }],
  skills: ['Excel', 'Sage', 'Fiscalité']
}
const missing = (changes) => getCvCompleteness({ ...full, ...changes }).checks.filter((check) => !check.ok).map((check) => check.id)
const info = (changes) => ({ personalInfo: { ...full.personalInfo, ...changes } })

test('un CV rempli débloque les candidatures', () => {
  assert.equal(getCvCompleteness(full).percent, 100)
  assert.doesNotThrow(() => requireCompleteCv(full))
  assert.equal(toApplicationCv({ id: 'c1', title: 'Mon CV', content: full }).cvId, 'c1')
})

test('des lignes ajoutées mais vides, ou à moitié remplies, ne comptent pas', () => {
  assert.deepEqual(missing({ experiences: [{ title: '', company: '', startDate: '', description: '' }] }), ['experience'])
  assert.deepEqual(missing({ experiences: [{ title: 'Chef projet', company: 'Mboa', startDate: '2005', description: 'jai developper un' }] }), ['experience'])
  assert.deepEqual(missing({ education: [{ degree: 'BTS', school: ' ' }] }), ['education'])
  assert.deepEqual(missing({ skills: ['Excel', ' ', ''] }), ['skills'])
  assert.deepEqual(missing(info({ email: 'leon@', phone: '699' })), ['email', 'phone'])
  // Écrit sans passer par l'application : même réponse que la base (cv_complet).
  assert.deepEqual(missing({ ...info({ summary: null }), experiences: [null], education: [null] }), ['summary', 'experience', 'education'])
})

test('un CV inachevé verrouille l’espace, même s’il était déjà choisi', () => {
  const unfinished = { ...full, education: [], skills: [] }
  assert.equal(getCvCompleteness(unfinished).percent, 75)
  assert.equal(toApplicationCv({ id: 'c1', title: 'Mon CV', content: unfinished }), null)
  assert.throws(() => requireCompleteCv(unfinished), /75 %.*formation.*compétences/)
  for (const content of [undefined, null, {}, { personalInfo: null, experiences: null }]) assert.equal(toApplicationCv({ id: 'c1', content }), null)
})
