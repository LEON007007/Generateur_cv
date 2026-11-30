// Tests de l'extraction des moyens de candidature : npm run test:jobs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractApplication } from './extract.js'
import { parseFrenchDate } from './dates.js'

const publishedAt = '2026-11-25T10:00:00Z'
const extract = (descriptionText, descriptionHtml = '', sourceUrl = 'https://www.jobinfocamer.com/job/1/offre') =>
  extractApplication({ descriptionText, descriptionHtml, publishedAt, sourceUrl })

test('trouve l’e-mail du recruteur et ignore celui de la plateforme', () => {
  const result = extract('Envoyez CV à recrutements@gulfcamsas.com. Contact : aide@jobinfocamer.com')
  assert.equal(result.applyEmail, 'recrutements@gulfcamsas.com')
  assert.equal(result.applyChannel, 'email')
})

test('ignore les adresses mal formées commençant par www.', () => {
  assert.equal(extract('Écrire à www.rh@exemple-cm.com').applyEmail, null)
})

test('ne confond pas un montant avec un numéro de téléphone', () => {
  assert.equal(extract('Salaire : 650 000 000 FCFA par an.').applyPhone, null)
})

test('détecte un numéro WhatsApp camerounais', () => {
  const result = extract('Contact WhatsApp : 699 12 34 56')
  assert.equal(result.applyPhone, '+237699123456')
  assert.equal(result.applyWhatsapp, true)
  assert.equal(result.applyChannel, 'whatsapp')
})

test('un numéro sans mention de WhatsApp reste un simple téléphone', () => {
  const result = extract('Appelez le +237 677-11-22-33 pour plus d’informations')
  assert.equal(result.applyPhone, '+237677112233')
  assert.equal(result.applyWhatsapp, false)
  assert.equal(result.applyChannel, 'site')
})

test('lit les dates limites, avec ou sans année', () => {
  assert.equal(extract('Date limite de dépôt : 12 décembre 2026').deadline, '2026-12-12')
  assert.equal(extract('Dossiers à déposer au plus tard le 5 janvier').deadline, '2027-01-05')
  assert.equal(extract('Clôture des candidatures : 30/11/2026').deadline, '2026-11-30')
  assert.equal(extract('Aucune date ici.').deadline, null)
})

test('trouve un lien de formulaire et un lien wa.me, ignore les partages', () => {
  const html = '<a href="https://www.facebook.com/sharer/x">fb</a> <a href="https://forms.gle/abc123">formulaire</a> <a href="https://wa.me/237655443322">wa</a>'
  const result = extract('Postulez ici', html, 'https://www.cameroondesks.com/p')
  assert.equal(result.applyUrl, 'https://forms.gle/abc123')
  assert.equal(result.applyPhone, '+237655443322')
  assert.equal(result.applyWhatsapp, true)
})

test('ignore les images d’annonce hébergées (Blogger) comme lien de candidature', () => {
  const html = '<a href="https://blogger.googleusercontent.com/img/b/R29v/s275/Recrutement%20Sahel%20Agro.jfif">affiche</a> <a href="https://exemple.cm/recrutement/affiche.JPG?w=600">image</a>'
  assert.equal(extract('Envoyez votre dossier', html, 'https://www.cameroondesks.com/p').applyUrl, null)
})

test('lit les dates françaises des sites', () => {
  assert.equal(parseFrenchDate('26 Novembre 2026')?.toISOString().slice(0, 10), '2026-11-26')
  assert.equal(parseFrenchDate('Posté : 26-11-2026')?.toISOString().slice(0, 10), '2026-11-26')
  assert.equal(parseFrenchDate('31 février 2026'), null)
})
