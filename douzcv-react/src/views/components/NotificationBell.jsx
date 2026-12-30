import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUser } from '@clerk/react'
import { ArrowRight, Bell, Trash2, X } from 'lucide-react'
import { getSupabase } from '../../models/supabaseClient'
import { buildInbox, isRemoved, removeAll, removeOne, reportMessages, sendMessages, splitLinks } from '../../models/notifications'
import { readReport } from '../../models/morningReport'
import { useAutoSends } from '../../models/autoSendStore'
import { useChats, usePolling } from '../../models/chatStore'
import { ago } from '../../models/recruit'
import { BrandStamp } from './BrandLogo'
import { refreshAutomation } from '../../controllers/autoCvController'
import { listMorningReports } from '../../controllers/matinController'
import '../styles/notifications.css'

const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

// Message de l'équipe : les adresses web se touchent ; celles de douzCv s'ouvrent dans l'application.
function LinkedText({ text, onOpen }) {
  return splitLinks(text).map((part, index) => {
    if (!part.url) return part.text
    const { origin } = window.location
    return part.url.startsWith(`${origin}/`)
      ? <Link key={index} to={part.url.slice(origin.length)} onClick={onOpen}>{part.text}</Link>
      : <a key={index} href={part.url} target="_blank" rel="noopener noreferrer">{part.text}</a>
  })
}

/** Cloche : candidatures à valider, messages reçus dans Recrutement et messages de l'équipe. Une fois vus, ils la quittent. */
export default function NotificationBell() {
  const { user } = useUser()
  return user ? <AccountBell key={user.id} user={user} /> : null
}

function AccountBell({ user }) {
  const [news, setNews] = useState([])
  const [open, setOpen] = useState(false)
  // Pendant que le panneau est ouvert, les messages qui étaient non lus restent mis en avant.
  const [shownSeenAt, setShownSeenAt] = useState(null)
  const wrapRef = useRef(null)
  const closeRef = useRef(null) // `close` du dernier affichage, pour les écouteurs de la page
  const [confirming, setConfirming] = useState(false) // « Tout vider » demande confirmation
  const [failed, setFailed] = useState(false)
  // Ce qui est enregistré dans le compte, avec les changements faits ici, affichés sans attendre la réponse.
  const [changes, setChanges] = useState({})
  const { notificationsVuesLe: seenAt, notificationsRetirees: removed } = { ...user.unsafeMetadata, ...changes }
  const save = (values) => {
    setChanges((current) => ({ ...current, ...values }))
    return user.update({ unsafeMetadata: { ...user.unsafeMetadata, ...changes, ...values } })
  }

  const { sends, reviews: allReviews, load: loadSends } = useAutoSends()
  const rows = [...news, ...sendMessages(sends)]
  const load = useCallback(() => {
    const client = getSupabase()
    if (!client) return
    loadSends().catch((error) => console.warn('[matin]', error.message))
    // Messages de l'équipe et derniers rapports du matin.
    Promise.all([
      client.from('notifications').select('id,user_id,title,body,created_at').order('created_at', { ascending: false }).limit(50),
      listMorningReports(7).catch(() => [])
    ]).then(([{ data }, reports]) => { if (data) setNews([...data, ...reportMessages(reports)]) }, () => {})
  }, [loadSends])

  // Messages reçus : vérifiés souvent dans l'espace recrutement, chaque minute ailleurs.
  const { pathname, search } = useLocation()
  const inRecruit = pathname.startsWith('/recrutement')
  const { chats, load: loadChats } = useChats()
  // Un message part chaque heure : la cloche le dit même si la page reste ouverte.
  usePolling(load, 300000)
  const userId = user.id
  const checkChats = useCallback(() => { if (getSupabase()) loadChats(userId) }, [userId, loadChats])
  usePolling(checkChats, inRecruit ? 20000 : 60000)

  // À l'ouverture et à chaque retour dans l'application (une fois par heure au plus) : la visite est notée,
  // car les candidatures automatiques s'arrêtent après 48 h sans visite (voir autoCvController).
  useEffect(() => {
    if (!getSupabase()) return undefined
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
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !wrapRef.current?.contains(event.target)) closeRef.current()
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close) }
  }, [open])

  const show = () => {
    setShownSeenAt(seenAt)
    setOpen(true)
    setConfirming(false)
    setFailed(false)
    if (buildInbox({ rows, createdAt: user.createdAt, seenAt, removed }).some((message) => message.unread)) {
      save({ notificationsVuesLe: new Date().toISOString() })
        .catch((error) => console.warn('[notifications] Enregistrement de la lecture impossible :', error?.message))
    }
  }

  // Notification d'un message de l'équipe, touchée sur le téléphone (?notifications=1) : la cloche s'ouvre dessus.
  const navigate = useNavigate()
  const asked = Boolean(news.length) && new URLSearchParams(search).has('notifications')
  useEffect(() => {
    if (!asked) return
    navigate(pathname, { replace: true })
    show()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une ouverture par notification touchée
  }, [asked])

  const inbox = buildInbox({ rows, createdAt: user.createdAt, seenAt: open ? shownSeenAt : seenAt, removed })
  // Retirer l'une de celles-ci ne touche que la cloche : le message reste non lu dans Recrutement, la candidature reste à valider.
  const reviews = allReviews.map((send) => ({ ...send, notice: { id: `accord-${send.id}`, created_at: send.created_at } })).filter(({ notice }) => !isRemoved(notice, removed))
  const unreadChats = (chats || []).filter((chat) => chat.unread)
    .map((chat) => ({ ...chat, notice: { id: `chat-${chat.id}-${Date.parse(chat.at)}`, created_at: chat.at } })).filter(({ notice }) => !isRemoved(notice, removed))
  const shown = [...[...reviews, ...unreadChats].map(({ notice }) => notice), ...inbox]
  const unreadInbox = buildInbox({ rows, createdAt: user.createdAt, seenAt, removed }).filter((message) => message.unread).length
  const unread = unreadInbox + unreadChats.length + reviews.length

  // Une notification de plus : la cloche sonne fort (une nouvelle clé relance l'animation), puis se calme.
  const [rings, setRings] = useState(0)
  const before = useRef(0)
  useEffect(() => {
    if (unread > before.current) setRings((count) => count + 1)
    before.current = unread
  }, [unread])

  const remove = (next) => {
    setConfirming(false)
    setFailed(false)
    save({ notificationsRetirees: next }).catch((error) => {
      console.warn('[notifications] Suppression impossible :', error?.message)
      setChanges(({ notificationsVuesLe }) => (notificationsVuesLe ? { notificationsVuesLe } : {}))
      setFailed(true)
    })
  }
  // Refermée, la cloche se vide : ce qui a été montré ne compte plus. Les candidatures et les messages restent dans leurs pages.
  const close = () => {
    setOpen(false)
    if (shown.length) save({ notificationsRetirees: removeAll(removed, shown) }).catch((error) => console.warn('[notifications] Vidage impossible :', error?.message))
  }
  useEffect(() => { closeRef.current = close })
  const removeButton = (notice) => (
    <button type="button" className="notif-remove" onClick={() => remove(removeOne(removed, notice))} aria-label="Supprimer cette notification" title="Supprimer"><Trash2 size={16} aria-hidden="true" /></button>
  )

  return (
    <div className="notif" ref={wrapRef}>
      <button
        type="button"
        className={`notif-bell relief${unread ? ' has-unread relief--yellow' : ''}`}
        onClick={() => (open ? close() : show())}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread ? `Notifications : ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}
        title="Notifications"
      >
        <span key={rings} className="notif-ring"><Bell size={17} aria-hidden="true" /></span>
        {unread > 0 && <span className="notif-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <strong>Notifications</strong>
            {shown.length > 0 && !confirming && <button type="button" className="notif-clear" onClick={() => setConfirming(true)}><Trash2 size={15} aria-hidden="true" /> Tout vider</button>}
            <button type="button" className="notif-close" onClick={close} aria-label="Fermer les notifications"><X size={18} /></button>
          </div>
          {confirming && (
            <div className="notif-confirm" role="group" aria-label="Vider toutes les notifications ?">
              <p>Vider toutes les notifications ?</p>
              <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => setConfirming(false)}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger app-btn--sm" autoFocus onClick={() => remove(removeAll(removed, shown))}>Vider</button>
            </div>
          )}
          {failed && <p className="notif-failed" role="alert">La suppression n’a pas marché. Vérifiez votre connexion et réessayez.</p>}
          {!shown.length && <p className="notif-empty">Aucune notification. Les prochaines arriveront ici.</p>}
          <ul className="notif-list">
            {reviews.map((send) => (
              <li key={send.id} className="is-unread is-chat">
                <strong><Link to="/candidatures?onglet=matin" onClick={close}>Une candidature attend votre accord</Link></strong>
                <p>{[send.offer.title, send.offer.company].filter(Boolean).join(', ')}. Le message est prêt.</p>
                <time dateTime={send.created_at}>{ago(send.created_at)}. Touchez pour valider</time>
                {removeButton(send.notice)}
              </li>
            ))}
            {unreadChats.map((chat) => (
              <li key={chat.id} className="is-unread is-chat">
                <strong><Link to={`/recrutement/messages/${chat.id}`} onClick={close}>{chat.name} vous a écrit</Link></strong>
                <p>Pour : {chat.subject}{'\n'}« {chat.preview}{chat.preview.length >= 160 ? '…' : ''} »</p>
                <time dateTime={chat.at}>{ago(chat.at)}. Touchez pour répondre</time>
                {removeButton(chat.notice)}
              </li>
            ))}
            {inbox.map((message) => (
              <li key={message.id} className={`is-team${message.unread ? ' is-unread' : ''}`}>
                <BrandStamp size={40} />
                <div>
                  <span className="notif-from">{message.isSend ? 'Envoi automatique' : message.day ? 'Rapport du matin' : 'Admin douzCv'}</span>
                  <strong>{message.title}</strong>
                  <p>{message.day ? readReport(message).notes.join('\n\n') : message.links ? message.body : <LinkedText text={message.body} onOpen={close} />}</p>
                  {message.links && (
                    <div className="notif-links">
                      {message.links.map(({ to, label }) => <Link key={to} to={to} onClick={close}>{label} <ArrowRight size={15} aria-hidden="true" /></Link>)}
                    </div>
                  )}
                  <time dateTime={message.created_at}>{when.format(new Date(message.created_at))}</time>
                </div>
                {removeButton(message)}
              </li>
            ))}
          </ul>
          <p className="notif-foot">Messages envoyés pour vous, candidatures à valider, messages reçus dans Recrutement, messages de l’admin douzCv et rapports du matin.</p>
        </div>
      )}
    </div>
  )
}
