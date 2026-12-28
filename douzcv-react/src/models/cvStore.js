import { create } from 'zustand'

// Les données vivent uniquement dans le compte Supabase de l'utilisateur connecté.
// On efface les anciennes copies locales laissées par les versions précédentes.
if (typeof window !== 'undefined') {
  // Toute clé douzCv laissée dans le navigateur (anciennes versions) est supprimée.
  for (const storage of [window.localStorage, window.sessionStorage]) {
    Object.keys(storage).filter((key) => key.toLowerCase().startsWith('douzcv')).forEach((key) => storage.removeItem(key))
  }
}

const defaultState = {
  guestUser: {
    name: '',
    title: '',
    email: '',
    avatar: ''
  },
  personalInfo: {
    firstName: '',
    lastName: '',
    title: '',
    email: '',
    phone: '',
    location: '',
    avatar: '',
    // Chemin de la photo dans le Storage Supabase (avatar contient une URL signée temporaire)
    avatarPath: '',
    summary: ''
  },
  experiences: [],
  education: [],
  skills: [],
  languages: [],
  applications: [],
  // Candidatures supprimées ici, à supprimer aussi sur le serveur à la prochaine sauvegarde.
  // On ne supprime jamais « tout ce qui manque » : un autre onglet ou appareil a pu en ajouter.
  deletedApplicationIds: [],
  // CV de « Mes CV » choisi pour l'espace Candidatures : { cvId, name, title, template, selectedAt }
  // (null = espace verrouillé)
  applicationCv: null,
  // CV de « Mes CV » en cours de modification dans l'éditeur (null = nouveau CV)
  editingSavedCvId: null,

  // Customization settings
  selectedTemplate: "L'Exécutif",
  accentColor: '#1B3041',
  fontFamily: 'Poppins',
  zoomLevel: 1,
  spacing: 'normal',
  showPageBreaks: true,
  lastSavedAt: new Date().toISOString(),
  coverLetter: {
    letterTemplateId: '',
    jobTitle: '',
    companyName: '',
    jobReference: '',
    jobDescription: '',
    place: '',
    letterDate: '',
    recipientName: '',
    recipientAddress: '',
    subject: '',
    salutation: '',
    body: '',
    closing: '',
    signatureName: '',
    signatureImage: '',
    signatureImagePath: ''
  }
}

// Éditeur vide : contenu et lettre. Le design (modèle, couleur, police, densité) n'en fait pas partie.
const emptyDraft = () => ({
  personalInfo: { ...defaultState.personalInfo },
  experiences: [],
  education: [],
  skills: [],
  languages: [],
  coverLetter: { ...defaultState.coverLetter },
  editingSavedCvId: null,
  lastSavedAt: new Date().toISOString()
})

/**
 * Y a-t-il déjà un CV dans l'éditeur ? Le nom et l'e-mail ne comptent pas (préremplis à la création du compte),
 * ni le résumé vide que l'éditeur de texte écrit « <p></p> ».
 */
export const hasCvData = ({ personalInfo, experiences, education, skills, languages }) =>
  [personalInfo.title, personalInfo.phone, personalInfo.location, personalInfo.avatar, personalInfo.summary?.replace(/<[^>]*>/g, '')].some((value) => value?.trim()) ||
  [experiences, education, skills, languages].some((list) => list.length > 0)

export const useCVStore = create(
    (set) => ({
      ...defaultState,

      // Guest User Account
      setGuestUser: (user) => {
        const parts = (user.name || '').trim().split(/\s+/)
        const firstName = parts[0] || ''
        const lastName = parts.slice(1).join(' ') || ''
        set((state) => ({
          guestUser: {
            ...state.guestUser,
            ...user
          },
          personalInfo: {
            ...state.personalInfo,
            firstName: firstName || state.personalInfo.firstName,
            lastName: lastName || state.personalInfo.lastName,
            title: user.title || state.personalInfo.title,
            email: user.email || state.personalInfo.email,
            avatar: user.avatar || state.personalInfo.avatar
          },
          lastSavedAt: new Date().toISOString()
        }))
      },

      // Settings
      setSelectedTemplate: (templateId) => set({ selectedTemplate: templateId, lastSavedAt: new Date().toISOString() }),
      setAccentColor: (color) => set({ accentColor: color, lastSavedAt: new Date().toISOString() }),
      setFontFamily: (font) => set({ fontFamily: font, lastSavedAt: new Date().toISOString() }),
      setZoomLevel: (zoom) => set({ zoomLevel: Math.max(0.5, Math.min(1.4, zoom)) }),
      setSpacing: (spacing) => set({ spacing, lastSavedAt: new Date().toISOString() }),

      // Personal Info
      updatePersonalInfo: (field, value) => set((state) => ({
        personalInfo: { ...state.personalInfo, [field]: value },
        lastSavedAt: new Date().toISOString()
      })),

      // Import d'un CV : son contenu remplace celui de l'éditeur (sinon deux CV se mélangeraient).
      // La photo est conservée ; un champ d'identité absent du fichier garde sa valeur actuelle.
      mergeImportedCV: (data) => set((state) => {
        const personalInfo = Object.fromEntries(
          Object.entries(data.personalInfo || {}).filter(([key, value]) => value !== '' && value != null && key !== 'avatar' && key !== 'avatarPath')
        )
        return {
          personalInfo: { ...state.personalInfo, summary: '', ...personalInfo },
          experiences: Array.isArray(data.experiences) ? data.experiences : [],
          education: Array.isArray(data.education) ? data.education : [],
          skills: Array.isArray(data.skills) ? [...new Set(data.skills)] : [],
          languages: Array.isArray(data.languages) ? data.languages : [],
          lastSavedAt: new Date().toISOString()
        }
      }),

      applyJobSuggestions: (suggestions) => set((state) => ({
        personalInfo: {
          ...state.personalInfo,
          ...((suggestions.title || suggestions.suggestedTitle) ? { title: suggestions.title || suggestions.suggestedTitle } : {}),
          ...((suggestions.summary || suggestions.suggestedSummary) ? { summary: suggestions.summary || suggestions.suggestedSummary } : {})
        },
        skills: (suggestions.skills || suggestions.suggestedSkills)?.length
          ? [...new Set(suggestions.skills || suggestions.suggestedSkills)]
          : state.skills,
        experiences: state.experiences.map((experience, index) => {
          const rewrite = suggestions.experienceRewrites?.find((item) => item.index === index)
          return rewrite?.text ? { ...experience, description: rewrite.text } : experience
        }),
        lastSavedAt: new Date().toISOString()
      })),

      // CV des candidatures : résumé d'un CV de « Mes CV » (écrit en base par savedCvController).
      setApplicationCv: (applicationCv) => set({ applicationCv }),

      clearApplicationCv: () => set({ applicationCv: null }),

      // Après « Enregistrer dans Mes CV » : l'éditeur repart vide (contenu et lettre),
      // le design (modèle, couleur, police, densité) est conservé pour le CV suivant.
      clearDraftContent: () => set(emptyDraft()),

      // « Vider le CV » : la photo et la signature sont encore sur le serveur. Leur chemin reste sans image,
      // et la prochaine sauvegarde supprime les fichiers (syncImages) ; jamais ceux d'un CV de Mes CV (/cv-…).
      eraseDraft: () => set((state) => {
        const draft = emptyDraft()
        const own = (path) => (path && !path.includes('/cv-') ? path : '')
        draft.personalInfo.avatarPath = own(state.personalInfo.avatarPath)
        draft.coverLetter.signatureImagePath = own(state.coverLetter?.signatureImagePath)
        return draft
      }),

      // « Modifier » depuis Mes CV : le CV enregistré remplace le contenu de l'éditeur.
      loadIntoDraft: ({ content = {}, design = {}, coverLetter = {}, savedCvId }) => set({
        personalInfo: { ...defaultState.personalInfo, ...(content.personalInfo || {}) },
        experiences: content.experiences || [],
        education: content.education || [],
        skills: content.skills || [],
        languages: content.languages || [],
        coverLetter: { ...defaultState.coverLetter, ...coverLetter },
        ...(design.selectedTemplate ? { selectedTemplate: design.selectedTemplate } : {}),
        ...(design.accentColor ? { accentColor: design.accentColor } : {}),
        ...(design.fontFamily ? { fontFamily: design.fontFamily } : {}),
        ...(design.spacing ? { spacing: design.spacing } : {}),
        editingSavedCvId: savedCvId || null,
        lastSavedAt: new Date().toISOString()
      }),

      // Remplace les données locales par celles du compte (chargement depuis Supabase).
      replaceFromCloud: (data) => set((state) => ({
        ...data,
        ...(data.personalInfo ? { personalInfo: { ...defaultState.personalInfo, ...data.personalInfo } } : {}),
        ...(data.coverLetter ? { coverLetter: { ...defaultState.coverLetter, ...data.coverLetter } } : {}),
        ...(data.guestUser ? { guestUser: { ...state.guestUser, ...data.guestUser } } : {})
      })),

      // Vide les données locales (déconnexion : rien ne reste sur un poste partagé).
      resetStore: () => set({ ...defaultState, lastSavedAt: new Date().toISOString() }),

      addApplication: (application) => set((state) => ({
        applications: [{
          id: crypto.randomUUID(),
          status: 'interested',
          createdAt: new Date().toISOString(),
          publishedAt: new Date().toISOString().slice(0, 10),
          ...application
        }, ...state.applications],
        lastSavedAt: new Date().toISOString()
      })),

      updateApplication: (id, patch) => set((state) => ({
        applications: state.applications.map((application) => application.id === id
          ? { ...application, ...patch, updatedAt: new Date().toISOString() }
          : application),
        lastSavedAt: new Date().toISOString()
      })),

      removeApplication: (id) => set((state) => ({
        applications: state.applications.filter((application) => application.id !== id),
        deletedApplicationIds: [...state.deletedApplicationIds, id],
        lastSavedAt: new Date().toISOString()
      })),

      // Suppressions confirmées par le serveur : on les retire de la liste d'attente.
      clearDeletedApplications: (ids) => set((state) => ({
        deletedApplicationIds: state.deletedApplicationIds.filter((id) => !ids.includes(id))
      })),

      // Experiences CRUD
      addExperience: () => set((state) => ({
        experiences: [
          ...state.experiences,
          {
            id: Date.now(),
            title: '',
            company: '',
            startDate: '',
            endDate: '',
            description: ''
          }
        ],
        lastSavedAt: new Date().toISOString()
      })),

      updateExperience: (id, field, value) => set((state) => ({
        experiences: state.experiences.map((exp) => 
          exp.id === id ? { ...exp, [field]: value } : exp
        ),
        lastSavedAt: new Date().toISOString()
      })),

      removeExperience: (id) => set((state) => ({
        experiences: state.experiences.filter((exp) => exp.id !== id),
        lastSavedAt: new Date().toISOString()
      })),

      // Education CRUD
      addEducation: () => set((state) => ({
        education: [
          ...state.education,
          {
            id: Date.now(),
            degree: '',
            school: '',
            startDate: '',
            endDate: '',
            description: ''
          }
        ],
        lastSavedAt: new Date().toISOString()
      })),

      updateEducation: (id, field, value) => set((state) => ({
        education: state.education.map((edu) => 
          edu.id === id ? { ...edu, [field]: value } : edu
        ),
        lastSavedAt: new Date().toISOString()
      })),

      removeEducation: (id) => set((state) => ({
        education: state.education.filter((edu) => edu.id !== id),
        lastSavedAt: new Date().toISOString()
      })),

      // Skills CRUD
      addSkill: (skillName) => set((state) => {
        if (!skillName || state.skills.includes(skillName.trim())) return state
        return { 
          skills: [...state.skills, skillName.trim()],
          lastSavedAt: new Date().toISOString()
        }
      }),

      removeSkill: (skillToRemove) => set((state) => ({
        skills: state.skills.filter((s) => s !== skillToRemove),
        lastSavedAt: new Date().toISOString()
      })),

      // Languages CRUD
      addLanguage: () => set((state) => ({
        languages: [
          ...state.languages,
          {
            id: Date.now(),
            name: '',
            level: ''
          }
        ],
        lastSavedAt: new Date().toISOString()
      })),

      updateLanguage: (id, field, value) => set((state) => ({
        languages: state.languages.map((lang) => 
          lang.id === id ? { ...lang, [field]: value } : lang
        ),
        lastSavedAt: new Date().toISOString()
      })),

      removeLanguage: (id) => set((state) => ({
        languages: state.languages.filter((lang) => lang.id !== id),
        lastSavedAt: new Date().toISOString()
      })),

      updateCoverLetter: (field, value) => set((state) => ({
        coverLetter: {
          ...(state.coverLetter || defaultState.coverLetter),
          [field]: value
        },
        lastSavedAt: new Date().toISOString()
      })),

      setCoverLetterBody: (body) => set((state) => ({
        coverLetter: {
          ...(state.coverLetter || defaultState.coverLetter),
          body
        },
        lastSavedAt: new Date().toISOString()
      })),

      mergeCoverLetter: (partial) => set((state) => ({
        coverLetter: {
          ...(state.coverLetter || defaultState.coverLetter),
          ...partial
        },
        lastSavedAt: new Date().toISOString()
      }))
    })
)
