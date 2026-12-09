import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companyFromEmail, parseEmails } from './applicationController.js'

test('parseEmails découpe, met en minuscules et retire les doublons', () => {
  assert.deepEqual(parseEmails(' RH@Orange.cm, rh@orange.cm;\ncontact@mtn.cm  '), ['rh@orange.cm', 'contact@mtn.cm'])
  assert.deepEqual(parseEmails(''), [])
})

test('companyFromEmail devine l’entreprise, sauf messagerie grand public', () => {
  assert.equal(companyFromEmail('rh@orange.cm'), 'Orange')
  assert.equal(companyFromEmail('jean@gmail.com'), '')
  assert.equal(companyFromEmail('pas-une-adresse'), '')
})
