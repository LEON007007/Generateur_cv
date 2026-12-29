import test from 'node:test'
import assert from 'node:assert/strict'
import { keepGoogleGrant, keepGoogleGrantOnSignIn } from './googleGrant.js'

const SEND = 'https://www.googleapis.com/auth/gmail.send'
const GOOGLE = 'https://accounts.google.com/o/oauth2/auth?access_type=offline&scope=openid+email&state=abc%2B1'

test('la connexion garde les autorisations déjà données, sans rien demander de plus', () => {
  const { searchParams } = keepGoogleGrant(GOOGLE)
  assert.equal(searchParams.get('include_granted_scopes'), 'true')
  assert.equal(searchParams.get('scope'), 'openid email')
  assert.equal(searchParams.get('state'), 'abc+1')
  assert.equal(searchParams.has('prompt'), false)
})

test('connecter Gmail demande l’envoi une seule fois, avec la page d’accord de Google', () => {
  const { searchParams } = keepGoogleGrant(keepGoogleGrant(new URL(GOOGLE), SEND), SEND)
  assert.equal(searchParams.get('scope'), `openid email ${SEND}`)
  assert.equal(searchParams.get('prompt'), 'consent')
})

test('les autres adresses ne changent pas', () => {
  for (const to of ['/modeles', 'https://accounts.google.com.pirate.test/?scope=a', 'https://github.com/login/oauth/authorize?scope=a']) assert.equal(keepGoogleGrant(to), to)
})

test('le bouton Google de Clerk passe par le réglage ; une version de Clerk sans cette accroche ne casse rien', () => {
  const seen = []
  const clerk = { __internal_windowNavigate: (...args) => seen.push(args) }
  keepGoogleGrantOnSignIn(clerk)
  clerk.__internal_windowNavigate(new URL(GOOGLE), { a: 1 })
  assert.match(String(seen[0][0]), /include_granted_scopes=true/)
  assert.deepEqual(seen[0][1], { a: 1 })
  keepGoogleGrantOnSignIn(undefined)
  keepGoogleGrantOnSignIn({})
})
