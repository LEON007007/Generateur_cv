/**
 * Catalogue des modèles de CV (la mise en page de chacun est dans views/components/templates/).
 * Les réglages de l'Administration (table Supabase template_settings) peuvent masquer un modèle,
 * changer son ordre, son nom affiché ou son badge, sans toucher au code.
 */
export const TEMPLATE_CATALOG = [
  // Nouveau modèle, affiché en premier
  {
    id: "L'Européen",
    title: "L'Européen",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Deux colonnes nettes : dates alignées à gauche, compétences et langues sur le côté. Clair pour le recruteur comme pour les ATS.",
    badge: "Nouveau",
    accentColor: "#24527A"
  },
  // 1. ATS & Classique
  {
    id: "L'Exécutif",
    title: "L'Exécutif Standard",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Classique et rigoureux, parfait pour cadres supérieurs, banques, conseil et postes de direction.",
    badge: "Populaire",
    accentColor: "#1B3041"
  },
  {
    id: "Le Minimaliste (ATS)",
    title: "Le Minimaliste Pur",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Structure 100% linéaire et épurée. Taux de lecture et de succès maximal auprès des robots ATS.",
    badge: "100% ATS",
    accentColor: "#334155"
  },
  {
    id: "L'ATS Bleu",
    title: "L'ATS Bleu",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Une seule colonne aux grands titres bleus, pensée pour passer les logiciels de recrutement sans perdre en élégance.",
    badge: "ATS",
    accentColor: "#0F4761"
  },
  {
    id: "L'Académique & Recherche",
    title: "L'Académique & Recherche",
    category: "ATS & Classique",
    categoryKey: "ats",
    description: "Mise en avant du cursus universitaire, des publications et des travaux d'enseignement.",
    badge: "Académique",
    accentColor: "#0F766E"
  },

  // 2. Tech & Moderne
  {
    id: "Le Silicon Valley",
    title: "Le Silicon Valley",
    category: "Tech & Moderne",
    categoryKey: "tech",
    description: "Style startup moderne avec encadrés visuels et hiérarchie par compétences clés.",
    badge: "Tendance",
    accentColor: "#4338CA"
  },
  {
    id: "L'Ingénieur & Industriel",
    title: "L'Ingénieur & Industriel",
    category: "Tech & Moderne",
    categoryKey: "tech",
    description: "Mise en page rigoureuse orientée métriques, livrables chiffrés et gestion de projets.",
    badge: "Ingénierie",
    accentColor: "#0369A1"
  },

  // 3. Créatif & Design
  {
    id: "Le Créatif",
    title: "Le Créatif Studio",
    category: "Créatif & Design",
    categoryKey: "creative",
    description: "Barre latérale colorée percutante, idéal pour designers, marketing, communication et freelances.",
    badge: "Design Pro",
    accentColor: "#BE185D"
  },
  {
    id: "L'Élégant Prestige",
    title: "L'Élégant Prestige",
    category: "Créatif & Design",
    categoryKey: "creative",
    description: "Typographie de prestige avec séparateurs dorés/bordeaux, adapté aux profils luxe et droit.",
    badge: "Élégance",
    accentColor: "#881337"
  },

  // 4. Compact & Spécialisé
  {
    id: "Le Condensé 1-Page",
    title: "Le Condensé 1-Page",
    category: "Compact & Spécialisé",
    categoryKey: "compact",
    description: "Haute densité d'information. Idéal pour faire tenir 15 ans d'expérience sans dépasser 1 page.",
    badge: "Compact",
    accentColor: "#1E293B"
  },
  {
    id: "L'International / Expat",
    title: "L'International / Expat",
    category: "Compact & Spécialisé",
    categoryKey: "compact",
    description: "Matrice de langues mise en avant, fuseaux horaires et mobilité internationale.",
    badge: "Global",
    accentColor: "#0D9488"
  },
  {
    id: "Le Polyvalent Pro-Afrique",
    title: "Le Polyvalent Pro-Afrique",
    category: "Compact & Spécialisé",
    categoryKey: "compact",
    description: "Standards francophones et internationaux avec références et compétences institutionnelles.",
    badge: "Polyvalent",
    accentColor: "#1B3041"
  }
]

/** Aperçu de chaque modèle (dossier public/templates). */
export const TEMPLATE_PREVIEWS = {
  "L'Européen": '/templates/cv_europeen.webp',
  "L'Exécutif": '/templates/cv_executive.webp',
  'Le Minimaliste (ATS)': '/templates/cv_minimalist.webp',
  "L'ATS Bleu": '/templates/cv_atsbleu.webp',
  "L'Académique & Recherche": '/templates/cv_academic.webp',
  'Le Silicon Valley': '/templates/cv_silicon.webp',
  "L'Ingénieur & Industriel": '/templates/cv_engineer.webp',
  'Le Créatif': '/templates/cv_creative.webp',
  "L'Élégant Prestige": '/templates/cv_prestige.webp',
  'Le Condensé 1-Page': '/templates/cv_compact.webp',
  "L'International / Expat": '/templates/cv_international.webp',
  'Le Polyvalent Pro-Afrique': '/templates/cv_proafrique.webp'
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
