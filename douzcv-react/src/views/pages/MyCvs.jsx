import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { BadgeCheck, Copy, Eye, EyeOff, FilePlus2, Files, FileText, Loader2, Lock, Mail, PencilLine, Phone, RefreshCw, Send, Trash2, Type, UserRound, Users } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import {
  clearApplicationCvInCloud, deleteSavedCv, draftHasContent, duplicateSavedCv, listSavedCvs, openSavedCvInDraft,
  renameSavedCv, setApplicationCvInCloud
} from '../../controllers/savedCvController'
import { listMySharedCvs, shareCv, unshareCv } from '../../controllers/recruitController'
import { publicRowToCv } from '../../models/recruit'
import CvThumbnail from '../components/CvThumbnail'
import AppDialog from '../components/AppDialog'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

// Le CV privé a-t-il été modifié depuis le partage de sa copie ?
const isOutdated = (savedCv, shared) => Date.parse(savedCv.updatedAt) > Date.parse(shared.updated_at)

function CvCard({ savedCv, shared, busy, flash, onEdit, onDuplicate, onRename, onDelete, onUseForApplications, onShare, onUpdateShared }) {
  const [isRenaming, setIsRenaming] = useState(false)
  const [title, setTitle] = useState(savedCv.title)
  const info = savedCv.cv.personalInfo

  return (
    <article className={`mycv-card${savedCv.isApplicationCv ? ' is-application-cv' : ''}${flash ? ' is-flash' : ''}`} aria-labelledby={`cv-${savedCv.id}`}>
      <button type="button" className="mycv-thumb" onClick={() => onEdit(savedCv)} aria-label={`Modifier ${savedCv.title}`} disabled={busy}>
        <CvThumbnail cv={savedCv.cv} />
        {savedCv.isApplicationCv && (
          <span className="mycv-badge"><BadgeCheck size={14} aria-hidden="true" /> CV des candidatures</span>
        )}
      </button>

      <div className="mycv-card-body">
        {isRenaming ? (
          <form
            className="mycv-rename"
            onSubmit={async (event) => {
              event.preventDefault()
              if (await onRename(savedCv, title)) setIsRenaming(false)
            }}
          >
            <input autoFocus value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} aria-label="Nouveau nom du CV" />
            <button type="submit" className="app-btn app-btn--primary app-btn--sm" disabled={busy}>OK</button>
            <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => { setTitle(savedCv.title); setIsRenaming(false) }}>Annuler</button>
          </form>
        ) : (
          <h2 id={`cv-${savedCv.id}`} className="mycv-title">{savedCv.title}</h2>
        )}
        <p className="mycv-meta">
          {[`${info.firstName || ''} ${info.lastName || ''}`.trim(), info.title].filter(Boolean).join(' · ') || 'CV sans nom'}
        </p>
        <p className="mycv-meta mycv-meta--soft">
          {savedCv.cv.selectedTemplate} · modifié le {dateFormatter.format(new Date(savedCv.updatedAt))}
        </p>

        <span className={`mycv-visibility${shared ? '' : ' is-private'}`}>
          {shared ? <Eye size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
          {shared ? 'Copie visible dans Recrutement' : 'Vous seul le voyez'}
        </span>

        <div className="mycv-actions">
          <button type="button" className="app-btn app-btn--primary app-btn--sm" onClick={() => onEdit(savedCv)} disabled={busy}>
            <PencilLine size={15} aria-hidden="true" /> Modifier
          </button>
          {!savedCv.isApplicationCv && (
            <button type="button" className="app-btn app-btn--ghost app-btn--sm mycv-use" onClick={() => onUseForApplications(savedCv)} disabled={busy}>
              <BadgeCheck size={15} aria-hidden="true" /> Utiliser pour mes candidatures
            </button>
          )}
          {!shared && (
            <button type="button" className="app-btn app-btn--yellow app-btn--sm mycv-share" onClick={() => onShare(savedCv)} disabled={busy}>
              <Send size={15} aria-hidden="true" /> Envoyer vers Recrutement
            </button>
          )}
          {shared && isOutdated(savedCv, shared) && (
            <button type="button" className="app-btn app-btn--yellow app-btn--sm mycv-share" onClick={() => onUpdateShared(savedCv)} disabled={busy}>
              <RefreshCw size={15} aria-hidden="true" /> Mettre à jour dans Recrutement
            </button>
          )}
          <div className="mycv-actions-secondary">
            <button type="button" className="mycv-icon-btn" onClick={() => onDuplicate(savedCv)} disabled={busy} title="Dupliquer">
              <Copy size={16} aria-hidden="true" /><span className="sr-only">Dupliquer {savedCv.title}</span>
            </button>
            <button type="button" className="mycv-icon-btn" onClick={() => setIsRenaming(true)} disabled={busy} title="Renommer">
              <Type size={16} aria-hidden="true" /><span className="sr-only">Renommer {savedCv.title}</span>
            </button>
            <button type="button" className="mycv-icon-btn mycv-icon-btn--danger" onClick={() => onDelete(savedCv)} disabled={busy} title="Supprimer">
              <Trash2 size={16} aria-hidden="true" /><span className="sr-only">Supprimer {savedCv.title}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

// Copie visible par les autres membres. « Modifier » ouvre le CV privé, la copie se met ensuite à jour d'un clic.
function SharedCvCard({ shared, savedCv, busy, onEdit, onUpdateShared, onUnshare }) {
  return (
    <article className="mycv-card" aria-labelledby={`partage-${shared.id}`}>
      <div className="mycv-thumb"><CvThumbnail cv={publicRowToCv(shared)} /></div>
      <div className="mycv-card-body">
        <h2 id={`partage-${shared.id}`} className="mycv-title">{savedCv?.title || shared.job_title}</h2>
        <p className="mycv-meta">{shared.full_name} · {shared.job_title}</p>
        <p className="mycv-meta mycv-meta--soft">Partagé le {dateFormatter.format(new Date(shared.created_at))}</p>
        <span className="mycv-visibility"><Eye size={14} aria-hidden="true" /> Visible dans Recrutement</span>
        <div className="mycv-actions">
          {savedCv && (
            <button type="button" className="app-btn app-btn--primary app-btn--sm" onClick={() => onEdit(savedCv)} disabled={busy}>
              <PencilLine size={15} aria-hidden="true" /> Modifier
            </button>
          )}
          <button type="button" className="app-btn app-btn--ghost app-btn--sm mycv-use" onClick={() => onUnshare(shared)} disabled={busy}>
            <EyeOff size={15} aria-hidden="true" /> Retirer
          </button>
          {savedCv && isOutdated(savedCv, shared) && (
            <button type="button" className="app-btn app-btn--yellow app-btn--sm mycv-share" onClick={() => onUpdateShared(savedCv)} disabled={busy}>
              <RefreshCw size={15} aria-hidden="true" /> Mettre à jour
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function MyCvs() {
  const navigate = useNavigate()
  const { userId } = useAuth()
  const flush = useSyncStatus((state) => state.flush)
  const [cvs, setCvs] = useState(null) // null = chargement
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingEdit, setPendingEdit] = useState(null) // CV à ouvrir alors que le brouillon contient des données
  const [pendingDelete, setPendingDelete] = useState(null)
  // Carte mise en valeur après une action réussie (retour visuel)
  const [flashId, setFlashId] = useState('')
  const flashCard = (id) => {
    setFlashId('')
    window.requestAnimationFrame(() => setFlashId(id))
    window.setTimeout(() => setFlashId((current) => (current === id ? '' : current)), 1400)
  }

  const [shared, setShared] = useState(null) // copies visibles dans Recrutement, null = pas encore lues
  const [pendingShare, setPendingShare] = useState(null)
  const [params, setParams] = useSearchParams()
  const showShared = params.get('partie') === 'recrutement'

  const load = useCallback(async () => {
    setError('')
    // Une panne de la partie Recrutement ne doit pas cacher les CV privés.
    const [saved, copies] = await Promise.allSettled([listSavedCvs(), listMySharedCvs()])
    if (copies.status === 'fulfilled') setShared(copies.value)
    setCvs(saved.status === 'fulfilled' ? saved.value : [])
    const failed = [saved, copies].find((result) => result.status === 'rejected')
    if (failed) setError(failed.reason.message)
  }, [])

  useEffect(() => { load() }, [load])

  const run = async (id, action) => {
    setBusyId(id)
    setError('')
    try {
      return await action()
    } catch (actionError) {
      setError(actionError.message)
      return undefined
    } finally {
      setBusyId('')
    }
  }

  const openInEditor = async (savedCv, { saveDraftFirst = false } = {}) => {
    await run(savedCv.id, async () => {
      await flush()
      await openSavedCvInDraft(savedCv, { userId, saveDraftFirst })
      await flush()
      navigate('/editeur')
    })
  }

  const handleEdit = (savedCv) => {
    const state = useCVStore.getState()
    if (state.editingSavedCvId === savedCv.id) { navigate('/editeur'); return }
    if (draftHasContent(state)) { setPendingEdit(savedCv); return }
    openInEditor(savedCv)
  }

  const handleDuplicate = (savedCv) => run(savedCv.id, async () => {
    const copyId = await duplicateSavedCv(savedCv, userId)
    setNotice(`« ${savedCv.title} » dupliqué.`)
    await load()
    flashCard(copyId)
  })

  const handleRename = (savedCv, title) => run(savedCv.id, async () => {
    const cleaned = await renameSavedCv(savedCv.id, title)
    setCvs((list) => list.map((item) => (item.id === savedCv.id ? { ...item, title: cleaned } : item)))
    flashCard(savedCv.id)
    return true
  })

  const handleUseForApplications = (savedCv) => run(savedCv.id, async () => {
    const applicationCv = await setApplicationCvInCloud(savedCv.id)
    useCVStore.getState().setApplicationCv(applicationCv)
    // CV choisi : on ouvre directement l'espace Candidatures, qui l'utilise.
    navigate('/candidatures')
  })

  const share = (savedCv, message) => run(savedCv.id, async () => {
    const row = await shareCv(savedCv)
    setShared((list) => [row, ...(list || []).filter((item) => item.id !== row.id)])
    setNotice(message)
  })

  const confirmShare = async () => {
    const savedCv = pendingShare
    setPendingShare(null)
    await share(savedCv, `« ${savedCv.title} » est maintenant visible dans Recrutement.`)
  }

  const handleUpdateShared = (savedCv) => share(savedCv, `La copie de « ${savedCv.title} » est à jour dans Recrutement.`)

  const handleUnshare = (row) => run(row.source_cv_id, async () => {
    await unshareCv(row.id)
    setShared((list) => list.filter((item) => item.id !== row.id))
    setNotice('Ce CV n’est plus visible dans Recrutement. Votre CV privé est conservé.')
  })

  const confirmDelete = () => {
    const savedCv = pendingDelete
    setPendingDelete(null)
    run(savedCv.id, async () => {
      if (savedCv.isApplicationCv) {
        await clearApplicationCvInCloud()
        useCVStore.getState().clearApplicationCv()
      }
      await deleteSavedCv(savedCv)
      const state = useCVStore.getState()
      if (state.editingSavedCvId === savedCv.id) useCVStore.setState({ editingSavedCvId: null })
      setCvs((list) => list.filter((item) => item.id !== savedCv.id))
      setShared((list) => list?.filter((item) => item.source_cv_id !== savedCv.id) ?? null) // la base retire aussi la copie
      setNotice(`« ${savedCv.title} » supprimé.`)
    })
  }

  const sharedOf = (savedCv) => shared?.find((row) => row.source_cv_id === savedCv.id)
  const shareInfo = pendingShare?.cv.personalInfo

  return (
    <main className="mycv-page" aria-labelledby="mycv-heading">
      <header className="mycv-header">
        <div>
          <p className="mycv-eyebrow"><Files size={15} aria-hidden="true" /> Bibliothèque</p>
          <h1 id="mycv-heading" className="mission-display">Mes CV</h1>
          <p className="mycv-intro">{showShared
            ? 'Ces CV sont visibles par les membres qui recrutent. Retirez-les quand vous voulez.'
            : 'Vos CV privés. Modifiez-les, choisissez celui de vos candidatures, ou envoyez une copie vers Recrutement pour qu’on vous trouve.'}</p>
        </div>
        <Link to="/editeur" className="app-btn app-btn--primary">
          <FilePlus2 size={17} aria-hidden="true" /> Nouveau CV
        </Link>
      </header>

      <div className="mycv-tabs" role="group" aria-label="Parties de Mes CV">
        <button type="button" aria-pressed={!showShared} onClick={() => setParams({}, { replace: true })}>
          <Lock size={16} aria-hidden="true" /> Privés {cvs && <b>{cvs.length}</b>}
        </button>
        <button type="button" aria-pressed={showShared} onClick={() => setParams({ partie: 'recrutement' }, { replace: true })}>
          <Users size={16} aria-hidden="true" /> Recrutement {shared && <b>{shared.length}</b>}
        </button>
      </div>

      {notice && <p className="mycv-notice" role="status">{notice}</p>}
      {error && (
        <p className="mycv-error" role="alert">
          {error}
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={load}><RefreshCw size={14} /> Réessayer</button>
        </p>
      )}

      {cvs === null ? (
        <div className="mycv-loading" role="status"><Loader2 size={20} className="spin-animate" /> Chargement de vos CV…</div>
      ) : showShared ? (
        shared?.length ? (
          <div className="mycv-grid">
            {shared.map((row) => (
              <SharedCvCard
                key={row.id}
                shared={row}
                savedCv={cvs.find((item) => item.id === row.source_cv_id)}
                busy={busyId === row.source_cv_id}
                onEdit={handleEdit}
                onUpdateShared={handleUpdateShared}
                onUnshare={handleUnshare}
              />
            ))}
          </div>
        ) : (
          <section className="mycv-empty">
            <Users size={40} aria-hidden="true" />
            <h2>Aucun CV visible dans Recrutement</h2>
            <p>Dans « Privés », touchez « Envoyer vers Recrutement » sur un CV : les membres qui cherchent votre métier pourront vous trouver.</p>
            <button type="button" className="app-btn app-btn--primary" onClick={() => setParams({}, { replace: true })}><Lock size={16} aria-hidden="true" /> Voir mes CV privés</button>
          </section>
        )
      ) : cvs.length === 0 ? (
        <section className="mycv-empty">
          <Files size={40} aria-hidden="true" />
          <h2>Aucun CV enregistré pour l’instant</h2>
          <p>Remplissez votre CV dans l’éditeur, puis cliquez sur « Enregistrer » : il apparaîtra ici.</p>
          <Link to="/modeles" className="app-btn app-btn--primary"><FilePlus2 size={17} aria-hidden="true" /> Créer mon premier CV</Link>
        </section>
      ) : (
        <div className="mycv-grid">
          {cvs.map((savedCv) => (
            <CvCard
              key={savedCv.id}
              savedCv={savedCv}
              shared={sharedOf(savedCv)}
              busy={busyId === savedCv.id}
              flash={flashId === savedCv.id}
              onEdit={handleEdit}
              onDuplicate={handleDuplicate}
              onRename={handleRename}
              onDelete={setPendingDelete}
              onUseForApplications={handleUseForApplications}
              onShare={setPendingShare}
              onUpdateShared={handleUpdateShared}
            />
          ))}
        </div>
      )}

      {pendingEdit && (
        <AppDialog
          title="L’éditeur contient un CV non enregistré"
          description={`Pour ouvrir « ${pendingEdit.title} », le CV en cours dans l’éditeur va être remplacé.`}
          onClose={() => setPendingEdit(null)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setPendingEdit(null)}>Annuler</button>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => { const cv = pendingEdit; setPendingEdit(null); openInEditor(cv) }}>Remplacer</button>
              <button type="button" className="app-btn app-btn--primary" data-autofocus onClick={() => { const cv = pendingEdit; setPendingEdit(null); openInEditor(cv, { saveDraftFirst: true }) }}>
                Enregistrer d’abord
              </button>
            </>
          )}
        >
          <p className="app-dialog-text">« Enregistrer d’abord » range le CV en cours dans Mes CV avant d’ouvrir celui-ci.</p>
        </AppDialog>
      )}

      {pendingShare && (
        <AppDialog
          size="sheet"
          title="Envoyer ce CV vers Recrutement ?"
          description="Une copie sera visible par les membres connectés à douzCv. Votre CV privé ne change pas."
          onClose={() => setPendingShare(null)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setPendingShare(null)}>Annuler</button>
              <button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={confirmShare}><Send size={16} aria-hidden="true" /> Envoyer vers Recrutement</button>
            </>
          )}
        >
          <ul className="mycv-share-list">
            <li><UserRound size={18} aria-hidden="true" /> {`${shareInfo.firstName || ''} ${shareInfo.lastName || ''}`.trim() || 'Votre nom'}{shareInfo.avatarPath ? ', avec votre photo' : ''}</li>
            <li><FileText size={18} aria-hidden="true" /> Tout le contenu du CV « {pendingShare.title} »</li>
            {shareInfo.email && <li><Mail size={18} aria-hidden="true" /> {shareInfo.email}</li>}
            {shareInfo.phone && <li><Phone size={18} aria-hidden="true" /> {shareInfo.phone}</li>}
          </ul>
        </AppDialog>
      )}

      {pendingDelete && (
        <AppDialog
          title={`Supprimer « ${pendingDelete.title} » ?`}
          description="Le CV et sa lettre de motivation seront définitivement supprimés. Vos candidatures sont conservées."
          onClose={() => setPendingDelete(null)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPendingDelete(null)}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={confirmDelete}><Trash2 size={16} /> Supprimer</button>
            </>
          )}
        >
          {sharedOf(pendingDelete) && <p className="app-dialog-text">Sa copie sera aussi retirée de Recrutement.</p>}
          {pendingDelete.isApplicationCv && (
            <p className="app-dialog-text">C’est votre CV des candidatures : l’espace Candidatures sera verrouillé jusqu’au choix d’un autre CV.</p>
          )}
        </AppDialog>
      )}
    </main>
  )
}
