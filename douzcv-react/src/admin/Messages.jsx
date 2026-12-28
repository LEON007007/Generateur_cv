import React, { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BellRing, Loader2, Megaphone, Search, Send, Trash2 } from 'lucide-react'
import { adminDataAction } from '../controllers/adminController'
import AppDialog from '../views/components/AppDialog'
import { Avatar, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, displayName, useAdminData } from './shared'

// Un envoi à plusieurs personnes crée une ligne par personne : on les regroupe pour l'affichage.
function groupSent(messages) {
  const groups = new Map()
  for (const message of messages) {
    const key = `${message.created_at}|${message.title}|${message.body}`
    if (!groups.has(key)) groups.set(key, { ...message, ids: [], userIds: [] })
    const group = groups.get(key)
    group.ids.push(message.id)
    group.userIds.push(message.user_id)
  }
  return [...groups.values()]
}

export default function Messages() {
  const { data, loading, error, reload } = useAdminData('messages')
  const [params] = useSearchParams()
  const preset = params.get('a')
  const [mode, setMode] = useState(preset ? 'some' : 'all')
  const [picked, setPicked] = useState(() => new Set(preset ? [preset] : []))
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)

  const users = useMemo(() => data?.users || [], [data])
  const names = useMemo(() => new Map(users.map((user) => [user.id, displayName(user)])), [users])
  const shownUsers = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return users.filter((user) => !needle || `${user.name} ${user.email}`.toLowerCase().includes(needle))
  }, [users, query])
  const sent = useMemo(() => groupSent(data?.messages || []), [data])
  const reachable = useMemo(() => new Set(data?.reachable), [data])
  const willReach = mode === 'all' ? reachable.size : [...picked].filter((id) => reachable.has(id)).length

  const toggle = (id) => setPicked((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const recipientsText = (userIds) => (userIds[0] === null
    ? 'Tous les utilisateurs'
    : userIds.length === 1 ? names.get(userIds[0]) || 'Un utilisateur' : `${userIds.length} utilisateurs`)

  const canSend = title.trim() && body.trim() && (mode === 'all' || picked.size > 0) && !sending

  const send = async (event) => {
    event.preventDefault()
    if (!canSend) return
    setSending(true)
    setNotice('')
    try {
      const to = mode === 'all' ? 'all' : [...picked]
      const { reached } = await adminDataAction({ action: 'sendMessage', to, title, body })
      setNotice(`Message envoyé à ${mode === 'all' ? 'tous les utilisateurs' : recipientsText([...picked])}. ${reached ? `Notification reçue par ${reached} personne${reached > 1 ? 's' : ''}.` : 'Aucune notification sur téléphone.'}`)
      setTitle('')
      setBody('')
      reload()
    } catch (sendError) {
      setNotice(sendError.message)
    } finally {
      setSending(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await adminDataAction({ action: 'deleteMessage', messageIds: pending.ids })
      setNotice(`Message « ${pending.title} » supprimé.`)
      setPending(null)
      reload()
    } catch (removeError) {
      setNotice(removeError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Messages" lede="Les messages arrivent dans la cloche à côté du profil, et sur le téléphone de ceux qui ont accepté les notifications. Ils se lisent, sans réponse possible.">
        <RefreshButton onClick={reload} loading={loading} />
      </PageHeader>
      {notice && <p className="adm-notice" role="status">{notice}</p>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-grid">
          <Panel title="Nouveau message" className="adm-span-2">
            <form className="adm-compose" onSubmit={send}>
              <div className="adm-segments" role="radiogroup" aria-label="Destinataires">
                <button type="button" role="radio" aria-checked={mode === 'all'} className={mode === 'all' ? 'is-active' : ''} onClick={() => setMode('all')}>
                  Tous les utilisateurs <span>{users.length}</span>
                </button>
                <button type="button" role="radio" aria-checked={mode === 'some'} className={mode === 'some' ? 'is-active' : ''} onClick={() => setMode('some')}>
                  Choisir <span>{picked.size}</span>
                </button>
              </div>

              {mode === 'some' && (
                <fieldset className="adm-pick">
                  <legend className="sr-only">Choisir les destinataires</legend>
                  <label className="adm-search">
                    <Search size={16} aria-hidden="true" />
                    <span className="sr-only">Rechercher un utilisateur</span>
                    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom ou e-mail" />
                  </label>
                  <ul className="adm-pick-list">
                    {shownUsers.map((user) => (
                      <li key={user.id}>
                        <label>
                          <input type="checkbox" checked={picked.has(user.id)} onChange={() => toggle(user.id)} aria-label={displayName(user)} />
                          <Avatar user={user} size={28} />
                          <span><strong>{displayName(user)}</strong>{user.name && <small>{user.email}</small>}</span>
                          {reachable.has(user.id) && <BellRing size={15} className="adm-pick-bell" role="img" aria-label="Notifications acceptées" />}
                        </label>
                      </li>
                    ))}
                    {!shownUsers.length && <li className="adm-muted adm-empty-line">Aucun utilisateur ne correspond.</li>}
                  </ul>
                </fieldset>
              )}

              <label className="adm-field">
                <span>Titre</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="Ex. : Nouveau modèle de CV disponible" />
              </label>
              <label className="adm-field">
                <span>Message</span>
                <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={5} required placeholder="Écrivez votre message…" />
                <small className="adm-muted">{body.length} / 2000</small>
              </label>
              <p className="adm-reach"><BellRing size={16} aria-hidden="true" /> {willReach ? `Dont ${willReach} personne${willReach > 1 ? 's' : ''} avec une notification sur téléphone ou ordinateur.` : 'Aucun de ces destinataires n’a accepté les notifications : message dans la cloche seulement.'}</p>
              <div className="adm-page-actions">
                <button type="submit" className="app-btn app-btn--primary" disabled={!canSend}>
                  {sending ? <Loader2 size={16} className="spin-animate" /> : <Send size={16} />}
                  {mode === 'all' ? 'Envoyer à tous' : `Envoyer à ${picked.size || '…'} personne${picked.size > 1 ? 's' : ''}`}
                </button>
              </div>
            </form>
          </Panel>

          <Panel title="Messages envoyés" className="adm-feed-panel">
            {sent.length ? (
              <ul className="adm-sent">
                {sent.map((message) => (
                  <li key={message.ids[0]}>
                    <div className="adm-sent-head">
                      <strong>{message.title}</strong>
                      <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setPending(message)} title="Supprimer le message">
                        <Trash2 size={15} aria-hidden="true" /><span className="sr-only">Supprimer le message {message.title}</span>
                      </button>
                    </div>
                    <p>{message.body}</p>
                    <small className="adm-muted">
                      {message.userIds[0] === null && <Megaphone size={13} aria-hidden="true" />} {recipientsText(message.userIds)} · <Since at={message.created_at} />
                    </small>
                  </li>
                ))}
              </ul>
            ) : <p className="adm-muted adm-empty-line">Aucun message envoyé pour l’instant. Chaque utilisateur reçoit déjà un message de bienvenue automatique.</p>}
          </Panel>
        </div>
      )}
      {pending && (
        <AppDialog
          title="Supprimer ce message ?"
          description="Il disparaît de la cloche de tous ses destinataires, même de ceux qui l’ont déjà lu."
          onClose={() => setPending(null)}
          busy={busy}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPending(null)} disabled={busy}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={remove} disabled={busy}>
                {busy ? <Loader2 size={16} className="spin-animate" /> : <Trash2 size={16} />} Supprimer
              </button>
            </>
          )}
        >
          <p className="adm-muted">{pending.title} · {recipientsText(pending.userIds)}</p>
        </AppDialog>
      )}
    </>
  )
}
