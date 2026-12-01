/**
 * Listes de choix de l'éditeur de CV : suggestions proposées pendant la saisie (le texte libre
 * reste toujours possible) et compétences à cocher selon le métier.
 */

export const JOB_TITLES = [
  'Comptable', 'Assistant comptable', 'Chef comptable', 'Contrôleur de gestion', 'Auditeur', 'Analyste financier',
  'Caissier', 'Commercial', 'Chargé de clientèle', 'Responsable commercial', 'Téléconseiller', 'Vendeur',
  'Assistant administratif', 'Secrétaire de direction', 'Office manager', 'Réceptionniste',
  'Chargé des ressources humaines', 'Responsable RH', 'Gestionnaire de paie',
  'Développeur web', 'Développeur mobile', 'Développeur full stack', 'Data analyst', 'Technicien informatique',
  'Administrateur réseau', 'Chef de projet', 'Chef de projet digital',
  'Community manager', 'Chargé de communication', 'Responsable marketing', 'Graphiste', 'Infographiste',
  'Logisticien', 'Magasinier', 'Responsable des achats', 'Chauffeur', 'Chauffeur livreur',
  'Infirmier', 'Aide-soignant', 'Pharmacien', 'Enseignant', 'Formateur',
  'Ingénieur génie civil', 'Technicien de maintenance', 'Électricien', 'Juriste', 'Agronome',
  'Coiffeur', 'Esthéticienne', 'Cuisinier', 'Serveur', 'Agent de sécurité'
]

export const DEGREES = [
  'CEP', 'BEPC', 'CAP', 'Probatoire', 'Baccalauréat', 'GCE O Level', 'GCE A Level', 'BTS', 'HND', 'DUT',
  'Licence', 'Licence professionnelle', 'Bachelor', 'Master', 'Master professionnel', 'MBA',
  'Diplôme d’ingénieur', 'Doctorat', 'Certificat', 'Attestation de formation'
]

export const CITIES = [
  'Douala, Cameroun', 'Yaoundé, Cameroun', 'Bafoussam, Cameroun', 'Garoua, Cameroun', 'Bamenda, Cameroun',
  'Kribi, Cameroun', 'Limbé, Cameroun', 'Buea, Cameroun', 'Ngaoundéré, Cameroun', 'Bertoua, Cameroun',
  'Ebolowa, Cameroun', 'Maroua, Cameroun', 'Abidjan, Côte d’Ivoire', 'Dakar, Sénégal', 'Libreville, Gabon',
  'Lagos, Nigeria', 'Accra, Ghana', 'Kinshasa, RD Congo', 'Paris, France', 'Télétravail'
]

export const LANGUAGES = [
  'Français', 'Anglais', 'Espagnol', 'Allemand', 'Portugais', 'Italien', 'Arabe', 'Chinois (mandarin)',
  'Pidgin English', 'Ewondo', 'Duala', 'Bassa', 'Fulfulde', 'Ghomálá’', 'Bulu', 'Lingala', 'Wolof', 'Swahili', 'Haoussa'
]

export const LANGUAGE_LEVELS = [
  'Langue maternelle', 'Bilingue', 'Courant (C1-C2)', 'Avancé (B2)', 'Intermédiaire (B1)', 'Notions (A1-A2)'
]

// Compétences par famille de métier, repérée par des mots du titre professionnel.
const SKILL_FAMILIES = [
  { keys: ['compta', 'audit', 'financ', 'caiss', 'gestion', 'tresor', 'fiscal'], skills: ['Comptabilité générale', 'Fiscalité', 'Sage Comptabilité', 'Excel avancé', 'Rapprochement bancaire', 'Déclarations fiscales', 'Analyse financière', 'Contrôle de gestion'] },
  { keys: ['commerc', 'vente', 'vendeur', 'client', 'sales', 'teleconseil'], skills: ['Prospection', 'Négociation', 'Relation client', 'Fidélisation', 'Atteinte des objectifs', 'CRM', 'Techniques de vente', 'Suivi des ventes'] },
  { keys: ['develop', 'informat', 'web', 'logiciel', 'data', 'reseau', 'tech'], skills: ['JavaScript', 'React', 'Node.js', 'Python', 'SQL', 'Git', 'API REST', 'HTML / CSS', 'Maintenance informatique', 'Réseaux'] },
  { keys: ['marketing', 'communic', 'community', 'graph', 'digital'], skills: ['Réseaux sociaux', 'Création de contenu', 'Canva', 'Photoshop', 'Stratégie digitale', 'Rédaction web', 'Publicité Facebook', 'Analyse des statistiques'] },
  { keys: ['assistant', 'secret', 'administ', 'office', 'reception'], skills: ['Gestion d’agenda', 'Rédaction de courriers', 'Classement et archivage', 'Accueil', 'Pack Office', 'Organisation de réunions', 'Saisie de données'] },
  { keys: ['ressources', 'rh', 'paie', 'recrut'], skills: ['Recrutement', 'Gestion de la paie', 'Droit du travail', 'Gestion administrative du personnel', 'Formation', 'CNPS'] },
  { keys: ['logist', 'magasin', 'achat', 'stock', 'approvision'], skills: ['Gestion des stocks', 'Inventaire', 'Approvisionnement', 'Négociation fournisseurs', 'Suivi des livraisons', 'Chaîne logistique'] },
  { keys: ['chauffeur', 'livreur', 'conduct', 'taxi'], skills: ['Permis B', 'Permis C', 'Conduite défensive', 'Entretien du véhicule', 'Connaissance de la ville', 'Ponctualité', 'Livraison'] },
  { keys: ['infirm', 'soign', 'sante', 'pharma', 'medic'], skills: ['Soins infirmiers', 'Prise des constantes', 'Gestion des dossiers patients', 'Hygiène hospitalière', 'Premiers secours', 'Éducation thérapeutique'] },
  { keys: ['enseign', 'format', 'professeur'], skills: ['Pédagogie', 'Préparation de cours', 'Gestion de classe', 'Évaluation', 'Animation de formations'] },
  { keys: ['ingenieur', 'technicien', 'maintenance', 'electric', 'genie'], skills: ['AutoCAD', 'Lecture de plans', 'Maintenance préventive', 'Sécurité au travail', 'Gestion de chantier', 'Électricité'] },
  { keys: ['coiff', 'esthet', 'beaute'], skills: ['Coiffure', 'Tresses et tissages', 'Coloration', 'Manucure', 'Pédicure', 'Soins du visage', 'Accueil clientèle'] },
  { keys: ['cuisin', 'serveur', 'restaur', 'hotel'], skills: ['Cuisine africaine', 'Hygiène alimentaire (HACCP)', 'Service en salle', 'Gestion des commandes', 'Travail en équipe'] }
]

export const SOFT_SKILLS = ['Travail en équipe', 'Rigueur', 'Autonomie', 'Communication', 'Gestion du temps', 'Adaptabilité', 'Sens de l’organisation', 'Résolution de problèmes']

const normalize = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Compétences proposées pour ce titre (et ces expériences), sans celles déjà présentes. */
export function suggestSkills({ title = '', experiences = [] }, existing = [], limit = 12) {
  const text = normalize(`${title} ${experiences.map((item) => item.title).join(' ')}`)
  const has = new Set(existing.map(normalize))
  const pool = []
  for (const family of SKILL_FAMILIES) {
    if (family.keys.some((key) => text.includes(key))) pool.push(...family.skills)
  }
  pool.push(...SOFT_SKILLS)
  return [...new Set(pool)].filter((skill) => !has.has(normalize(skill))).slice(0, limit)
}
