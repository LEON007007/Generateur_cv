// Textes d'aide des champs du CV : affichés dans les champs vides de l'éditeur
// ET, en gris, à leur place dans l'aperçu du modèle, jusqu'à ce que l'utilisateur les remplisse.
export const CV_PLACEHOLDERS = {
  firstName: 'Prénom',
  lastName: 'Nom',
  title: 'Titre professionnel',
  email: 'Adresse e-mail',
  phone: 'Téléphone',
  location: 'Ville, pays',
  summary: 'Présentez brièvement vos compétences clés et votre parcours…',
  experience: {
    title: 'Intitulé du poste',
    company: 'Entreprise',
    startDate: 'Début',
    endDate: 'Fin',
    description: 'Détaillez vos missions et réalisations principales…'
  },
  education: {
    degree: 'Diplôme',
    school: 'École / Université',
    startDate: 'Début',
    endDate: 'Fin'
  },
  skills: ['Compétence 1', 'Compétence 2', 'Compétence 3'],
  language: { name: 'Langue', level: 'Niveau' }
}
