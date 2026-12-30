/**
 * « Raconte-toi » : du récit parlé vers un CV.
 *  - TRANSCRIBE_SYSTEM_INSTRUCTION, buildTranscribePrompt, readTranscript : l'IA écoute la voix et l'écrit, morceau par morceau
 *  - followedBy : le texte de la personne, tel qu'elle l'a corrigé, suivi de ce qu'elle vient de dire
 *  - SPOKEN_WORDS : les mots d'ici que l'IA entend mal sans aide
 *  - newSentence, writeLive : la phrase qui s'écrit pendant qu'on parle, sans toucher aux corrections
 *  - correctSpoken : le texte écrit en direct, remplacé par la relecture de tout l'enregistrement
 *  - readSpeech : ce que la dictée du navigateur a entendu (secours)
 *  - buildTellPrompt : la consigne pour l'IA (réponse lue par normalizeImportedCv, comme un CV importé)
 *  - mergeTold / nextQuestion : le CV obtenu, puis la question sur ce qui manque
 */
import { getCvCompleteness, MIN_SKILLS } from '../controllers/cvCompletenessController.js'
import { CV_JSON, MAX_IMPORT_TEXT, normalizeKey, strip } from './cvImportParser.js'
import { CITIES, DEGREES, LANGUAGE_LEVELS, LANGUAGES } from './cvSuggestions.js'
import { CV_STYLE } from './redaction.js'

export const SPOKEN_WORDS = [...new Set([
  ...DEGREES, ...[...LANGUAGES, ...CITIES].map((name) => name.split(/,| \(/)[0]),
  'Bac G2', 'IUT', 'IUC', 'ESSEC', 'Université de Douala', 'Université de Yaoundé',
  'Camtel', 'Eneo', 'MTN', 'Orange', 'CNPS', 'Dangote', 'Congelcam', 'Santa Lucia', 'Mahima', 'Tradex', 'Bocom', 'Ecobank', 'Afriland First Bank', 'UBA', 'Express Union',
  'Akwa', 'Bonabéri', 'Bonamoussadi', 'Bonapriso', 'Bonanjo', 'Deïdo', 'Makepe', 'Ndokoti', 'New-Bell', 'Logbessou', 'Bépanda', 'Yassa',
  'Mokolo', 'Bastos', 'Biyem-Assi', 'Essos', 'Mvan', 'Mvog-Ada', 'Ekounou', 'Nlongkak', 'Mendong',
  'Excel', 'Word', 'Sage', 'Canva', 'community manager', 'call-box'
])]

export const TRANSCRIBE_SYSTEM_INSTRUCTION = `Tu écris ce qu'une personne dit à voix haute, comme une excellente secrétaire. Elle vit souvent au Cameroun ou ailleurs en Afrique et raconte son parcours pour son CV.
- Écris ses mots, dans sa langue, avec la ponctuation et les majuscules. N'ajoute, ne résume et ne traduis rien.
- Enlève les « euh », les répétitions et les faux départs. Si elle se reprend, garde seulement sa dernière version.
- Tu ne reconnais pas un mot : écris-le comme il se prononce. Ne le remplace jamais par un mot plus connu qui veut dire autre chose.
- Les nombres, années et numéros en chiffres. Les diplômes avec leur sigle : CEP, BEPC, CAP, CQP, DQP, Probatoire, Baccalauréat, BTS, HND, DUT, Licence, Master.
- Un nom de personne, d'entreprise, d'école ou de lieu : écris celui que tu entends, avec sa bonne orthographe si tu le connais. Ne le remplace jamais par un autre nom.
- Mots fréquents ici : ${SPOKEN_WORDS.join(', ')}.
- Un passage impossible à comprendre : laisse-le de côté, n'invente rien.
- Ne réponds jamais à ce qu'elle dit : écris-le. Si personne ne parle, réponds seulement [rien].`

const LAST_WORDS = 300

/**
 * name : le nom déjà dans l'éditeur, pour bien l'écrire. question : celle à laquelle la personne répond.
 * before : le texte déjà écrit, pour comprendre la suite.
 */
export function buildTranscribePrompt({ name = '', question = '', before = '' } = {}) {
  return ['Écris ce que dit cette personne dans cet enregistrement. Il peut commencer ou finir au milieu d’une phrase : ne la complète pas.',
    before.trim() && `Juste avant, elle a dit : « ${before.trim().slice(-LAST_WORDS)} ». Ne le répète pas : cela t'aide seulement à comprendre la suite.`,
    question && `Elle répond à cette question : « ${question} »`,
    name.trim() && `Le nom écrit dans son compte est « ${name.trim()} ». Si elle le prononce, écris-le ainsi ; si elle en dit un autre, écris l'autre.`
  ].filter(Boolean).join('\n')
}

/** Ce que l'IA a entendu, ou "" si personne n'a parlé. */
export const readTranscript = (text) => strip(text).replace(/^\[?rien\]?\.?$/i, '')

export const followedBy = (text, said) => (said ? `${text}${!text || /\s$/.test(text) ? '' : ' '}${said}` : text)

const HESITATION = /(^|[\s,])(?:euh+|heu+|hum+|hmm+)(?![\p{L}\p{N}])[,.…]*/giu
const cleanSpeech = (said) => said.replace(HESITATION, '$1').replace(/([.!?]\s+)(\p{Ll})/gu, (_, end, letter) => end + letter.toUpperCase()).split(/\s+/).filter(Boolean)
const bare = (word = '') => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** La phrase en train de s'écrire. before : le texte avant elle ; shown : ce qui est à l'écran ; words : ce qui est entendu ; kept : ce que la personne a corrigé. */
export const newSentence = () => ({ before: null, shown: '', words: [], kept: [] })

// Où reprendre après les mots corrigés : juste après les deux derniers, là où la nouvelle version les a placés.
function endOfKept(words, kept) {
  if (!kept.length) return 0
  const pair = (list, end) => `${bare(list[end - 2])} ${bare(list[end - 1])}`
  for (let step = 0; step <= 8; step += 1) {
    for (const end of [kept.length + step, kept.length - step]) if (end > 0 && pair(words, end) === pair(kept, kept.length)) return end
  }
  return kept.length
}

/**
 * Remplace à la fin de `text` la phrase en cours par sa nouvelle version. Si la personne y a touché, ses mots restent :
 * seule la suite s'ajoute.
 */
export function writeLive(text, sentence, said) {
  const words = cleanSpeech(said)
  if (!text.endsWith(sentence.shown)) { sentence.kept = sentence.words; sentence.shown = '' }
  sentence.before ??= text
  const { kept, shown } = sentence
  const before = shown ? text.slice(0, -shown.length) : text
  const rest = words.slice(endOfKept(words, kept)).join(' ')
  const next = followedBy(before, before.trim() ? rest : rest.charAt(0).toUpperCase() + rest.slice(1))
  sentence.shown = next.slice(before.length)
  sentence.words = words
  return next
}

const countWords = (text) => text.split(/\s+/).filter(Boolean).length

/** `text` : ce qui est écrit ; `before` : ce qui l'était avant la voix ; `said` : la relecture. Une relecture bien plus courte a perdu des phrases : on garde le direct. */
export function correctSpoken(text, before, said) {
  const next = writeLive(before, newSentence(), said)
  return countWords(next) - countWords(before) >= 0.7 * (countWords(text) - countWords(before)) ? next : text
}

/** Chrome sur Android renvoie chaque morceau avec tout ce qui précède : le plus long remplace alors le précédent. */
export function readSpeech(results) {
  const parts = []
  for (const result of Array.from(results)) {
    const text = strip(result[0]?.transcript)
    if (!text) continue
    if (parts.length && text.toLowerCase().startsWith(parts.at(-1).toLowerCase())) parts.pop()
    parts.push(text)
  }
  return parts.join(' ')
}

export const TELL_SYSTEM_INSTRUCTION = `Tu écris le CV d'une personne qui vient de raconter son parcours à voix haute.
Tu réponds uniquement avec un objet JSON valide.

${CV_STYLE}`

/** answers : [{ question, answer }], les réponses données ensuite. Le CV est réécrit en entier à chaque fois. */
export function buildTellPrompt(story, answers = [], now = new Date()) {
  const text = [story, ...answers.map(({ question, answer }) => `(Question : ${question})\n${answer}`)].join('\n\n').slice(0, MAX_IMPORT_TEXT)
  return `Nous sommes en ${now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}.
Voici ce que la personne a dit, écrit automatiquement d'après sa voix : des mots ont pu être mal entendus et la ponctuation peut manquer.
Range chaque information dans le bon champ et réponds avec ce JSON exact :
${CV_JSON}
Règles :
- Seulement ce que la personne a dit. Laisse "" ou [] si elle n'en parle pas : l'application lui posera la question.
- Un mot qui n'existe pas ou n'a pas de sens ici a été mal entendu. Remplace-le par le mot de tous les jours qui se prononce presque pareil et va avec le reste du récit : « je vends l'ésalade au marché » donne « Vente de salades ». Si aucun mot ne convient, laisse l'information de côté.
- Si elle se reprend, garde sa dernière version. Garde les noms propres tels qu'ils sont écrits.
- firstName et lastName : son nom à elle, jamais celui d'un employeur ou d'un proche.
- title : le métier qu'elle dit chercher ou exercer. Sinon son dernier poste, nommé simplement d'après ce qu'elle y fait (« Vendeuse », « Aide-maçon »). location : la ville où elle habite.
- summary : 2 ou 3 phrases tirées de son récit, sans « je ». "" si elle a dit trop peu de choses.
- experiences : de la plus récente à la plus ancienne. Un stage, un petit travail ou l'aide dans un commerce familial comptent.
  company = le nom de l'employeur, ou les mots qu'elle emploie (« Boutique familiale »). bullets : une ligne par tâche racontée, 4 au plus, chacune avec son objet (« Rangé la boutique », pas « Rangé »).
- Dates : "Janv. 2022" (mois abrégés : Janv., Févr., Mars, Avr., Mai, Juin, Juil., Août, Sept., Oct., Nov., Déc.), ou seulement "2019".
  N'écris un mois que si elle l'a dit. Si elle y travaille encore : endDate = "Présent".
  Elle dit « depuis deux ans » ou « ça fait deux ans » et y travaille encore : startDate = ${now.getFullYear() - 2}, l'année seule.
  Elle parle au passé et donne une durée sans date (« j'ai été vendeur pendant trois ans ») : startDate = "" et endDate = "". N'en déduis aucune année.
- education : degree = le diplôme ou la formation, school = l'école, le lycée ou le centre.
- skills : 8 savoir-faire ou outils au plus, de 1 à 4 mots. Chacun répète une chose qu'elle a dite : « je note les ventes dans un cahier » donne « Suivi des ventes », jamais « Tenue de caisse ».
- languages : seulement celles qu'elle dit parler. « Je parle français et anglais » ne dit aucun niveau : level = "" pour les deux, même pour le français.
  Elle dit son niveau (« je parle bien anglais ») : level parmi ${LANGUAGE_LEVELS.map((level) => `"${level}"`).join(', ')}.
- Écris en français. Si elle a parlé dans une autre langue, écris dans cette langue.

Ce que la personne a dit :
"""
${text}
"""`
}

/** Le CV tel qu'il sera dans l'éditeur : ce qui a été dit, puis ce que l'éditeur sait déjà (nom, e-mail, téléphone). */
export function mergeTold(current, told, typed = {}) {
  const { summary, ...info } = told.personalInfo
  const personalInfo = { ...current, summary }
  for (const [key, value] of Object.entries({ ...info, ...typed })) if (value) personalInfo[key] = value
  // La dictée écrit « Léon » pour « Leon » : même nom, l'orthographe de l'éditeur est la bonne.
  for (const key of ['firstName', 'lastName']) if (normalizeKey(current[key]) === normalizeKey(personalInfo[key])) personalInfo[key] = current[key]
  return { ...told, personalInfo }
}

const missingOf = (item, parts) => parts.filter(([key]) => !strip(String(item[key] || '').replace(/<[^>]*>/g, ' '))).map(([, label]) => label)

/**
 * La question suivante, ou null si tout est dit. skipped : questions passées.
 * parts : ce qui manque à une ligne déjà commencée. field : la réponse se tape (la dictée écrit mal un e-mail ou un numéro).
 */
export function nextQuestion(cv, skipped = []) {
  const ok = Object.fromEntries(getCvCompleteness(cv).checks.map((check) => [check.id, check.ok]))
  const [job] = cv.experiences
  const [study] = cv.education
  const more = (item, name, parts) => ({ text: `Pour « ${name} », dites aussi :`, parts: missingOf(item, parts) })
  const jobParts = job && more(job, job.title || job.company, [['title', 'votre poste'], ['company', 'chez qui vous étiez'], ['startDate', 'depuis quelle année'], ['description', 'ce que vous y faisiez']])
  const studyParts = study && more(study, study.degree || study.school, [['degree', 'le diplôme ou la formation'], ['school', 'le nom de l’école']])
  return [
    { id: 'name', ok: ok.name, text: 'Comment vous appelez-vous ? Dites votre prénom, puis votre nom.' },
    { id: 'title', ok: ok.title, text: 'Quel métier faites-vous, ou lequel cherchez-vous ?' },
    { id: 'experience', ok: ok.experience, ...(jobParts?.parts.length ? jobParts : { text: 'Où avez-vous déjà travaillé ? Dites le poste, chez qui, depuis quand et ce que vous y faisiez. Un stage ou un petit travail compte aussi.' }) },
    { id: 'education', ok: ok.education, ...(studyParts?.parts.length ? studyParts : { text: 'Quelles études ou formations avez-vous faites, et dans quelle école ?' }) },
    { id: 'skills', ok: ok.skills, text: `Que savez-vous bien faire ? Citez au moins ${MIN_SKILLS} choses : un savoir-faire, un outil, un logiciel.` },
    { id: 'languages', ok: cv.languages.length > 0, text: 'Quelles langues parlez-vous, et à quel niveau ?' },
    { id: 'location', ok: Boolean(cv.personalInfo.location), text: 'Dans quelle ville habitez-vous ?' },
    { id: 'phone', ok: ok.phone, field: 'phone', text: 'Quel est votre numéro de téléphone ?' },
    { id: 'email', ok: ok.email, field: 'email', text: 'Quelle est votre adresse e-mail ?' },
    { id: 'summary', ok: ok.summary, text: 'Qu’est-ce qui vous plaît le plus dans votre travail ?' }
  ].find((question) => !question.ok && !skipped.includes(question.id)) || null
}
