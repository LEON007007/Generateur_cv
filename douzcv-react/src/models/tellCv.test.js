import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeImportedCv } from './cvImportParser.js'
import { isPieceOver } from '../controllers/voiceRecorder.js'
import { buildTellPrompt, buildTranscribePrompt, correctSpoken, followedBy, mergeTold, newSentence, nextQuestion, readSpeech, readTranscript, SPOKEN_WORDS, TELL_SYSTEM_INSTRUCTION, TRANSCRIBE_SYSTEM_INSTRUCTION, writeLive } from './tellCv.js'

test('relecture : elle remplace la voix écrite en direct, sans toucher au texte d’avant ni perdre de phrases', () => {
  assert.equal(correctSpoken('Je suis Awa. J’habite à Nouvelle, je suis soudeuse', 'Je suis Awa.', 'euh j’habite à New-Bell, je suis soudeuse'), 'Je suis Awa. j’habite à New-Bell, je suis soudeuse')
  assert.equal(correctSpoken('je vends', '', 'je vends des puces chez Orange'), 'Je vends des puces chez Orange')
  const long = 'J’ai vendu des puces chez Orange pendant deux ans à Bonabéri'
  assert.equal(correctSpoken(long, '', 'J’ai vendu'), long)
  assert.equal(correctSpoken(long, '', ''), long)
})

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

test('écoute en direct : la phrase se réécrit à chaque mot, sans « euh »', () => {
  const sentence = newSentence()
  let text = 'J’habite à Douala.'
  for (const said of ['Euh', 'Euh, j’ai', 'Euh, j’ai vendu des', 'j’ai vendu des chaussures. ensuite']) text = writeLive(text, sentence, said)
  assert.equal(text, 'J’habite à Douala. j’ai vendu des chaussures. Ensuite')
  assert.equal(writeLive('', newSentence(), 'heu… je suis caissier, hum, à Akwa'), 'Je suis caissier, à Akwa')
  assert.equal(writeLive('Je suis', newSentence(), 'heureux'), 'Je suis heureux')
})

test('écoute en direct : ce que la personne corrige pendant qu’elle parle ne bouge plus', () => {
  // Correction plus haut dans le texte : la phrase en cours continue.
  let sentence = newSentence()
  let text = writeLive('Je suis à Noubel.', sentence, 'J’ai vendu')
  text = writeLive(text.replace('Noubel', 'New-Bell'), sentence, 'J’ai vendu des chaussures')
  assert.equal(text, 'Je suis à New-Bell. J’ai vendu des chaussures')
  // Correction dans la phrase en cours : seule la suite s'ajoute, même si l'IA retouche le début.
  sentence = newSentence()
  text = writeLive('', sentence, 'J’ai travaillé trois ans chez Anéo')
  text = writeLive(text.replace('Anéo', 'Eneo'), sentence, 'J’ai travaillé 3 ans chez Anéo comme')
  text = writeLive(text, sentence, 'Moi j’ai travaillé 3 ans chez Anéo comme caissier.')
  assert.equal(text, 'J’ai travaillé trois ans chez Eneo comme caissier.')
  // Le direct s'arrête : la phrase entière revient, écrite autrement, sans rien perdre ni répéter.
  text = writeLive(text, sentence, 'Bon, moi c’est Leon, j’ai travaillé 3 ans chez Anéo comme caissier. Avant, j’étais à Akwa')
  assert.equal(text, 'J’ai travaillé trois ans chez Eneo comme caissier. Avant, j’étais à Akwa')
  assert.equal(sentence.before, '')
  // Tout effacé : seul ce qui est dit ensuite revient.
  assert.equal(writeLive('', sentence, 'Bon, moi c’est Leon, j’ai travaillé 3 ans chez Anéo comme caissier. Avant, j’étais à Akwa. Et puis'), 'Et puis')
})

test('mots d’ici : reconnus par l’IA, dans les limites du service', () => {
  assert.ok(SPOKEN_WORDS.length <= 150)
  for (const word of ['Probatoire', 'Ewondo', 'Douala', 'Chinois', 'New-Bell']) assert.ok(SPOKEN_WORDS.includes(word), word)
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
