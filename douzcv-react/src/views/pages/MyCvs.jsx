import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { BadgeCheck, Copy, FilePlus2, Files, Loader2, PencilLine, RefreshCw, Trash2, Type } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import {
  clearApplicationCvInCloud, deleteSavedCv, duplicateSavedCv, listSavedCvs, prepareSavedCvForEditing,
  renameSavedCv, saveDraftAsCv, setApplicationCvInCloud, suggestCvTitle, validateCvForSaving
} from '../../controllers/savedCvController'
import CVPreview from '../components/CVPreview'
import AppDialog from '../components/AppDialog'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

// Le brouillon contient-il des données saisies ?
function draftHasContent(state) {
  const info = state.personalInfo || {}
  return Boolean(
    `${info.firstName || ''}${info.lastName || ''}${info.title || ''}${(info.summary || '').replace(/<[^>]*>/g, '')}`.trim()
    || state.experiences?.length || state.education?.length || state.skills?.length || state.languages?.length
  )
}

// Miniature : la page A4 (794 px) est réduite à la largeur exacte de la carte.
function CvThumbnail({ cv }) {
  const frameRef = useRef(null)
  const [scale, setScale] = useState(0.3)
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return undefined
    const update = () => setScale(frame.clientWidth / 794 || 0.3)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={frameRef} className="mycv-thumb-frame" aria-hidden="true">
      <div className="mycv-thumb-inner" style={{ transform: `scale(${scale})` }}>
        <CVPreview cv={cv} chrome={false} showPlaceholders={false} />
      </div>
    </div>
  )
}

function CvCard({ savedCv, busy, flash, onEdit, onDuplicate, onRename, onDelete, onUseForApplications }) {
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

        <div className="mycv-actions">
          <button type="button" className="app-btn app-btn--primary app-btn--sm" onClick={() => onEdit(savedCv)} disabled={busy}>
            <PencilLine size={15} aria-hidden="true" /> Modifier
          </button>
          {!savedCv.isApplicationCv && (
            <button type="button" className="app-btn app-btn--yellow app-btn--sm" onClick={() => onUseForApplications(savedCv)} disabled={busy}>
              <BadgeCheck size={15} aria-hidden="true" /> Utiliser pour mes candidatures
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

  const load = useCallback(async () => {
    setError('')
    try {
      setCvs(await listSavedCvs())
    } catch (loadError) {
      setError(loadError.message)
      setCvs([])
    }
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
      const state = useCVStore.getState()
      if (saveDraftFirst) {
        validateCvForSaving(state.personalInfo)
        await saveDraftAsCv({ state, userId, title: suggestCvTitle(state.personalInfo) })
      }
      const draft = await prepareSavedCvForEditing(savedCv, { userId, previousDraft: saveDraftFirst ? null : useCVStore.getState() })
      useCVStore.getState().loadIntoDraft(draft)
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
    setCvs((list) => list.map((item) => ({ ...item, isApplicationCv: item.id === savedCv.id })))
    setNotice(`« ${savedCv.title} » sera utilisé pour vos candidatures.`)
    flashCard(savedCv.id)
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
      setNotice(`« ${savedCv.title} » supprimé.`)
    })
  }

  return (
    <main className="mycv-page" aria-labelledby="mycv-heading">
      <header className="mycv-header">
        <div>
          <p className="mycv-eyebrow"><Files size={15} aria-hidden="true" /> Bibliothèque</p>
          <h1 id="mycv-heading" className="mission-display">Mes CV</h1>
          <p className="mycv-intro">Vos CV enregistrés. Reprenez-en un pour le modifier, ou choisissez celui qui part avec vos candidatures.</p>
        </div>
        <Link to="/editeur" className="app-btn app-btn--primary">
          <FilePlus2 size={17} aria-hidden="true" /> Nouveau CV
        </Link>
      </header>

      {notice && <p className="mycv-notice" role="status">{notice}</p>}
      {error && (
        <p className="mycv-error" role="alert">
          {error}
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={load}><RefreshCw size={14} /> Réessayer</button>
        </p>
      )}

      {cvs === null ? (
        <div className="mycv-loading" role="status"><Loader2 size={20} className="spin-animate" /> Chargement de vos CV…</div>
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
              busy={busyId === savedCv.id}
              flash={flashId === savedCv.id}
              onEdit={handleEdit}
              onDuplicate={handleDuplicate}
              onRename={handleRename}
              onDelete={setPendingDelete}
              onUseForApplications={handleUseForApplications}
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
          {pendingDelete.isApplicationCv && (
            <p className="app-dialog-text">C’est votre CV des candidatures : l’espace Candidatures sera verrouillé jusqu’au choix d’un autre CV.</p>
          )}
        </AppDialog>
      )}
    </main>
  )
}
