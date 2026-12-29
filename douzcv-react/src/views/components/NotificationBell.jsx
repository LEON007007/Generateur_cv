import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUser } from '@clerk/react'
import { Bell, X } from 'lucide-react'
import { getSupabase } from '../../models/supabaseClient'
import { buildInbox, sendMessages } from '../../models/notifications'
import { readReport } from '../../models/morningReport'
import { useAutoSends } from '../../models/autoSendStore'
import { useChats, usePolling } from '../../models/chatStore'
import { ago } from '../../models/recruit'
import { BrandStamp } from './BrandLogo'
import { refreshAutomation } from '../../controllers/autoCvController'
import { listMorningReports } from '../../controllers/matinController'
import '../styles/notifications.css'

const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Cloche : candidatures à valider, messages reçus dans Recrutement (jusqu'à leur ouverture) et messages de l'équipe. */
export default function NotificationBell() {
  const { isSignedIn, user } = useUser()
  const [news, setNews] = useState([])
  const [open, setOpen] = useState(false)
  // Pendant que le panneau est ouvert, les messages qui étaient non lus restent mis en avant.
  const [shownSeenAt, setShownSeenAt] = useState(null)
  const wrapRef = useRef(null)
  const seenAt = user?.unsafeMetadata?.notificationsVuesLe

  const { sends, reviews, load: loadSends } = useAutoSends()
  const rows = [...news, ...sendMessages(sends)]
  const load = useCallback(() => {
    const client = getSupabase()
    if (!client) return
    loadSends().catch((error) => console.warn('[matin]', error.message))
    // Messages de l'équipe et derniers rapports du matin.
    Promise.all([
      client.from('notifications').select('id,user_id,title,body,created_at').order('created_at', { ascending: false }).limit(50),
      listMorningReports(7).catch(() => [])
    ]).then(([{ data }, reports]) => { if (data) setNews([...data, ...reports]) }, () => {})
  }, [loadSends])

  // Messages reçus : vérifiés souvent dans l'espace recrutement, chaque minute ailleurs.
  const { pathname, search } = useLocation()
  const inRecruit = pathname.startsWith('/recrutement')
  const { chats, load: loadChats } = useChats()
  // Un message part chaque heure : la cloche le dit même si la page reste ouverte.
  usePolling(useCallback(() => { if (user?.id) load() }, [user?.id, load]), 300000)
  const checkChats = useCallback(() => { if (user?.id && getSupabase()) loadChats(user.id) }, [user?.id, loadChats])
  usePolling(checkChats, inRecruit ? 20000 : 60000)

  // À l'ouverture et à chaque retour dans l'application (une fois par heure au plus) : la visite est notée,
  // car les candidatures automatiques s'arrêtent après 48 h sans visite (voir autoCvController).
  const userId = user?.id
  useEffect(() => {
    if (!userId || !getSupabase()) return undefined
    let noted = 0
    const visit = () => {
      if (document.hidden || Date.now() - noted < 3600000) return
      noted = Date.now()
      refreshAutomation(userId).catch((error) => { noted = 0; console.warn('[matin]', error.message) })
    }
    visit()
    document.addEventListener('visibilitychange', visit)
    window.addEventListener('focus', visit)
    return () => {
      document.removeEventListener('visibilitychange', visit)
      window.removeEventListener('focus', visit)
    }
  }, [userId])

  useEffect(() => {
    if (!isSignedIn) return undefined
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

  const show = () => {
    setShownSeenAt(seenAt)
    setOpen(true)
    if (buildInbox({ rows, createdAt: user.createdAt, seenAt }).some((message) => message.unread)) {
      user.update({ unsafeMetadata: { ...user.unsafeMetadata, notificationsVuesLe: new Date().toISOString() } })
        .catch((error) => console.warn('[notifications] Enregistrement de la lecture impossible :', error?.message))
    }
  }

  // Notification d'un message de l'équipe, touchée sur le téléphone (?notifications=1) : la cloche s'ouvre dessus.
  const navigate = useNavigate()
  const asked = Boolean(user && news.length) && new URLSearchParams(search).has('notifications')
  useEffect(() => {
    if (!asked) return
    navigate(pathname, { replace: true })
    show()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une ouverture par notification touchée
  }, [asked])

  if (!isSignedIn || !user) return null

  const inbox = buildInbox({ rows, createdAt: user.createdAt, seenAt: open ? shownSeenAt : seenAt })
  const unreadChats = chats?.filter((chat) => chat.unread) || []
  const unreadInbox = buildInbox({ rows, createdAt: user.createdAt, seenAt }).filter((message) => message.unread).length
  const unread = unreadInbox + unreadChats.length + reviews.length

  return (
    <div className="notif" ref={wrapRef}>
      <button
        type="button"
        className={`notif-bell relief${unread ? ' has-unread relief--yellow' : ''}`}
        onClick={() => (open ? setOpen(false) : show())}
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
            {reviews.map((send) => (
              <li key={send.id} className="is-unread is-chat">
                <strong><Link to="/candidatures?onglet=matin" onClick={() => setOpen(false)}>Une candidature attend votre accord</Link></strong>
                <p>{[send.offer.title, send.offer.company].filter(Boolean).join(', ')}. Le message est prêt.</p>
                <time dateTime={send.created_at}>{ago(send.created_at)}. Touchez pour valider</time>
              </li>
            ))}
            {unreadChats.map((chat) => (
              <li key={chat.id} className="is-unread is-chat">
                <strong><Link to={`/recrutement/messages/${chat.id}`} onClick={() => setOpen(false)}>{chat.name} vous a écrit</Link></strong>
                <p>Pour : {chat.subject}{'\n'}« {chat.preview}{chat.preview.length >= 160 ? '…' : ''} »</p>
                <time dateTime={chat.at}>{ago(chat.at)}. Touchez pour répondre</time>
              </li>
            ))}
            {inbox.map((message) => (
              <li key={message.id} className={`is-team${message.unread ? ' is-unread' : ''}`}>
                <BrandStamp size={40} />
                <div>
                  <span className="notif-from">{message.isSend ? 'Envoi automatique' : message.day ? 'Rapport du matin' : 'Admin douzCv'}</span>
                  <strong>{message.isSend ? <Link to="/candidatures?onglet=matin" onClick={() => setOpen(false)}>{message.title}</Link> : message.title}</strong>
                  <p>{message.day ? readReport(message).notes.join('\n\n') : message.body}</p>
                  <time dateTime={message.created_at}>{when.format(new Date(message.created_at))}</time>
                </div>
              </li>
            ))}
          </ul>
          <p className="notif-foot">Messages envoyés pour vous, candidatures à valider, messages reçus dans Recrutement, messages de l’admin douzCv et rapports du matin.</p>
        </div>
      )}
    </div>
  )
}
