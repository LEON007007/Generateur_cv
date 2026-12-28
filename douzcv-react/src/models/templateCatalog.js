/**
 * Catalogue des modèles de CV (la mise en page de chacun est dans models/cvStyles.js).
 * Les réglages de l'Administration (table Supabase template_settings) peuvent masquer un modèle,
 * changer son ordre, son nom affiché ou son badge, sans toucher au code.
 */
export const TEMPLATE_CATALOG = [
  {
    id: "L'Européen",
    title: "L'Européen",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Titres bleus soulignés, entreprise et dates sous chaque poste. Clair et direct.",
    badge: "Classique",
    accentColor: "#24527A"
  },
  // 1. ATS & Classique
  {
    id: "L'Exécutif",
    title: "L'Exécutif Standard",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "En-tête centré et police à empattement, pour cadres, banques, conseil et postes de direction.",
    badge: "Populaire",
    accentColor: "#1B3041"
  },
  {
    id: "Le Minimaliste (ATS)",
    title: "Le Minimaliste Pur",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Noir sur blanc, sans aucun trait. Le plus simple à lire, pour une personne comme pour un logiciel.",
    badge: "Sobre",
    accentColor: "#111827"
  },
  {
    id: "L'ATS Bleu",
    title: "L'ATS Bleu",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Grands titres bleus en majuscules, dates à droite. L'allure du CV Word classique.",
    badge: "ATS",
    accentColor: "#0F4761"
  },
  {
    id: "L'Académique & Recherche",
    title: "L'Académique & Recherche",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "La formation passe avant l'expérience. Pour l'enseignement, la recherche et les jeunes diplômés.",
    badge: "Académique",
    accentColor: "#0F766E"
  },

  // 2. Tech & Moderne
  {
    id: "Le Silicon Valley",
    title: "Le Silicon Valley",
    category: "Tech & Moderne",
    categoryKey: "tech",
    description: "Grands titres épais et compétences en tête. Pour les métiers du numérique et les startups.",
    badge: "Tendance",
    accentColor: "#4338CA"
  },
  {
    id: "L'Ingénieur & Industriel",
    title: "L'Ingénieur & Industriel",
    category: "Tech & Moderne",
    categoryKey: "tech",
    description: "Compétences en tête et rubriques bien séparées par un trait. Pour les métiers techniques.",
    badge: "Ingénierie",
    accentColor: "#0369A1"
  },

  // 3. Créatif & Design
  {
    id: "Le Créatif",
    title: "Le Créatif Studio",
    category: "Créatif & Design",
    categoryKey: "creative",
    description: "Métier en très grand et bandeau de couleur. Pour la communication, le marketing et le design.",
    badge: "Design Pro",
    accentColor: "#BE185D"
  },
  {
    id: "L'Élégant Prestige",
    title: "L'Élégant Prestige",
    category: "Créatif & Design",
    categoryKey: "creative",
    description: "Titres centrés dans une police de caractère. Pour le droit, le luxe et l'hôtellerie.",
    badge: "Élégance",
    accentColor: "#881337"
  },

  // 4. Compact & Spécialisé
  {
    id: "Le Condensé 1-Page",
    title: "Le Condensé 1-Page",
    category: "Compact & Spécialisé",
    categoryKey: "compact",
    description: "Texte serré et une ligne par poste. Pour faire tenir un long parcours sur une page.",
    badge: "Compact",
    accentColor: "#1E293B"
  },
  {
    id: "L'International / Expat",
    title: "L'International / Expat",
    category: "Compact & Spécialisé",
    categoryKey: "compact",
    description: "Les langues juste après le profil. Pour les ONG, l'expatriation et les postes bilingues.",
    badge: "Global",
    accentColor: "#0D9488"
  },
  {
    id: "Le Polyvalent Pro-Afrique",
    title: "Le Polyvalent Pro-Afrique",
    category: "Compact & Spécialisé",
    categoryKey: "compact",
    description: "Titres sur bandes claires, faciles à repérer. Convient à tous les métiers.",
    badge: "Polyvalent",
    accentColor: "#1B3041"
  }
]

/**
 * Aperçu de chaque modèle (dossier public/templates). Augmenter « ?v= » quand les images changent :
 * sinon les navigateurs gardent les anciennes pendant un jour.
 */
export const TEMPLATE_PREVIEWS = {
  "L'Européen": '/templates/cv_europeen.jpg?v=2',
  "L'Exécutif": '/templates/cv_executive.jpg?v=2',
  'Le Minimaliste (ATS)': '/templates/cv_minimalist.jpg?v=2',
  "L'ATS Bleu": '/templates/cv_atsbleu.jpg?v=2',
  "L'Académique & Recherche": '/templates/cv_academic.jpg?v=2',
  'Le Silicon Valley': '/templates/cv_silicon.jpg?v=2',
  "L'Ingénieur & Industriel": '/templates/cv_engineer.jpg?v=2',
  'Le Créatif': '/templates/cv_creative.jpg?v=2',
  "L'Élégant Prestige": '/templates/cv_prestige.jpg?v=2',
  'Le Condensé 1-Page': '/templates/cv_compact.jpg?v=2',
  "L'International / Expat": '/templates/cv_international.jpg?v=2',
  'Le Polyvalent Pro-Afrique': '/templates/cv_proafrique.jpg?v=2'
}

export const TEMPLATE_CATEGORIES = ['ATS & Classique', 'Tech & Moderne', 'Créatif & Design', 'Compact & Spécialisé']

/**
 * Catalogue avec les réglages appliqués : modèles masqués retirés (sauf `keep`, le modèle déjà choisi,
 * ou tous gardés avec `includeHidden` pour l'Administration),
 * nom et badge remplacés, ordre par position puis ordre du code.
 */
export function applyTemplateSettings(catalog, settings = [], { keep, includeHidden = false } = {}) {
  const byId = new Map(settings.map((setting) => [setting.template_id, setting]))
  return catalog
    .map((template, index) => {
      const setting = byId.get(template.id) || {}
      return {
        ...template,
        title: setting.title || template.title,
        badge: setting.badge ?? template.badge,
        hidden: Boolean(setting.hidden),
        order: Number.isInteger(setting.position) ? setting.position : 1000 + index
      }
    })
    .filter((template) => includeHidden || !template.hidden || template.id === keep)
    .sort((a, b) => a.order - b.order)
}
