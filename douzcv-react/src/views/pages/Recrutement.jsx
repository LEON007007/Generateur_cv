import React, { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useParams } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { ArrowLeft, EyeOff, Files, Loader2, MessageCircle, UserRound, Users } from 'lucide-react'
import { listMySharedCvs, unshareCv } from '../../controllers/recruitController'
import { askRemoval } from '../../models/confirmStore'
import { useChats } from '../../models/chatStore'
import { ago } from '../../models/recruit'
import BrandLogo from '../components/BrandLogo'
import NotificationBell from '../components/NotificationBell'
import RecruitChat from '../components/RecruitChat'
import RecruitProfile, { Avatar } from '../components/RecruitProfile'
import RecruitSearch, { EMPTY_SEARCH } from '../components/RecruitSearch'

const TABS = [
  { to: '/recrutement', end: true, label: 'Profils', icon: Users },
  { to: '/recrutement/messages', label: 'Messages', icon: MessageCircle },
  { to: '/recrutement/mon-profil', label: 'Mon profil', icon: UserRound }
]

function Tabs({ className, size }) {
  const unread = useChats((state) => state.chats?.filter((chat) => chat.unread).length || 0)
  return (
    <nav className={className} aria-label="Espace recrutement">
      {TABS.map(({ to, end, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'is-active' : '')}>
          <span className="rec-tab-icon"><Icon size={size} aria-hidden="true" /></span>
          {label}
          {label === 'Messages' && unread > 0 && <i aria-label={`${unread} non lu${unread > 1 ? 's' : ''}`}>{unread}</i>}
        </NavLink>
      ))}
    </nav>
  )
}

function ChatList({ activeId }) {
  const { chats, error } = useChats()
  if (chats === null) return error ? <p className="app-field-error" role="alert">{error}</p> : <p className="rec-loading" role="status"><Loader2 size={18} className="spin-animate" /> Chargement…</p>
  if (!chats.length) return <p className="rec-none">Aucune discussion pour l’instant. Cherchez un profil, puis touchez « Écrire ».</p>
  return (
    <ul className="rec-chats">
      {chats.map((chat) => (
        <li key={chat.id}>
          <Link to={`/recrutement/messages/${chat.id}`} className={`${chat.unread ? 'is-unread' : ''}${chat.id === activeId ? ' is-active' : ''}`} aria-current={chat.id === activeId ? 'true' : undefined}>
            <Avatar name={chat.name} small />
            <span className="rec-chats-text">
              <strong>{chat.name}</strong>
              <span>{chat.mine ? 'Vous : ' : ''}{chat.preview || 'Aucun message'}</span>
              <small>{ago(chat.at)}</small>
            </span>
            {chat.unread && <span className="rec-dot"><span className="sr-only">Non lu</span></span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Messages({ me }) {
  const { id } = useParams()
  const chats = useChats((state) => state.chats)
  const chat = chats?.find((item) => item.id === id)
  return (
    <div className={`rec-messages${id ? ' has-chat' : ''}`}>
      <section className="rec-box rec-side"><h1>Mes discussions</h1><ChatList activeId={id} /></section>
      <div className="rec-box rec-messages-main">
        {chat
          ? <RecruitChat key={chat.id} chat={chat} me={me} />
          : <p className="rec-none">{id && chats ? 'Cette discussion n’existe plus.' : 'Choisissez une discussion.'} {id && chats && <Link to="/recrutement/messages">Voir mes discussions</Link>}</p>}
      </div>
    </div>
  )
}

/** Ce que les autres membres voient de moi. */
function MyProfile() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setError('')
    listMySharedCvs().then(setRows, (loadError) => { setError(loadError.message); setRows((list) => list || []) })
  }, [])
  useEffect(() => { load() }, [load])
  const remove = async (row) => {
    setError('')
    try {
      await unshareCv(row.id)
      setRows((list) => list.filter((item) => item.id !== row.id))
    } catch (removeError) {
      setError(removeError.message)
    }
  }
  return (
    <div className="rec-mine">
      <h1>Mon profil</h1>
      <p className="rec-lede">Voici ce que les autres membres voient de vous.</p>
      {error && <p className="mycv-error" role="alert">{error}</p>}
      {rows === null && <p className="rec-loading" role="status"><Loader2 size={18} className="spin-animate" /> Chargement…</p>}
      {rows?.length === 0 && !error && (
        <section className="mycv-empty">
          <UserRound size={38} aria-hidden="true" />
          <h2>Personne ne peut encore vous trouver</h2>
          <p>Choisissez un CV dans « Mes CV », puis touchez « Envoyer vers Recrutement ».</p>
          <Link to="/mes-cv" className="app-btn app-btn--primary"><Files size={17} aria-hidden="true" /> Ouvrir Mes CV</Link>
        </section>
      )}
      {rows?.map((row) => (
        <RecruitProfile
          key={row.id}
          row={row}
          reason="Ce CV est visible par les membres connectés."
          actions={(
            <>
              <Link to="/mes-cv?partie=recrutement" className="app-btn"><Files size={17} aria-hidden="true" /> Mes CV</Link>
              <button type="button" className="app-btn" onClick={() => askRemoval('Retirer ce CV de Recrutement ?', () => remove(row), { text: 'Les autres membres ne verront plus ce CV. Il reste dans « Mes CV ».', label: 'Retirer' })}><EyeOff size={17} aria-hidden="true" /> Retirer</button>
            </>
          )}
        />
      ))}
    </div>
  )
}

export default function Recrutement({ help }) {
  const { userId } = useAuth()
  const [search, setSearch] = useState(EMPTY_SEARCH)
  return (
    <div className="rec">
      <header className="rec-top">
        <Link to="/recrutement" className="rec-brand" aria-label="Recrutement, accueil">
          <BrandLogo size={38} variant="dark" />
          <span className="rec-tag">Recrutement</span>
        </Link>
        <Tabs className="rec-nav" size={17} />
        <Link to="/modeles" className="rec-back" aria-label="Retour à douzCv"><ArrowLeft size={16} aria-hidden="true" /> <span>Retour à </span>douzCv</Link>
        {help}
        <NotificationBell />
      </header>
      <div className="rec-body">
        <Routes>
          <Route
            index
            element={(
              <div className="rec-columns">
                <RecruitSearch search={search} setSearch={setSearch} me={userId} />
                <aside className="rec-box rec-side"><h2>Mes discussions</h2><ChatList /></aside>
              </div>
            )}
          />
          <Route path="messages" element={<Messages me={userId} />} />
          <Route path="messages/:id" element={<Messages me={userId} />} />
          <Route path="mon-profil" element={<MyProfile />} />
        </Routes>
      </div>
      <Tabs className="rec-bar" size={20} />
    </div>
  )
}
