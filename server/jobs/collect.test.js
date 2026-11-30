// Tests du nettoyage des contacts de plateforme : npm run test:jobs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dropPlatformContacts } from './collect.js'

const offer = (id, extra) => ({
  id, source: 'cameroondesks', applyEmail: null, applyPhone: null, applyWhatsapp: false, applyChannel: 'site', ...extra
})

test('efface un numéro répété dans 5 offres d’une même source', () => {
  const sitePhone = { applyPhone: '+237656511211', applyWhatsapp: true, applyChannel: 'whatsapp' }
  const records = [1, 2, 3, 4, 5].map((n) => offer(`o${n}`, sitePhone))
  records.push(offer('o6', { applyPhone: '+237699000000', applyWhatsapp: true, applyChannel: 'whatsapp' }))

  const cleaned = dropPlatformContacts(records)
  assert.equal(cleaned[0].applyPhone, null)
  assert.equal(cleaned[0].applyChannel, 'site')
  assert.equal(cleaned[5].applyPhone, '+237699000000')
  assert.equal(cleaned[5].applyChannel, 'whatsapp')
})

test('garde le contact d’un recruteur qui publie plusieurs offres (moins de 5)', () => {
  const recruiter = { applyEmail: 'rh@entreprise.cm', applyChannel: 'email' }
  const cleaned = dropPlatformContacts([offer('a', recruiter), offer('b', recruiter)])
  assert.equal(cleaned[0].applyEmail, 'rh@entreprise.cm')
})
