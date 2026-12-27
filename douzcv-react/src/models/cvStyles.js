/**
 * Les 12 modèles de CV : 12 styles d'une même feuille en une seule colonne, partagés par l'aperçu, le PDF
 * (templates/CvSheet.jsx) et le Word (docxTemplateLayouts.js).
 *
 * Une colonne, des titres de rubriques standards, ni icône, ni pastille, ni encadré : le CV se lit dans le même
 * ordre par une personne et par un logiciel de recrutement (ATS). Les modèles se distinguent par la police,
 * l'alignement, les titres, les traits, la densité et l'ordre des rubriques. Tailles en px.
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
  size: 14, gap: 19, align: 'left', entry: 'right', order: DEFAULT_ORDER,
  photo: { size: 104, shape: 'rounded', side: 'right' }, headRule: null
}

const STYLES = {
  "L'Exécutif": {
    font: 'Lora', size: 13.5, gap: 16, align: 'center', darkJob: true, headRule: { width: 3, double: true },
    photo: { size: 92, shape: 'circle' },
    job: { size: 25, weight: 700, caps: true, letter: 1 }, name: { size: 18, weight: 400, italic: true },
    h: { size: 14.5, weight: 700, caps: true, rule: 1 }
  },
  "L'Européen": {
    font: 'Source Sans 3', size: 14.5, entry: 'below',
    job: { size: 29, weight: 700 }, name: { size: 19, weight: 700 },
    h: { size: 16.5, weight: 700, rule: 1 }
  },
  'Le Minimaliste (ATS)': {
    font: 'Source Sans 3', size: 14.5, gap: 24,
    photo: { size: 92, shape: 'square', side: 'right' },
    job: { size: 25, weight: 700 }, name: { size: 18, weight: 400 },
    h: { size: 15, weight: 700 }
  },
  "L'ATS Bleu": {
    font: 'Poppins', size: 13, headRule: { width: 3 }, photo: { size: 104, shape: 'circle', side: 'left' },
    job: { size: 24, weight: 600 }, name: { size: 17, weight: 400 },
    h: { size: 15, weight: 400, caps: true, rule: 1.5 }
  },
  "L'Académique & Recherche": {
    font: 'Merriweather', size: 12.5, align: 'center', entry: 'below', headRule: { width: 1 },
    order: ['summary', 'education', 'experiences', 'skills', 'languages'], photo: { size: 96, shape: 'rounded' },
    job: { size: 22, weight: 700 }, name: { size: 16, weight: 400 },
    h: { size: 14, weight: 700 }
  },
  'Le Silicon Valley': {
    font: 'DM Sans', order: SKILLS_FIRST, darkJob: true, photo: { size: 108, shape: 'rounded', side: 'right' },
    job: { size: 32, weight: 800 }, name: { size: 18, weight: 700, accent: true },
    h: { size: 19, weight: 800 }
  },
  "L'Ingénieur & Industriel": {
    font: 'Lato', order: SKILLS_FIRST, photo: { size: 100, shape: 'square', side: 'left' },
    job: { size: 27, weight: 900 }, name: { size: 18, weight: 700 },
    h: { size: 14, weight: 900, caps: true, over: 2 }
  },
  'Le Créatif': {
    font: 'Plus Jakarta Sans', size: 13.5, topBar: 14, photo: { size: 124, shape: 'circle', side: 'right' },
    job: { size: 36, weight: 800 }, name: { size: 20, weight: 700 },
    h: { size: 18, weight: 800 }
  },
  "L'Élégant Prestige": {
    font: 'Lora', headFont: 'Playfair Display', size: 13.5, gap: 16, align: 'center', entry: 'below',
    headRule: { width: 1 }, photo: { size: 96, shape: 'circle' },
    job: { size: 31, weight: 700 }, name: { size: 19, weight: 400, italic: true },
    h: { size: 18, weight: 700, center: true }
  },
  'Le Condensé 1-Page': {
    font: 'Source Sans 3', size: 12.5, gap: 11, tight: true, entry: 'line',
    photo: { size: 72, shape: 'square', side: 'right' },
    job: { size: 20, weight: 700 }, name: { size: 15, weight: 700 },
    h: { size: 12.5, weight: 700, caps: true, rule: 1 }
  },
  "L'International / Expat": {
    font: 'DM Sans', size: 13.5, headRule: { width: 1 }, order: ['summary', 'languages', 'experiences', 'education', 'skills'],
    photo: { size: 100, shape: 'circle', side: 'left' },
    job: { size: 28, weight: 700 }, name: { size: 18, weight: 700 },
    h: { size: 15, weight: 700, bar: 5 }
  },
  'Le Polyvalent Pro-Afrique': {
    font: 'Lato', photo: { size: 104, shape: 'rounded', side: 'right' },
    job: { size: 26, weight: 900, caps: true }, name: { size: 19, weight: 700 },
    h: { size: 14.5, weight: 900, caps: true, band: true }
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

/** Style d'un modèle ; un nom inconnu donne L'Exécutif, le modèle par défaut. */
export function cvStyle(template) {
  const style = STYLES[ALIASES[template] || template] || STYLES["L'Exécutif"]
  return { ...BASE, ...style }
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
