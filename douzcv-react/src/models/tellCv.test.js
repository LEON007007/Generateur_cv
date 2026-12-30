import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeImportedCv } from './cvImportParser.js'
import { isPieceOver } from '../controllers/voiceRecorder.js'
import { buildTellPrompt, buildTranscribePrompt, followedBy, mergeTold, nextQuestion, readSpeech, readTranscript, TELL_SYSTEM_INSTRUCTION, TRANSCRIBE_SYSTEM_INSTRUCTION } from './tellCv.js'

const heard = (...texts) => texts.map((transcript) => [{ transcript }])
const EMPTY = { firstName: '', lastName: '', title: '', email: '', phone: '', location: '', summary: '' }

test('dictée : les morceaux d’un ordinateur s’ajoutent, ceux d’Android se remplacent', () => {
  assert.equal(readSpeech(heard('je suis à Douala', ' je suis caissier')), 'je suis à Douala je suis caissier')
  assert.equal(readSpeech(heard('je', 'je suis', 'Je suis à Douala')), 'Je suis à Douala')
  assert.equal(readSpeech(heard('', ' ')), '')
})

test('consigne : récit, réponses et date du jour, dans les limites du serveur', () => {
  const prompt = buildTellPrompt('Je suis caissier', [{ question: 'Quelle ville ?', answer: 'Douala' }], new Date(2026, 11, 29))
  assert.match(prompt, /décembre 2026/)
  assert.match(prompt, /Je suis caissier[\s\S]*Quelle ville \?[\s\S]*Douala/)
  assert.ok(buildTellPrompt('a'.repeat(90000)).length < 40000)
  assert.ok(TELL_SYSTEM_INSTRUCTION.length < 4000)
})

test('CV obtenu : ce qui est dit d’abord, le reste vient de l’éditeur', () => {
  const told = normalizeImportedCv({ personalInfo: { firstName: 'Léon', lastName: 'atangana', title: 'Caissier' }, skills: ['Caisse'] })
  const { personalInfo } = mergeTold({ ...EMPTY, firstName: 'Leon', lastName: 'Atangana', email: 'leon@exemple.test', title: 'Comptable', summary: 'Ancien', avatar: 'photo' }, told, { phone: '699000000' })
  assert.deepEqual([personalInfo.firstName, personalInfo.lastName, personalInfo.title, personalInfo.email, personalInfo.phone, personalInfo.summary, personalInfo.avatar],
    ['Leon', 'Atangana', 'Caissier', 'leon@exemple.test', '699000000', '', 'photo'])
  assert.equal(mergeTold({ ...EMPTY, firstName: 'Leon' }, normalizeImportedCv({ personalInfo: { firstName: 'Awa' } })).personalInfo.firstName, 'Awa')
})

test('questions : seulement ce qui manque, jusqu’à la fin', () => {
  const raw = {
    personalInfo: { firstName: 'Leon', lastName: 'Atangana', title: 'Caissier', location: 'Douala', summary: 'Tient la caisse.' },
    experiences: [{ title: 'Caissier', company: 'Supermarché Exemple', bullets: ['Tenu la caisse et compté le soir'] }],
    education: [{ degree: 'BTS comptabilité' }], skills: ['Caisse', 'Excel', 'Accueil'], languages: [{ name: 'Français' }]
  }
  const cv = mergeTold(EMPTY, normalizeImportedCv(raw))
  assert.deepEqual([nextQuestion(cv).id, nextQuestion(cv).parts], ['experience', ['depuis quelle année']])
  assert.deepEqual([nextQuestion(cv, ['experience']).id, nextQuestion(cv, ['experience']).parts], ['education', ['le nom de l’école']])
  assert.equal(nextQuestion(cv, ['experience', 'education']).field, 'phone')
  raw.experiences[0].startDate = '2024'
  raw.education[0].school = 'IUC'
  assert.equal(nextQuestion(mergeTold(EMPTY, normalizeImportedCv(raw), { phone: '699000000', email: 'leon@exemple.test' })), null)
})

test('voix écoutée par l’IA : consigne acceptée par le serveur, silence reconnu', () => {
  assert.ok(TRANSCRIBE_SYSTEM_INSTRUCTION.length < 4000)
  assert.equal(readTranscript(' [rien]. '), '')
  assert.equal(readTranscript('Rien'), '')
  assert.equal(readTranscript('Rien ne me fait peur.\n\nJe suis maçon.'), 'Rien ne me fait peur. Je suis maçon.')
  assert.doesNotMatch(buildTranscribePrompt({ name: ' ' }), /\n/)
  const next = buildTranscribePrompt({ before: `début ${'x'.repeat(400)} fin` })
  assert.match(next, /x fin »/)
  assert.doesNotMatch(next, /début/)
  assert.match(buildTranscribePrompt({ name: 'Leon Atangana', question: 'Dans quelle ville ?' }), /« Dans quelle ville \? »[\s\S]*« Leon Atangana »/)
})

test('la voix est coupée aux silences, jamais trop tôt ni trop tard', () => {
  assert.equal(isPieceOver(3000, 2000), false)
  assert.equal(isPieceOver(8000, 160), false)
  assert.equal(isPieceOver(8000, 480), true)
  assert.equal(isPieceOver(15000, 160), true)
  assert.equal(isPieceOver(20000, 0), true)
})

test('ce qui vient d’être dit s’ajoute au texte sans toucher aux corrections', () => {
  assert.equal(followedBy('', 'Bonjour.'), 'Bonjour.')
  assert.equal(followedBy('Je suis caissier.', 'J’habite à Douala.'), 'Je suis caissier. J’habite à Douala.')
  assert.equal(followedBy(' Caissier\n', 'à Douala'), ' Caissier\nà Douala')
  assert.equal(followedBy('Caissier ', ''), 'Caissier ')
})
