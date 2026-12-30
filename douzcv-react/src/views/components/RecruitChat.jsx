import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Ban, Flag, Loader2, Lock, Send, Trash2 } from 'lucide-react'
import { blockChat, listBlocked, listMessages, markChatRead, reportChat, sendMessage, unblock } from '../../controllers/recruitController'
import { unsendMessage } from '../../controllers/pushController'
import { useChats, usePolling } from '../../models/chatStore'
import AppDialog from './AppDialog'
import { Avatar } from './RecruitProfile'

const REFRESH_MS = 20000
const time = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Une discussion ouverte (texte seulement). */
export default function RecruitChat({ chat, me }) {
  const { id, name, otherId } = chat
  const loadChats = useChats((state) => state.load)
  const [messages, setMessages] = useState(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [dialog, setDialog] = useState('') // '' | 'block' | 'report'
  const [reason, setReason] = useState('')
  const [leaving, setLeaving] = useState(null) // message que la personne veut supprimer
  const [removing, setRemoving] = useState(false)
  const lastSeen = useRef(0)
  const listRef = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const rows = await listMessages(id)
      setMessages(rows)
      setError('')
      const last = rows.at(-1)?.id || 0
      if (last === lastSeen.current) return
      await markChatRead(id)
      lastSeen.current = last
      await loadChats(me)
    } catch (loadError) {
      setError(loadError.message)
    }
  }, [id, me, loadChats])
  usePolling(refresh, REFRESH_MS)

  useEffect(() => { listBlocked().then((ids) => setBlocked(ids.includes(otherId)), () => {}) }, [otherId])

  // Le dernier message reste visible, à l'ouverture comme à l'arrivée d'un nouveau.
  const lastId = messages?.at(-1)?.id
  useEffect(() => { listRef.current?.scrollTo(0, listRef.current.scrollHeight) }, [lastId])

  const send = async (event) => {
    event?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setError('')
    try {
      await sendMessage(id, body)
      setDraft('')
      await refresh()
    } catch (sendError) {
      setError(sendError.message) // le texte reste dans le champ
    } finally {
      setSending(false)
    }
  }

  const remove = async () => {
    setRemoving(true)
    setError('')
    try {
      await unsendMessage(id, leaving.id)
      setMessages((rows) => rows.filter((row) => row.id !== leaving.id))
      await loadChats(me)
    } catch (removeError) {
      setError(removeError.message)
    } finally {
      setRemoving(false)
      setLeaving(null)
    }
  }

  const act = async (action, isBlocked, message) => {
    setDialog('')
    setError('')
    try {
      await action()
      setBlocked(isBlocked)
      setNotice(message)
    } catch (actionError) {
      setError(actionError.message)
    }
  }

  return (
    <section className="rec-chat" aria-labelledby="rec-chat-name">
      <header className="rec-chat-head">
        <Link to="/recrutement/messages" className="rec-chat-back" aria-label="Retour aux discussions"><ArrowLeft size={21} /></Link>
        <Avatar name={name} small />
        <div>
          <h2 id="rec-chat-name">{name}</h2>
          <p>{chat.subject}</p>
        </div>
      </header>

      <div className="rec-chat-list" ref={listRef} tabIndex={0} role="log" aria-label={`Messages avec ${name}`}>
        <p className="rec-lock"><Lock size={14} aria-hidden="true" /> Les autres membres ne peuvent pas la lire</p>
        {messages === null && !error && <p className="rec-loading" role="status"><Loader2 size={18} className="spin-animate" /> Chargement…</p>}
        {messages?.map((message) => (
          <div key={message.id} className={`rec-bubble${message.sender_id === me ? ' is-mine' : ''}`}>
            <span className="sr-only">{message.sender_id === me ? 'Vous' : name} : </span>
            <span translate="no">{message.body}</span>
            <time dateTime={message.created_at}>{time.format(new Date(message.created_at))}</time>
            {message.sender_id === me && <button type="button" onClick={() => setLeaving(message)} aria-label="Supprimer ce message" title="Supprimer"><Trash2 size={15} aria-hidden="true" /></button>}
          </div>
        ))}
      </div>

      {error && <p className="rec-chat-note is-error" role="alert">{error}</p>}
      {notice && <p className="rec-chat-note" role="status">{notice}</p>}

      <div className="rec-chat-safety">
        {blocked
          ? <button type="button" onClick={() => act(() => unblock(otherId), false, `Vous pouvez de nouveau échanger avec ${name}.`)}><Ban size={15} aria-hidden="true" /> Débloquer</button>
          : <button type="button" onClick={() => setDialog('block')}><Ban size={15} aria-hidden="true" /> Bloquer</button>}
        <button type="button" onClick={() => setDialog('report')}><Flag size={15} aria-hidden="true" /> Signaler</button>
      </div>

      {blocked ? (
        <p className="rec-chat-note">Vous avez bloqué cette personne : aucun message ne peut passer entre vous.</p>
      ) : (
        <form className="rec-chat-form" onSubmit={send}>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Ordinateur : Entrée envoie, Maj+Entrée va à la ligne. Téléphone : Entrée va à la ligne.
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) send(event)
            }}
            rows={1}
            maxLength={2000}
            placeholder="Écrire un message…"
            aria-label="Votre message"
          />
          <button type="submit" disabled={!draft.trim() || sending} aria-label="Envoyer"><Send size={19} aria-hidden="true" /></button>
        </form>
      )}

      {leaving && (
        <AppDialog
          size="sheet"
          title="Supprimer ce message ?"
          description={`Il disparaîtra pour vous et pour ${name}.`}
          onClose={() => setLeaving(null)}
          busy={removing}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setLeaving(null)} disabled={removing}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={remove} disabled={removing}>{removing ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Supprimer</button>
            </>
          )}
        >
          <p className="rec-bubble is-mine" translate="no">{leaving.body}</p>
        </AppDialog>
      )}
      {dialog === 'block' && (
        <AppDialog
          size="sheet"
          title={`Bloquer ${name} ?`}
          description="Vous ne pourrez plus vous écrire, et vous ne verrez plus vos profils l’un l’autre. Vous pourrez débloquer cette personne ici."
          onClose={() => setDialog('')}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setDialog('')}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={() => act(() => blockChat(id), true, `${name} ne peut plus vous écrire.`)}><Ban size={16} aria-hidden="true" /> Bloquer</button>
            </>
          )}
        />
      )}
      {dialog === 'report' && (
        <AppDialog
          size="sheet"
          title={`Signaler ${name} ?`}
          description="L’équipe douzCv recevra votre explication et une copie des 50 derniers messages. Cette personne sera aussi bloquée."
          onClose={() => setDialog('')}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setDialog('')}>Annuler</button>
              <button
                type="button"
                className="app-btn app-btn--danger"
                disabled={!reason.trim()}
                onClick={() => act(() => reportChat(id, reason.trim()), true, 'Merci, votre signalement est transmis à l’équipe douzCv.')}
              >
                <Flag size={16} aria-hidden="true" /> Signaler
              </button>
            </>
          )}
        >
          <label className="app-field">
            Que s’est-il passé ?
            <textarea value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="Exemple : cette personne me demande de l’argent pour un emploi." />
          </label>
        </AppDialog>
      )}
    </section>
  )
}
