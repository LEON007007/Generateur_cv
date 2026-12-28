import assert from 'node:assert/strict'
import test from 'node:test'
import { hasCvData, useCVStore } from './cvStore.js'

const fill = (avatarPath) => useCVStore.setState({
  personalInfo: { ...useCVStore.getState().personalInfo, firstName: 'Awa', avatar: 'https://photo', avatarPath },
  experiences: [{ id: 1, title: 'Comptable' }],
  skills: ['Excel'],
  coverLetter: { body: 'Madame, Monsieur,', signatureImage: 'https://signature', signatureImagePath: 'u1/signature-1.png' },
  editingSavedCvId: 'cv-1',
  selectedTemplate: "L'Européen",
  applications: [{ id: 'a1' }]
})

test('« Vider le CV » efface le contenu et la lettre, garde le modèle et les candidatures', () => {
  fill('u1/photo-1.jpg')
  assert.equal(hasCvData(useCVStore.getState()), true)
  useCVStore.getState().eraseDraft()
  const state = useCVStore.getState()
  assert.equal(hasCvData(state), false)
  assert.deepEqual([state.personalInfo.firstName, state.personalInfo.avatar, state.experiences, state.skills, state.coverLetter.body, state.editingSavedCvId], ['', '', [], [], '', null])
  assert.equal(state.selectedTemplate, "L'Européen")
  assert.equal(state.applications.length, 1)
  // Chemins sans image : la prochaine sauvegarde supprime ces fichiers.
  assert.equal(state.personalInfo.avatarPath, 'u1/photo-1.jpg')
  assert.equal(state.coverLetter.signatureImagePath, 'u1/signature-1.png')
})

test('compte neuf (nom et e-mail préremplis) ou résumé vide de l’éditeur de texte : pas encore de CV', () => {
  useCVStore.getState().eraseDraft()
  const state = useCVStore.getState()
  assert.equal(hasCvData({ ...state, personalInfo: { ...state.personalInfo, firstName: 'Awa', email: 'awa@example.com', summary: '<p></p>' } }), false)
  assert.equal(hasCvData({ ...state, personalInfo: { ...state.personalInfo, summary: '<p>Comptable</p>' } }), true)
})

test('« Vider le CV » ne vise jamais la photo d’un CV rangé dans Mes CV', () => {
  fill('u1/cv-42-photo.jpg')
  useCVStore.getState().eraseDraft()
  assert.equal(useCVStore.getState().personalInfo.avatarPath, '')
})
