import { getSupabase } from '../models/supabaseClient'
import { stopPush } from './pushController'

/**
 * Efface toutes les données du compte connecté : CV (partagés compris), lettre, candidatures, emails, discussions, appareils à prévenir et images.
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

  // Discussions de l'espace recrutement (effacées pour les deux) ; les CV partagés partent avec `cvs`.
  const chats = await supabase.from('conversations').delete().or(`seeker_id.eq.${userId},candidate_id.eq.${userId}`)
  if (chats.error) throw new Error(`Suppression (conversations) : ${chats.error.message}`)
  const blocks = await supabase.from('chat_blocks').delete().eq('blocker_id', userId)
  if (blocks.error) throw new Error(`Suppression (chat_blocks) : ${blocks.error.message}`)

  await stopPush()
  for (const table of ['push_subscriptions', 'auto_sends', 'auto_reports', 'auto_settings', 'application_emails', 'applications', 'cover_letters', 'cvs']) {
    const { error } = await supabase.from(table).delete().eq('user_id', userId)
    if (error) throw new Error(`Suppression (${table}) : ${error.message}`)
  }
}
