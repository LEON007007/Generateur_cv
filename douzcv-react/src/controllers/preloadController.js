import { preloadAll } from '../models/preloader'
import { loadGuideVoices, warmUpGuide } from '../models/guideSounds'
import { POSES } from '../models/guideTours'
import { TEMPLATE_PREVIEWS } from '../models/templateCatalog'
import { useCVStore } from '../models/cvStore'
import { fetchJobOffers } from './jobSearchController'
import { listSavedCvs } from './savedCvController'
import { loadTemplateSettings } from './templateSettingsController'

// Mode « économie de données » du téléphone : seul l'essentiel est chargé à l'avance.
const savesData = () => Boolean(navigator.connection?.saveData)

// Le jeu et les images de la page d'accueil ne sont pas préchargés : ils ne servent pas dans l'application.
const guideTasks = () => [
  () => loadGuideVoices().then((voices) => warmUpGuide({ voiceKeys: Object.keys(voices) })),
  ...Object.values(POSES).flatMap(({ src, talk }) => [src, talk]).filter(Boolean).map((src) => () => warmUpGuide({ images: [src] }))
]
const fontTasks = () => ['16px Anton', '16px "Special Elite"', '16px Inter', '700 16px Inter'].map((font) => () => document.fonts.load(font))
const templateTasks = () => Object.values(TEMPLATE_PREVIEWS).map((src) => () => {
  const image = new Image()
  image.fetchPriority = 'low' // après les données du compte
  image.src = src
  return image.decode()
})

/** Fichiers communs à tous : guide (voix, images), polices, aperçus et réglages des modèles. */
export const preloadAssets = (onProgress) => preloadAll([
  ...guideTasks(), ...fontTasks(), loadTemplateSettings, ...(savesData() ? [] : templateTasks())
], onProgress)

/** Données du compte connecté : « Mes CV » d'abord ; les offres (plus lentes) arrivent sans faire attendre. */
export function preloadAccountData() {
  if (useCVStore.getState().applicationCv && !savesData()) fetchJobOffers({ days: 7 }).catch(() => {})
  return listSavedCvs().catch(() => {})
}

/** Outils lourds (lecture de PDF et de Word), chargés une fois l'application affichée. */
export function preloadTools() {
  if (savesData()) return
  import('pdfjs-dist').catch(() => {})
  import('mammoth/mammoth.browser').catch(() => {})
}
