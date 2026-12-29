import test from 'node:test'
import assert from 'node:assert/strict'
import { checkMessage, isEnglish, recruiterEmail, selectSpontaneous, selectToApply, writeApplication } from './candidature.model.js'

const offer = (fields = {}) => ({ id: 'o1', title: 'Responsable communication', company: 'Wouri Finance', city: 'Douala', source: 'MinaJobs', url: 'https://cm.minajobs.net/emplois/x-1', score: 90,
  description: 'Envoyez votre CV à rh@wourifinance.cm', contactEmails: ['rh@wourifinance.cm'], ...fields })
const cv = { personalInfo: { firstName: 'Marc', lastName: 'Essomba', title: 'Chargé de communication', phone: '+237 600000000', email: 'marc@example.com' }, experiences: [{ title: 'Responsable', company: 'Mboa Digital', description: '<p>+120 % d’abonnés</p>' }], skills: ['Réseaux sociaux'] }
const good = `Madame, Monsieur,\n\nVotre offre de Responsable communication chez Wouri Finance a retenu mon attention. ${'Je pilote des réseaux sociaux et une équipe. '.repeat(6)}\n\nChez Mboa Digital, la communauté a progressé de 120 %.\n\nCordialement,`

test('adresse : écrite dans l’annonce, ni gratuite, ni celle du site d’emploi', () => {
  assert.equal(recruiterEmail(offer()), 'rh@wourifinance.cm')
  assert.equal(recruiterEmail(offer({ description: 'Postulez en ligne' })), '')
  assert.equal(recruiterEmail(offer({ description: 'x@gmail.com contact@minajobs.net', contactEmails: ['x@gmail.com', 'contact@minajobs.net'] })), '')
  assert.equal(recruiterEmail(offer({ description: 'a@yahoo.fr puis rh@agl.cm', contactEmails: ['a@yahoo.fr', 'rh@agl.cm'] })), 'rh@agl.cm')
})

test('choix : note de 75, une seule fois par recruteur, jamais deux fois la même offre, arnaques écartées, limite', () => {
  const mail = (id, score, address = `rh@${id}.cm`, more = '') => offer({ id, score, url: `https://site.cm/${id}`, description: `${address} ${more}`, contactEmails: [address] })
  const offers = [mail('a', 80), mail('b', 95), mail('c', 74), mail('d', 90, 'rh@b.cm'), mail('e', 88), mail('f', 87), mail('g', 86, undefined, 'Frais de dossier : 5000 FCFA'), mail('h', 76)]
  const ids = (options) => selectToApply(offers, options).map((item) => item.id)
  assert.deepEqual(ids({ max: 8, applied: new Set(['https://site.cm/e']), contacted: new Set(['RH@f.cm']) }), ['b', 'a', 'h'])
  assert.deepEqual(ids({ max: 2 }), ['b', 'e'])
  // À valider : seulement les adresses gratuites, avec les mêmes refus (note, arnaque, déjà joint).
  offers.push(mail('i', 92, 'boutique@gmail.com'), mail('j', 60, 'autre@gmail.com'), mail('k', 91, 'gain@yahoo.fr', 'Frais de dossier : 5000 FCFA'), mail('l', 90, 'vu@yahoo.fr'))
  assert.deepEqual(ids({ max: 3, review: true, contacted: new Set(['vu@yahoo.fr']) }), ['i'])
  assert.deepEqual(ids({ max: 2 }), ['b', 'e'])
})

test('candidatures spontanées : entreprises d’ici, une seule fois chacune, jamais une adresse gratuite, un nom absent ou une arnaque', () => {
  const ad = (id, score, fields = {}) => offer({ id, score, company: `Société ${id.toUpperCase()}`, url: `https://site.cm/${id}`, description: `rh@${id}.cm`, contactEmails: [`rh@${id}.cm`], ...fields })
  const offers = [ad('a', 10), ad('b', 40, { company: 'CCA Bank décembre 2026' }), ad('c', 30, { description: 'x@gmail.com', contactEmails: ['x@gmail.com'] }), ad('d', 30, { company: 'Confidentiel' }),
    ad('e', 30, { near: false }), ad('f', 30, { city: 'Télétravail' }), ad('g', 30, { description: 'rh@g.cm Frais de dossier : 5000 FCFA' }), ad('h', 20, { description: 'autre@b.cm', contactEmails: ['autre@b.cm'] }), ad('i', 25), ad('j', 5)]
  const chosen = selectSpontaneous(offers, { max: 8, contacted: new Set(['Contact@I.cm']) })
  assert.deepEqual(chosen.map(({ id, title, company, to }) => [id, title, company, to]), [
    ['spontanee_b', 'Candidature spontanée', 'CCA Bank', 'rh@b.cm'], ['spontanee_a', 'Candidature spontanée', 'Société A', 'rh@a.cm'], ['spontanee_j', 'Candidature spontanée', 'Société J', 'rh@j.cm']])
  // L'annonce elle-même ne doit pas paraître déjà candidatée.
  assert.equal(chosen[0].url, 'https://site.cm/b#candidature-spontanee')
  assert.deepEqual(selectSpontaneous(offers, { max: 1, applied: new Set([chosen[0].url]) }).map(({ id }) => id), ['spontanee_i'])
  assert.deepEqual(selectSpontaneous(offers, { max: 0 }), [])
})

test('message spontané : le métier de la personne, et le mot « spontanée » exigé', async () => {
  const [ad] = selectSpontaneous([offer({ title: 'Chef cuisinier' })], { max: 1 })
  const prompts = []
  const replies = [good, good.replace('Votre offre de Responsable communication', 'Ma candidature spontanée')]
  const written = await writeApplication({ cv, offer: ad, generate: async ({ prompt }) => { prompts.push(prompt); return JSON.stringify({ message: replies.shift() }) } })
  assert.deepEqual([written.ai, prompts.length], [true, 2])
  assert.equal(written.subject, 'Candidature spontanée au poste de Chargé de communication – Wouri Finance')
  assert.match(prompts[0], /AUTRE poste/)
  assert.doesNotMatch(prompts[0], /Chef cuisinier/)
  const plain = await writeApplication({ cv, offer: ad, generate: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })
  assert.match(plain.body, /candidature spontanée au poste de Chargé de communication au sein de Wouri Finance/)
})

test('contrôle du message : chiffres inventés, entreprise absente, liens et champs vides refusés', () => {
  assert.equal(checkMessage(good, { cv, offer: offer() }), good)
  for (const bad of [good.replace('120', '300'), good.replace('Wouri Finance', 'votre groupe'), `${good} https://x.com`, `${good} [Nom]`, `${good} moi@x.com`, 'Trop court', undefined]) {
    assert.throws(() => checkMessage(bad, { cv, offer: offer() }), /refusé/)
  }
})

test('message : signature du CV ajoutée ; second essai, puis message simple si l’IA échoue', async () => {
  const replies = [JSON.stringify({ message: 'court' }), JSON.stringify({ message: good })]
  const written = await writeApplication({ cv, offer: offer(), generate: async () => replies.shift() })
  assert.equal(written.ai, true)
  assert.match(written.body, /Cordialement,\n\nMarc Essomba\nChargé de communication\n\+237 600000000/)
  assert.equal(written.subject, 'Candidature au poste de Responsable communication – Wouri Finance')
  // Le titre de l'annonce est une phrase, ou contient déjà l'entreprise (souvent tout en majuscules).
  const subject = async (fields) => (await writeApplication({ cv, offer: offer(fields), generate: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })).subject
  assert.equal(await subject({ title: 'The Best Group (TBG) is hiring Integrators', company: 'The Best Group' }), 'Candidature au poste d’Integrators – The Best Group')
  assert.equal(await subject({ title: 'Caissier', company: 'GROUPE ALAE' }), 'Candidature au poste de Caissier – Groupe ALAE')
  assert.equal(await subject({ title: 'Comptable – Express Exchange Financial (EEF S.A.)', company: 'EXPRESS EXCHANGE FINANCIAL S.A' }), 'Candidature au poste de Comptable – Express Exchange Financial (EEF S.A.)')
  let calls = 0
  const plain = await writeApplication({ cv, offer: offer({ company: 'Confidentiel' }), generate: async () => { calls += 1; throw Object.assign(new Error('quota'), { status: 429 }) } })
  assert.equal(calls, 1)
  assert.equal(plain.ai, false)
  assert.match(plain.body, /votre entreprise/)
  assert.doesNotMatch(plain.body + plain.subject, /Confidentiel/)
})

test('annonce en anglais : objet, message simple et consigne de l’IA en anglais ; sinon tout reste en français', async () => {
  const ad = offer({ title: 'Full Stack Developer', company: 'Relm', description: 'You will work with the product team and own our API.' })
  assert.deepEqual([isEnglish(ad), isEnglish(offer()), isEnglish({ title: 'Accountant' }), isEnglish({ title: 'Comptable', description: 'Vous gérez les comptes de la société avec le team leader.' })], [true, false, false, false])
  let asked = ''
  const plain = await writeApplication({ cv, offer: ad, english: true, generate: async ({ prompt }) => { asked = prompt; throw Object.assign(new Error('quota'), { status: 429 }) } })
  assert.match(asked, /en anglais.*Dear Hiring Manager/)
  assert.equal(plain.subject, 'Application for the position of Full Stack Developer – Relm')
  assert.match(plain.body, /^Dear Hiring Manager,[^]*at Relm\.[^]*Kind regards,\n\nMarc Essomba/)
  assert.doesNotMatch(plain.body, /Madame|candidature/)
  await writeApplication({ cv, offer: ad, generate: async ({ prompt }) => { asked = prompt; throw Object.assign(new Error('quota'), { status: 429 }) } })
  assert.doesNotMatch(asked, /en anglais/)
})
