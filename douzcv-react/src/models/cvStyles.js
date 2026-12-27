/**
 * Les 12 modèles de CV : 12 styles d'une même feuille en une seule colonne, partagés par l'aperçu, le PDF
 * (templates/CvSheet.jsx) et le Word (docxTemplateLayouts.js).
 *
 * Une colonne, des titres de rubriques standards, ni icône, ni pastille, ni encadré : le CV se lit dans le même
 * ordre par une personne et par un logiciel de recrutement (ATS). Les modèles se distinguent par la police,
 * l'alignement, les titres, les traits, la densité et l'ordre des rubriques.
 *
 * Tailles de texte en points, comme dans Word, dans les repères d'un CV : texte 10 à 12, rubriques plus grandes que
 * les postes, nom 14 au moins, métier 24 au plus. Graisses : 400 et 700 seulement. Autres mesures en px.
 *
 * - font / headFont : police du texte, police du métier, du nom et des grands titres
 * - job, name : métier (en premier), puis nom
 * - h : grands titres ; rule = trait dessous, over = trait dessus, bar = trait à gauche, band = fond teinté
 * - entry : 'right' (dates à droite), 'below' (« Entreprise, dates »), 'line' (tout sur une ligne)
 */
const DEFAULT_ORDER = ['summary', 'experiences', 'education', 'skills', 'languages']
const SKILLS_FIRST = ['summary', 'skills', 'experiences', 'education', 'languages']

export const SECTION_TITLES = {
  summary: 'Profil professionnel',
  experiences: 'Expériences professionnelles',
  education: 'Formation',
  skills: 'Compétences',
  languages: 'Langues'
}

const BASE = {
  size: 10.5, gap: 19, align: 'left', entry: 'right', order: DEFAULT_ORDER,
  photo: { size: 104, shape: 'rounded', side: 'right' }, headRule: null
}

const STYLES = {
  "L'Exécutif": {
    font: 'Lora', size: 10, gap: 16, align: 'center', darkJob: true, headRule: { width: 3, double: true },
    photo: { size: 92, shape: 'circle' },
    job: { size: 19, weight: 700, caps: true, letter: 1 }, name: { size: 14, weight: 700, italic: true },
    h: { size: 12, weight: 700, caps: true, rule: 1 }
  },
  "L'Européen": {
    font: 'Source Sans 3', size: 11, entry: 'below',
    job: { size: 22, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 13, weight: 700, rule: 1 }
  },
  'Le Minimaliste (ATS)': {
    font: 'Source Sans 3', size: 11, gap: 24,
    photo: { size: 92, shape: 'square', side: 'right' },
    job: { size: 19, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 12.5, weight: 700 }
  },
  "L'ATS Bleu": {
    font: 'Poppins', size: 10, headRule: { width: 3 }, photo: { size: 104, shape: 'circle', side: 'left' },
    job: { size: 18, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 12, weight: 400, caps: true, rule: 1.5 }
  },
  "L'Académique & Recherche": {
    font: 'Merriweather', size: 10, align: 'center', entry: 'below', headRule: { width: 1 },
    order: ['summary', 'education', 'experiences', 'skills', 'languages'], photo: { size: 96, shape: 'rounded' },
    job: { size: 17, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 12, weight: 700 }
  },
  'Le Silicon Valley': {
    font: 'DM Sans', size: 10.5, order: SKILLS_FIRST, darkJob: true, photo: { size: 108, shape: 'rounded', side: 'right' },
    job: { size: 23, weight: 700 }, name: { size: 14, weight: 700, accent: true },
    h: { size: 13.5, weight: 700 }
  },
  "L'Ingénieur & Industriel": {
    font: 'Lato', size: 10.5, order: SKILLS_FIRST, photo: { size: 100, shape: 'square', side: 'left' },
    job: { size: 20, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 12.5, weight: 700, caps: true, over: 2 }
  },
  'Le Créatif': {
    font: 'Plus Jakarta Sans', size: 10, topBar: 14, photo: { size: 124, shape: 'circle', side: 'right' },
    job: { size: 24, weight: 700 }, name: { size: 15, weight: 700 },
    h: { size: 13.5, weight: 700 }
  },
  "L'Élégant Prestige": {
    font: 'Lora', headFont: 'Playfair Display', size: 10, gap: 16, align: 'center', entry: 'below',
    headRule: { width: 1 }, photo: { size: 96, shape: 'circle' },
    job: { size: 22, weight: 700 }, name: { size: 14, weight: 700, italic: true },
    h: { size: 13, weight: 700, center: true }
  },
  'Le Condensé 1-Page': {
    font: 'Source Sans 3', size: 10, gap: 11, tight: true, entry: 'line',
    photo: { size: 72, shape: 'square', side: 'right' },
    job: { size: 16, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 11, weight: 700, caps: true, rule: 1 }
  },
  "L'International / Expat": {
    font: 'DM Sans', size: 10, headRule: { width: 1 }, order: ['summary', 'languages', 'experiences', 'education', 'skills'],
    photo: { size: 100, shape: 'circle', side: 'left' },
    job: { size: 20, weight: 700 }, name: { size: 14, weight: 700 },
    h: { size: 12.5, weight: 700, bar: 5 }
  },
  'Le Polyvalent Pro-Afrique': {
    font: 'Lato', size: 10.5, photo: { size: 104, shape: 'rounded', side: 'right' },
    job: { size: 19, weight: 700, caps: true }, name: { size: 14, weight: 700 },
    h: { size: 12, weight: 700, caps: true, band: true }
  }
}

// Anciens noms et modèles retirés, encore présents dans des CV enregistrés.
const ALIASES = {
  "L'Exécutif Standard": "L'Exécutif",
  'Le Minimaliste Pur': 'Le Minimaliste (ATS)',
  "L'Académique": "L'Académique & Recherche",
  'Le Silicon': 'Le Silicon Valley', 'Le Tech Lead': 'Le Silicon Valley', 'Le Tech Lead / Dev': 'Le Silicon Valley',
  "L'Ingénieur": "L'Ingénieur & Industriel",
  'Le Créatif Studio': 'Le Créatif', 'Le Portfolio Visuel': 'Le Créatif', 'Le Portfolio': 'Le Créatif',
  'Le Prestige': "L'Élégant Prestige",
  'Le Condensé': 'Le Condensé 1-Page',
  "L'International": "L'International / Expat",
  'Pro-Afrique': 'Le Polyvalent Pro-Afrique'
}

const px = (points) => points * 4 / 3

/** Style d'un modèle, tailles converties en px ; un nom inconnu donne L'Exécutif, le modèle par défaut. */
export function cvStyle(template) {
  const style = STYLES[ALIASES[template] || template] || STYLES["L'Exécutif"]
  const s = { ...BASE, ...style }
  const inPx = (text) => ({ ...text, size: px(text.size) })
  // role : poste ou diplôme, un demi-point au-dessus du texte
  return { ...s, size: px(s.size), role: px(s.size + (s.tight ? 0 : 0.5)), job: inPx(s.job), name: inPx(s.name), h: inPx(s.h) }
}

/**
 * Polices { text, head } d'un CV. « Poppins » (et « Inter », avant elle) est la valeur par défaut de tous les CV :
 * elle signifie « police du modèle ». Playfair Display est une police de titre : le texte passe en Lora.
 */
export function cvFonts(style, chosen) {
  if (!chosen || chosen === 'Poppins' || chosen === 'Inter') return { text: style.font, head: style.headFont || style.font }
  if (chosen === 'Playfair Display') return { text: 'Lora', head: chosen }
  return { text: chosen, head: chosen }
}

/** « Français (Langue maternelle), Anglais (Courant) » */
export const languagesLine = (languages) => languages
  .map(({ name, level }) => (level ? `${name} (${level})` : name))
  .join(', ')
