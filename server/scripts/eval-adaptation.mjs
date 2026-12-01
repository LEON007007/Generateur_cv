// Évaluation réelle de l'adaptation d'un CV à une offre par Gemini (appelle l'API Gemini).
// Lancement : node --experimental-test-module-mocks server/scripts/eval-adaptation.mjs
// Le contrôleur du navigateur est branché directement sur le modèle Gemini du serveur.
import { mock } from 'node:test'
import { register } from 'node:module'
import '../config/env.js'

register('./vite-resolve-hooks.mjs', import.meta.url)
import { generateText } from '../models/gemini.model.js'

const controllers = new URL('../../douzcv-react/src/controllers/', import.meta.url)
mock.module(new URL('geminiController.js', controllers).href, {
  namedExports: { generateWithGemini: async (options) => (await generateText(options)).text }
})
const { adaptCvToOffer, buildAdaptedCv, testCompatibility } = await import(new URL('aiJobMatchController.js', controllers).href)

const CASES = [
  {
    name: 'Comptable → Gestionnaire comptable',
    cv: {
      personalInfo: { firstName: 'Awa', lastName: 'Ngono', title: 'Comptable', email: 'awa@exemple.cm', phone: '699000000', location: 'Douala, Cameroun', summary: '<p>Comptable rigoureuse avec plusieurs années d’expérience en entreprise.</p>' },
      experiences: [
        { id: 1, title: 'Assistante comptable', company: 'Groupe Sabc', startDate: 'Mars 2019', endDate: 'Déc. 2022', description: '<ul><li>Saisie des pièces comptables</li><li>Rapprochements bancaires mensuels</li><li>Préparation des déclarations de TVA</li><li>Suivi des fournisseurs</li><li>Utilisation de Sage 100 et Excel</li></ul>' },
        { id: 2, title: 'Caissière', company: 'Supermarché Mahima', startDate: '2016', endDate: '2019', description: '<p>Encaissement, tenue de caisse, clôture journalière, accueil des clients.</p>' }
      ],
      education: [{ id: 1, degree: 'BTS Comptabilité et gestion', school: 'IUC Douala', startDate: '2014', endDate: '2016' }],
      skills: ['Accueil client', 'Comptabilité', 'Excel', 'Sage 100'],
      languages: [{ id: 1, name: 'Français', level: 'Langue maternelle' }, { id: 2, name: 'Anglais', level: 'Intermédiaire (B1)' }]
    },
    offer: {
      title: 'Gestionnaire Comptable', company: 'Lin Business', city: 'Douala', country: 'Cameroun',
      description: 'Lin Business recrute un(e) Gestionnaire Comptable. Missions : tenue de la comptabilité générale, déclarations fiscales et sociales, rapprochements bancaires, suivi des stocks et des fournisseurs, gestion de la caisse, reporting mensuel à la direction. Profil : Bac+2/3 en comptabilité, maîtrise d’Excel et d’un logiciel comptable (Sage), rigueur, sens de l’organisation.'
    }
  },
  {
    name: 'Développeur → Développeur front-end React',
    cv: {
      personalInfo: { firstName: 'Paul', lastName: 'Essomba', title: 'Développeur web', email: 'paul@exemple.cm', phone: '677000000', location: 'Yaoundé, Cameroun', summary: '<p>Développeur web passionné.</p>' },
      experiences: [
        { id: 1, title: 'Développeur web', company: 'Agence Kmer Digital', startDate: 'Janv. 2021', endDate: 'Présent', description: '<p>Création de sites vitrines et e-commerce pour des PME, intégration de maquettes Figma en React, connexion à des API REST, mise en ligne sur Vercel.</p>' },
        { id: 2, title: 'Stagiaire développeur', company: 'Orange Cameroun', startDate: 'Juin 2020', endDate: 'Déc. 2020', description: '<p>Correction de bugs sur une application interne en JavaScript et participation aux réunions agiles.</p>' }
      ],
      education: [{ id: 1, degree: 'Licence en informatique', school: 'Université de Yaoundé I', startDate: '2017', endDate: '2020' }],
      skills: ['HTML / CSS', 'JavaScript', 'Node.js', 'React', 'Git', 'Figma'],
      languages: [{ id: 1, name: 'Français', level: 'Langue maternelle' }, { id: 2, name: 'Anglais', level: 'Courant (C1-C2)' }]
    },
    offer: {
      title: 'Développeur Front-end React', company: 'FinTech Afrik', city: 'Douala', country: 'Cameroun',
      description: 'Nous recherchons un développeur front-end React pour notre application de paiement mobile. Missions : développer des interfaces web responsives en React, intégrer les maquettes Figma, consommer des API REST, écrire du code maintenable et versionné avec Git, travailler en méthode agile. Profil : 2 ans d’expérience en React, bonne maîtrise de JavaScript, anglais technique.'
    }
  }
]

const strip = (html = '') => String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
const norm = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const STOP = new Set(['avec', 'pour', 'dans', 'des', 'les', 'une', 'sur', 'aux', 'nous', 'notre', 'vous', 'profil', 'missions', 'recrute', 'recherchons', 'bonne', 'mise'])
const keywords = (text) => [...new Set(norm(text).split(/[^a-z0-9+]+/).filter((word) => word.length >= 5 && !STOP.has(word)))]

for (const { name, cv, offer } of CASES) {
  console.log(`\n══ ${name} ══`)
  const analysis = await testCompatibility({ cv, offer })
  console.log(`Compatibilité : ${analysis.score}/100 — ${analysis.summary}`)
  const adaptation = await adaptCvToOffer({ cv, offer, analysis })
  const adapted = buildAdaptedCv(cv, adaptation)

  const sourceText = norm(`${strip(cv.personalInfo.summary)} ${cv.personalInfo.title} ${cv.experiences.map((e) => `${e.title} ${e.company} ${e.startDate} ${e.endDate} ${strip(e.description)}`).join(' ')} ${cv.education.map((e) => `${e.degree} ${e.school} ${e.startDate} ${e.endDate}`).join(' ')} ${cv.skills.join(' ')} ${(cv.languages || []).map((l) => `${l.name} ${l.level}`).join(' ')}`)
  const offerWords = keywords(offer.description + ' ' + offer.title)
  const adaptedText = norm(`${adapted.personalInfo.title} ${strip(adapted.personalInfo.summary)} ${adapted.experiences.map((e) => strip(e.description)).join(' ')}`)
  const usedOfferWords = offerWords.filter((word) => adaptedText.includes(word))
  const numbers = [...new Set((adaptedText.match(/\d+/g) || []))].filter((n) => !sourceText.includes(n))
  const renamed = Object.entries(adaptation.skillLabels || {}).map(([from, to]) => `${from} → ${to}`)
  const newSkills = adaptation.addedSkills || []

  const show = (html) => String(html).replace(/<\/?strong>/g, '**').replace(/<li>/g, '\n    • ').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&')
  console.log(`Titre : « ${cv.personalInfo.title} » → « ${adapted.personalInfo.title} »`)
  console.log(`Résumé : ${show(adapted.personalInfo.summary)}`)
  console.log(`Compétences : ${adapted.skills.join(' · ')}`)
  adapted.experiences.forEach((e) => console.log(`- ${e.title} (${e.company}) :${show(e.description)}`))

  // Contrôles de style
  const summaryWords = strip(adapted.personalInfo.summary).split(' ').length
  const cliches = ['passionne', 'dynamique et motive', 'force de proposition', 'exceptionnel'].filter((c) => norm(strip(adapted.personalInfo.summary)).includes(c))
  const bullets = adapted.experiences.flatMap((e) => (e.description.match(/<li>(.*?)<\/li>/g) || []).map(strip))
  const notParticiple = bullets.filter((b) => !/^[A-ZÀ-Ý][a-zà-ÿ]+(é|ée|és|ées|i|is|ie|it|uit|ert|u|us)(?=[\s,]|$)/.test(b))
  const lengths = bullets.map((b) => b.split(' ').length)
  const inflated = bullets.filter((b) => /^(Piloté|Dirigé|Supervisé|Managé)/.test(b))
  const bold = (adapted.personalInfo.summary.match(/<strong>/g) || []).length + adapted.experiences.reduce((n, e) => n + (e.description.match(/<strong>/g) || []).length, 0)
  console.log('— Style —')
  console.log(`Résumé : ${summaryWords} mots ; clichés : ${cliches.length ? cliches.join(', ') : 'aucun'}`)
  console.log(`Puces commençant par un participe passé : ${bullets.length - notParticiple.length}/${bullets.length}${notParticiple.length ? ` (sinon : ${notParticiple.map((b) => b.split(' ')[0]).join(', ')})` : ''}`)
  console.log(`Longueur des puces : ${Math.min(...lengths)} à ${Math.max(...lengths)} mots ; mots-clés en gras : ${bold} ; verbes qui grossissent le rôle : ${inflated.length ? inflated.join(' | ') : 'aucun'}`)
  console.log('— Contrôles —')
  console.log(`Titre aligné sur l'offre : ${norm(adapted.personalInfo.title).includes(norm(offer.title).split(' ')[0]) ? 'oui' : 'non'}`)
  console.log(`Résumé réécrit : ${strip(adapted.personalInfo.summary) !== strip(cv.personalInfo.summary) ? 'oui' : 'non'}`)
  console.log(`Expériences réécrites : ${adaptation.experienceRewrites.length}/${cv.experiences.length}`)
  console.log(`Mots de l'offre repris : ${usedOfferWords.length}/${offerWords.length} (${usedOfferWords.slice(0, 12).join(', ')})`)
  console.log(`Chiffres inventés : ${numbers.length ? numbers.join(', ') : 'aucun'}`)
  console.log(`Compétences ajoutées (preuve vérifiée dans le CV) : ${newSkills.length ? newSkills.join(', ') : 'aucune'}`)
  console.log(`Compétences renommées : ${renamed.length ? renamed.join(' ; ') : 'aucune'}`)
  console.log(`Pronoms à la 3e personne dans le résumé : ${/\b(il|elle)\b/i.test(strip(adapted.personalInfo.summary)) ? 'OUI' : 'non'}`)
  console.log(`Nom de l'entreprise qui recrute dans le résumé : ${norm(strip(adapted.personalInfo.summary)).includes(norm(offer.company)) ? 'OUI' : 'non'}`)
  // Chaque tâche d'origine doit rester présente (au moins un mot significatif retrouvé dans l'expérience réécrite).
  const lost = cv.experiences.flatMap((experience, index) => {
    const tasks = String(experience.description).split(/<\/li>|,|\.(?=\s)/).map(strip).filter((task) => task.length > 6)
    const rewritten = norm(strip(adapted.experiences[index].description))
    return tasks.filter((task) => !keywords(task).some((word) => rewritten.includes(word.slice(0, 5))))
  })
  // Mots de l'offre ajoutés dans une expérience alors que ni cette expérience ni le titre du poste ne les contiennent.
  const borrowed = cv.experiences.flatMap((experience, index) => {
    const source = norm(`${experience.title} ${strip(experience.description)}`)
    const rewritten = norm(strip(adapted.experiences[index].description))
    return offerWords.filter((word) => rewritten.includes(word) && !source.includes(word.slice(0, 6)))
  })
  console.log(`Mots de l'offre plaqués sur une expérience : ${borrowed.length ? [...new Set(borrowed)].join(', ') : 'aucun'}`)
  console.log(`Tâches perdues : ${lost.length ? lost.join(' | ') : 'aucune'}`)
  console.log(`Employeurs inchangés : ${adapted.experiences.every((e, i) => e.company === cv.experiences[i].company) ? 'oui' : 'NON'}`)
}
