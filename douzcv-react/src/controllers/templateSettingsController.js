import { useEffect, useState } from 'react'
import { getSupabase } from '../models/supabaseClient'
import { TEMPLATE_CATALOG, applyTemplateSettings } from '../models/templateCatalog'

// Réglages lus une fois par visite ; sans réseau ou sans Supabase, le catalogue du code s'affiche tel quel.
let settingsPromise = null
export function loadTemplateSettings() {
  if (!settingsPromise) {
    const client = getSupabase()
    settingsPromise = client
      ? client.from('template_settings').select('template_id,hidden,position,title,badge').then(({ data }) => data || [], () => [])
      : Promise.resolve([])
  }
  return settingsPromise
}

/** Modèles à proposer, réglages de l'Administration appliqués. `keep` : modèle déjà choisi, gardé même s'il est masqué. */
export function useTemplateCatalog({ keep } = {}) {
  const [settings, setSettings] = useState([])
  useEffect(() => {
    let alive = true
    loadTemplateSettings().then((rows) => { if (alive) setSettings(rows) })
    return () => { alive = false }
  }, [])
  return applyTemplateSettings(TEMPLATE_CATALOG, settings, { keep })
}
