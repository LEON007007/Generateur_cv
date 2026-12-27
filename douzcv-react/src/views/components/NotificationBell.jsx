import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useUser } from '@clerk/react'
import { Bell, X } from 'lucide-react'
import { getSupabase } from '../../models/supabaseClient'
import { buildInbox } from '../../models/notifications'
import { refreshAutomation } from '../../controllers/autoCvController'
import { listMorningReports } from '../../controllers/matinController'
import '../styles/notifications.css'

const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Cloche des messages de l'équipe (lecture seule), à côté du profil. */
export default function NotificationBell() {
  const { isSignedIn, user } = useUser()
  const [rows, setRows] = useState([])
  const [open, setOpen] = useState(false)
  // Pendant que le panneau est ouvert, les messages qui étaient non lus restent mis en avant.
  const [shownSeenAt, setShownSeenAt] = useState(null)
  const wrapRef = useRef(null)
  const seenAt = user?.unsafeMetadata?.notificationsVuesLe

  const load = useCallback(() => {
    const client = getSupabase()
    if (!client) return
    // Messages de l'équipe et derniers rapports du matin.
    Promise.all([
      client.from('notifications').select('id,user_id,title,body,created_at').order('created_at', { ascending: false }).limit(50),
      listMorningReports(7).catch(() => [])
    ]).then(([{ data }, reports]) => { if (data) setRows([...data, ...reports]) }, () => {})
  }, [])

  // Une fois par visite : candidatures automatiques tenues à jour (voir autoCvController).
  const userId = user?.id
  useEffect(() => {
    if (userId && getSupabase()) refreshAutomation(userId).catch((error) => console.warn('[matin]', error.message))
  }, [userId])

  useEffect(() => {
    if (!isSignedIn) return undefined
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [isSignedIn, load])

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !wrapRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close) }
  }, [open])

  if (!isSignedIn || !user) return null

  const inbox = buildInbox({ rows, createdAt: user.createdAt, seenAt: open ? shownSeenAt : seenAt })
  const unread = buildInbox({ rows, createdAt: user.createdAt, seenAt }).filter((message) => message.unread).length

  const toggle = () => {
    if (open) return setOpen(false)
    setShownSeenAt(seenAt)
    setOpen(true)
    if (unread) {
      user.update({ unsafeMetadata: { ...user.unsafeMetadata, notificationsVuesLe: new Date().toISOString() } })
        .catch((error) => console.warn('[notifications] Enregistrement de la lecture impossible :', error?.message))
    }
  }

  return (
    <div className="notif" ref={wrapRef}>
      <button
        type="button"
        className={`notif-bell${unread ? ' has-unread' : ''}`}
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread ? `Notifications : ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}
        title="Notifications"
      >
        <Bell size={17} aria-hidden="true" />
        {unread > 0 && <span className="notif-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <strong>Notifications</strong>
            <button type="button" className="notif-close" onClick={() => setOpen(false)} aria-label="Fermer les notifications"><X size={18} /></button>
          </div>
          <ul className="notif-list">
            {inbox.map((message) => (
              <li key={message.id} className={message.unread ? 'is-unread' : ''}>
                <strong>{message.title}</strong>
                <p>{message.body}</p>
                <time dateTime={message.created_at}>{when.format(new Date(message.created_at))}</time>
              </li>
            ))}
          </ul>
          <p className="notif-foot">Messages de l’équipe DouzCv et rapports du matin. Pas de réponse possible ici.</p>
        </div>
      )}
    </div>
  )
}
