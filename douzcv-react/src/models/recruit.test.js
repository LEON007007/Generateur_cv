// Lancer : npm test (dans douzcv-react)
import test from 'node:test'
import assert from 'node:assert/strict'
import { yearsOfExperience } from './cvDates.js'
import { matchReason, publicRowToCv, toChat, toPublicRow } from './recruit.js'

const NOW = new Date('2026-12-28')

test('expérience : postes en même temps comptés une fois, dates vides ignorées', () => {
  assert.equal(yearsOfExperience([
    { startDate: 'Janv. 2020', endDate: 'Janv. 2023' }, { startDate: 'Juin 2021', endDate: '06/2024' }, { startDate: '2015', endDate: '' }
  ], NOW), 4)
  assert.equal(yearsOfExperience([{ startDate: 'Déc. 2024', endDate: 'Présent' }], NOW), 2)
  assert.equal(yearsOfExperience([{ startDate: '2030', endDate: 'Présent' }, {}], NOW), 0)
})

const savedCv = {
  id: 'cv-1',
  cv: {
    personalInfo: { firstName: 'Awa', lastName: 'Ngono', title: 'Community manager', location: 'Douala', avatar: 'https://prive', avatarPath: 'user/photo.jpg', secret: 'x' },
    experiences: [{ id: 9, title: 'CM', startDate: '2020', endDate: '2024', description: '<p>ok</p>' }],
    education: [], skills: ['Canva'], languages: [{ name: 'Français', level: 'Courant' }],
    selectedTemplate: 'Le Créatif', accentColor: '#112233', fontFamily: 'Poppins', spacing: 'normal'
  }
}

test('CV partagé : ni chemin de photo, ni champ inconnu', () => {
  const row = toPublicRow(savedCv, '', NOW)
  assert.doesNotMatch(JSON.stringify(row), /avatar|prive|secret/)
  assert.deepEqual([row.full_name, row.years, row.languages], ['Awa Ngono', 4, ['Français']])
  assert.throws(() => toPublicRow({ id: 'x', cv: { personalInfo: { firstName: 'Awa' } } }), /votre nom et votre poste/)
})

test('CV d’un inconnu mal formé : que du texte, police et couleur connues', () => {
  const cv = publicRowToCv({
    content: { personalInfo: { firstName: { a: 1 }, title: ['x'] }, experiences: [null, { title: {} }], education: 'non', skills: [{}, 'Canva'], languages: [null, 'Anglais'] },
    photo: 'https://espion.example/x.png', font_family: 'constructor', accent_color: 'url(x)', template: 'inconnu', spacing: 'normal'
  })
  assert.equal(cv.personalInfo.firstName, '')
  assert.equal(cv.personalInfo.avatar, '')
  assert.deepEqual([cv.experiences.length, cv.education, cv.skills, cv.languages], [2, [], ['Canva'], [{ name: 'Anglais', level: '' }]])
  assert.deepEqual([cv.fontFamily, cv.accentColor], ['Poppins', '#1B3041'])
})

test('discussion : non lue pour celui qui reçoit seulement, même jamais ouverte', () => {
  const row = {
    id: 'c', seeker_id: 'a', candidate_id: 'b', seeker_name: 'Aline', candidate_name: 'Awa', last_sender: 'a',
    last_message_at: '2026-12-28T10:00:00Z', seeker_read_at: '2026-12-28T10:00:00Z', candidate_read_at: '-infinity'
  }
  assert.deepEqual([toChat(row, 'a').unread, toChat(row, 'a').name], [false, 'Awa'])
  assert.deepEqual([toChat(row, 'b').unread, toChat(row, 'b').name], [true, 'Aline'])
  assert.equal(toChat({ ...row, candidate_read_at: '2026-12-28T10:00:01Z' }, 'b').unread, false)
})

test('raison affichée sur le profil', () => {
  assert.equal(matchReason({ same_city: true, years: 1, skills_found: ['Canva'] }), 'Même ville, 1 an d’expérience, compétences trouvées : Canva.')
  assert.equal(matchReason({ years: 0, skills_found: [] }), 'Son métier correspond à votre recherche.')
})
