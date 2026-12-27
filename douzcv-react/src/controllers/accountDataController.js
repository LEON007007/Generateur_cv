import { getSupabase } from '../models/supabaseClient'

/**
 * Efface toutes les données du compte connecté : CV, lettre, candidatures, emails et images.
 * Le profil (identité Clerk) est conservé ; un CV vide est recréé au rechargement.
 */
export async function deleteAllMyData(userId) {
  const supabase = getSupabase()

  for (const bucket of ['avatars', 'signatures', 'auto-cv']) {
    const { data: files } = await supabase.storage.from(bucket).list(userId)
    if (files?.length) {
      const { error } = await supabase.storage.from(bucket).remove(files.map((file) => `${userId}/${file.name}`))
      if (error) throw new Error(`Suppression des images : ${error.message}`)
    }
  }

  for (const table of ['auto_sends', 'auto_reports', 'auto_settings', 'application_emails', 'applications', 'cover_letters', 'cvs']) {
    const { error } = await supabase.from(table).delete().eq('user_id', userId)
    if (error) throw new Error(`Suppression (${table}) : ${error.message}`)
  }
}
