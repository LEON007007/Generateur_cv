import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Ban, BellRing, Loader2, LockOpen, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import { adminAction, listAdminUsers } from '../controllers/adminController'
import { PERIOD_FILTERS, SORTS, STATUS_FILTERS, activityLevel, countByStatus, filterAdminUsers } from '../models/adminFilters'
import AppDialog from '../views/components/AppDialog'
import { Avatar, ErrorBox, PageHeader, RefreshButton, Since, displayName, number, useAdminData } from './shared'

const ACTIVITY_LABEL = { hot: 'Actif ces dernières 24 h', warm: 'Actif cette semaine', cold: 'Inactif depuis plus de 7 jours' }

export function StatusPill({ user }) {
  if (user.isAdmin) return <span className="adm-pill adm-pill--admin"><ShieldCheck size={12} aria-hidden="true" /> Admin</span>
  if (user.banned) return <span className="adm-pill adm-pill--banned"><Ban size={12} aria-hidden="true" /> Bloqué</span>
  return <span className="adm-pill">Actif</span>
}

/** Accord pour les notifications : depuis quand et sur quels appareils. */
export function PushPill({ devices = [] }) {
  if (!devices.length) return <span className="adm-muted">Non</span>
  const names = [...new Set(devices.map((item) => item.device || 'Autre appareil'))].join(', ')
  return <span className="adm-pill"><BellRing size={12} aria-hidden="true" /> {names}</span>
}

/** Bloquer / débloquer / supprimer, avec confirmation pour la suppression. Partagé avec la fiche. */
export function useUserActions({ onUpdated, onDeleted }) {
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)

  const run = async (action, user) => {
    setBusyId(user.id)
    setNotice('')
    try {
      const updated = await adminAction(action, user.id)
      if (action === 'delete') {
        onDeleted(user)
        setNotice(`Compte de ${displayName(user)} supprimé.`)
      } else {
        onUpdated(updated)
        setNotice(action === 'ban' ? `${displayName(user)} est bloqué.` : `${displayName(user)} est débloqué.`)
      }
    } catch (error) {
      setNotice(error.message)
    } finally {
      setBusyId('')
    }
  }

  const buttons = (user) => (user.isAdmin ? null : (
    <>
      <button type="button" className="app-btn app-btn--ghost app-btn--sm" disabled={busyId === user.id}
        onClick={(event) => { event.stopPropagation(); run(user.banned ? 'unban' : 'ban', user) }}>
        {busyId === user.id ? <Loader2 size={14} className="spin-animate" aria-hidden="true" />
          : user.banned ? <LockOpen size={14} aria-hidden="true" /> : <Ban size={14} aria-hidden="true" />}
        {user.banned ? 'Débloquer' : 'Bloquer'}
      </button>
      <button type="button" className="adm-icon-btn adm-icon-btn--danger" disabled={busyId === user.id}
        onClick={(event) => { event.stopPropagation(); setPendingDelete(user) }} title="Supprimer le compte">
        <Trash2 size={16} aria-hidden="true" /><span className="sr-only">Supprimer le compte de {displayName(user)}</span>
      </button>
    </>
  ))

  const dialog = pendingDelete && (
    <AppDialog
      title={`Supprimer le compte de ${displayName(pendingDelete)} ?`}
      description="Son compte, ses CV, lettres, candidatures, e-mails envoyés et images seront supprimés. Cette action est irréversible."
      onClose={() => setPendingDelete(null)}
      busy={busyId === pendingDelete.id}
      footer={(
        <>
          <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPendingDelete(null)} disabled={busyId === pendingDelete.id}>Annuler</button>
          <button type="button" className="app-btn app-btn--danger" disabled={busyId === pendingDelete.id}
            onClick={async () => { await run('delete', pendingDelete); setPendingDelete(null) }}>
            {busyId === pendingDelete.id ? <Loader2 size={16} className="spin-animate" /> : <Trash2 size={16} />} Supprimer définitivement
          </button>
        </>
      )}
    >
      <p className="adm-muted">{pendingDelete.email}</p>
    </AppDialog>
  )

  return { buttons, dialog, notice }
}

export default function Users() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('activity')
  const [params] = useSearchParams()
  const [status, setStatus] = useState(params.get('statut') === 'push' ? 'push' : 'all')
  const [period, setPeriod] = useState('any')
  const [list, setList] = useState({ total: 0, users: [], loading: true, error: '' })

  // Seule la dernière demande lancée s'affiche (une réponse plus lente ne l'écrase pas).
  const latestRef = useRef(0)
  const load = useCallback(async ({ offset = 0, search = '', order = 'activity' } = {}) => {
    const requestId = ++latestRef.current
    setList((current) => ({ ...current, loading: true, error: '' }))
    try {
      const page = await listAdminUsers({ offset, query: search, sort: order })
      if (requestId !== latestRef.current) return
      setList((current) => ({ total: page.total, users: offset ? [...current.users, ...page.users] : page.users, loading: false, error: '' }))
    } catch (error) {
      if (requestId !== latestRef.current) return
      setList((current) => ({ ...current, loading: false, error: error.message }))
    }
  }, [])

  // Recherche et tri côté serveur, lancés quand la saisie s'arrête.
  useEffect(() => {
    const timer = window.setTimeout(() => load({ search: query, order: sort }), query ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [query, sort, load])

  // shortcut: statut et période filtrent les inscrits chargés (100 par page) ; filtrer côté Clerk au-delà de quelques centaines.
  // Qui a accepté les notifications : lu à part, la liste reste affichée si cette lecture échoue.
  const push = useAdminData('push')
  const users = useMemo(() => list.users.map((user) => ({ ...user, devices: push.data?.devices.filter((item) => item.user_id === user.id) })), [list.users, push.data])
  const counts = useMemo(() => countByStatus(users), [users])
  const shown = useMemo(() => filterAdminUsers(users, { status, period }), [users, status, period])
  const filtered = status !== 'all' || period !== 'any' || query.trim() !== ''
  const resetFilters = () => { setQuery(''); setStatus('all'); setPeriod('any') }

  const actions = useUserActions({
    onUpdated: (updated) => setList((current) => ({ ...current, users: current.users.map((item) => (item.id === updated.id ? updated : item)) })),
    onDeleted: (user) => setList((current) => ({ ...current, total: current.total - 1, users: current.users.filter((item) => item.id !== user.id) }))
  })

  return (
    <>
      <PageHeader title="Utilisateurs" lede={`${number.format(list.total)} ${list.total > 1 ? 'comptes inscrits' : 'compte inscrit'}. Ouvrez une fiche pour voir ses CV et ses candidatures.`}>
        <RefreshButton onClick={() => { load({ search: query, order: sort }); push.reload() }} loading={list.loading} />
      </PageHeader>

      <div className="adm-segments" role="group" aria-label="Filtrer par statut">
        {STATUS_FILTERS.map((tab) => (
          <button key={tab.id} type="button" aria-pressed={status === tab.id} className={status === tab.id ? 'is-active' : ''} onClick={() => setStatus(tab.id)}>
            {tab.label} <span>{counts[tab.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <section className="adm-panel adm-panel--flush" aria-label="Liste des utilisateurs">
        <div className="adm-toolbar">
          <label className="adm-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher un utilisateur</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom ou e-mail" />
          </label>
          <label className="adm-select">
            <span>Connexion</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              {PERIOD_FILTERS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label className="adm-select">
            <span>Tri</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              {SORTS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          {filtered && <button type="button" className="adm-reset" onClick={resetFilters}><X size={13} aria-hidden="true" /> Effacer les filtres</button>}
        </div>

        {actions.notice && <p className="adm-notice" role="status">{actions.notice}</p>}
        {list.error && <ErrorBox error={list.error} onRetry={() => load({ search: query, order: sort })} />}
        {push.error && <ErrorBox error={`Notifications : ${push.error}`} onRetry={push.reload} />}

        <div className="adm-table-wrap">
          <table className="adm-table" aria-busy={list.loading}>
            <thead>
              <tr>
                <th scope="col">Utilisateur</th>
                <th scope="col">Inscription</th>
                <th scope="col">Dernière connexion</th>
                <th scope="col">Dernière activité</th>
                <th scope="col">Notifications</th>
                <th scope="col">Statut</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((user) => {
                const level = activityLevel(user.lastActiveAt)
                return (
                  <tr key={user.id} className={user.banned ? 'is-banned' : ''} onClick={() => navigate(`/utilisateurs/${user.id}`)}>
                    <td data-label="Utilisateur">
                      <span className="adm-user-cell">
                        <span className="adm-avatar-wrap">
                          <Avatar user={user} />
                          <i className={`adm-dot adm-dot--${level}`} title={ACTIVITY_LABEL[level]} />
                        </span>
                        <span>
                          <button type="button" className="adm-user-name" onClick={(event) => { event.stopPropagation(); navigate(`/utilisateurs/${user.id}`) }}>
                            {user.name || 'Sans nom'}
                          </button>
                          <small>{user.email}</small>
                        </span>
                      </span>
                    </td>
                    <td data-label="Inscription"><Since at={user.createdAt} /></td>
                    <td data-label="Connexion"><Since at={user.lastSignInAt} /></td>
                    <td data-label="Activité"><Since at={user.lastActiveAt} empty="Aucune" /></td>
                    <td data-label="Notifications">{push.data ? <PushPill devices={user.devices} /> : <span className="adm-muted">…</span>}</td>
                    <td data-label="Statut"><StatusPill user={user} /></td>
                    <td className="adm-row-actions">{actions.buttons(user)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {!list.loading && !list.error && !shown.length && (
          <div className="adm-state">
            <span>{filtered ? 'Aucun utilisateur ne correspond à ces filtres.' : 'Aucun inscrit pour le moment.'}</span>
            {filtered && <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={resetFilters}>Effacer les filtres</button>}
          </div>
        )}
        {list.loading && <p className="adm-state"><Loader2 size={16} className="spin-animate" aria-hidden="true" /> Chargement…</p>}
        {!list.loading && list.users.length < list.total && (
          <button type="button" className="app-btn app-btn--ghost adm-more" onClick={() => load({ offset: list.users.length, search: query, order: sort })}>
            Charger plus ({list.total - list.users.length} restants)
          </button>
        )}
      </section>
      {actions.dialog}
    </>
  )
}
