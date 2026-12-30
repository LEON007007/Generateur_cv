import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { saveAs } from 'file-saver'
import { ArrowLeft, ChevronRight, Copy, Download, FilePlus2, FileText, Loader2, PencilLine, RefreshCw, Trash2 } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { documentName } from '../../models/documentName'
import { adaptLetter, hasLetterText, isLetterSaved, letterSender, saveProposal, suggestLetterTitle } from '../../models/savedLetters'
import { ensureLetterStructure } from '../../controllers/coverLetterController'
import { renderLetterPdf } from '../../controllers/savedCvPdfController'
import { deleteSavedLetter, listSavedLetters, openSavedLetter, saveLetter, withSignature } from '../../controllers/savedLetterController'
import AppDialog from '../components/AppDialog'
import LetterDownloadDialog from '../components/LetterDownloadDialog'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

// « Nouvelle lettre » : la signature, la ville et le style restent.
const BLANK = {
  jobTitle: '', companyName: '', jobReference: '', jobDescription: '', letterDate: '', recipientName: '',
  recipientAddress: '', subject: '', salutation: '', body: '', closing: '', savedAs: null
}

function LetterCard({ letter, busy, flash, onOpen, onCopy, onExport, onDelete }) {
  const { companyName, jobTitle, body = '' } = letter.coverLetter
  const about = [jobTitle, companyName].filter(Boolean)
  return (
    <article className={`mycv-card letter-card${flash ? ' is-flash' : ''}`} aria-labelledby={`lettre-${letter.id}`}>
      <div className="letter-card-head">
        <span className="letters-link-icon" aria-hidden="true"><FileText size={20} /></span>
        <div>
          <h2 id={`lettre-${letter.id}`} className="mycv-title">{letter.title}</h2>
          {about.length > 0 && <p className="mycv-meta">{about.join(', ')}</p>}
          <p className="mycv-meta mycv-meta--soft">Modifiée le {dateFormatter.format(new Date(letter.updatedAt))}</p>
        </div>
      </div>
      <p className="letter-card-text" translate="no">{body.replace(/<[^>]*>/g, ' ').trim().slice(0, 260)}</p>
      <div className="mycv-foot">
        <div className="mycv-actions">
          <button type="button" className="app-btn app-btn--yellow relief relief--yellow" onClick={() => onOpen(letter)} disabled={busy}>
            {busy ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <PencilLine size={16} aria-hidden="true" />} Modifier
          </button>
          <div className="mycv-actions-secondary">
            <button type="button" className="mycv-icon-btn" onClick={() => onExport(letter)} disabled={busy} title="Exporter">
              <Download size={17} aria-hidden="true" /><span className="sr-only">Exporter {letter.title}</span>
            </button>
            <button type="button" className="mycv-icon-btn mycv-icon-btn--danger" onClick={() => onDelete(letter)} disabled={busy} title="Supprimer">
              <Trash2 size={17} aria-hidden="true" /><span className="sr-only">Supprimer {letter.title}</span>
            </button>
          </div>
        </div>
        <div className="mycv-rows">
          <button type="button" className="mycv-row" onClick={() => onCopy(letter)} disabled={busy}>
            <span className="mycv-row-icon"><Copy size={15} aria-hidden="true" /></span>
            <span>Copier pour une autre entreprise</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  )
}

/** Mes lettres : ouvert depuis la page Lettre seulement. Les lettres ne dépendent d'aucun CV. */
export default function MyLetters() {
  const navigate = useNavigate()
  const { userId } = useAuth()
  const flush = useSyncStatus((state) => state.flush)
  const [letters, setLetters] = useState(null) // null = chargement
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const [flashId, setFlashId] = useState('')
  const [pendingOpen, setPendingOpen] = useState(null) // { letter } ; letter null = nouvelle lettre
  const [pendingCopy, setPendingCopy] = useState(null) // { letter, company, job }
  const [pendingDelete, setPendingDelete] = useState(null)
  const [exported, setExported] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setLetters(await listSavedLetters())
    } catch (loadError) {
      setLetters([])
      setError(loadError.message)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const run = async (id, action) => {
    setBusyId(id)
    setError('')
    try {
      await action()
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusyId('')
    }
  }

  // Remplace la lettre de la page Lettre. saveFirst : elle est d'abord rangée ici.
  const replaceDraft = (letter, { saveFirst = false } = {}) => {
    setPendingOpen(null)
    return run(letter?.id || 'nouvelle', async () => {
      await flush()
      if (saveFirst) {
        const { personalInfo, coverLetter } = useCVStore.getState()
        const { id, title } = saveProposal(coverLetter)
        await saveLetter({ id, title, coverLetter, sender: letterSender(personalInfo, coverLetter), userId })
      }
      if (letter) await openSavedLetter(letter, userId)
      else useCVStore.getState().mergeCoverLetter(BLANK)
      await flush()
      navigate('/lettre-motivation')
    })
  }

  const open = (letter) => {
    const draft = useCVStore.getState().coverLetter
    // Déjà ouverte dans la page Lettre : on y retourne, avec les changements pas encore enregistrés.
    if (letter && hasLetterText(draft) && saveProposal(draft).id === letter.id) navigate('/lettre-motivation')
    else if (isLetterSaved(draft, letters || [])) replaceDraft(letter)
    else setPendingOpen({ letter })
  }

  const copy = (event) => {
    event.preventDefault()
    const { letter, company, job } = pendingCopy
    setPendingCopy(null)
    run(letter.id, async () => {
      const coverLetter = adaptLetter(letter.coverLetter, { company, title: job })
      const saved = await saveLetter({ title: suggestLetterTitle(coverLetter), coverLetter, sender: letter.coverLetter.sender, userId })
      setNotice(`Copie prête pour « ${saved.company} ». Relisez-la avant de l’envoyer.`)
      await load()
      setFlashId(saved.id)
    })
  }

  const confirmDelete = () => {
    const letter = pendingDelete
    setPendingDelete(null)
    run(letter.id, async () => {
      await deleteSavedLetter(letter)
      setLetters((list) => list.filter((item) => item.id !== letter.id))
      setNotice(`« ${letter.title} » supprimée.`)
    })
  }

  const download = async (format) => {
    const personalInfo = exported.coverLetter.sender || {}
    const { guestUser } = useCVStore.getState()
    const coverLetter = await withSignature(exported.coverLetter)
    if (format === 'pdf') {
      const { blob, filename } = await renderLetterPdf(coverLetter, personalInfo, { guestUser })
      return saveAs(blob, filename)
    }
    const letter = ensureLetterStructure(coverLetter, personalInfo)
    const { generateLetterDocx } = await import('../../controllers/letterDocxController')
    const blob = await generateLetterDocx({ letter, personalInfo, letterTemplateId: coverLetter.letterTemplateId || "L'Exécutif" })
    return saveAs(blob, `${documentName('Lettre', { guestUser, personalInfo })}.docx`)
  }

  return (
    <main className="mycv-page" aria-labelledby="letters-heading">
      <header className="mycv-header">
        <div>
          <Link to="/lettre-motivation" className="cover-letter-back relief"><ArrowLeft size={16} aria-hidden="true" /> Lettre</Link>
          <h1 id="letters-heading" className="mission-display">Mes lettres</h1>
          <p className="mycv-intro">Une lettre par entreprise, utilisable avec n’importe quel CV. Elles restent ici même si vous supprimez un CV.</p>
        </div>
        <button type="button" className="app-btn app-btn--yellow relief relief--yellow" onClick={() => open(null)} disabled={letters === null || Boolean(busyId)}>
          {busyId === 'nouvelle' ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <FilePlus2 size={17} aria-hidden="true" />} Nouvelle lettre
        </button>
      </header>

      {notice && <p className="mycv-notice" role="status">{notice}</p>}
      {error && (
        <p className="mycv-error" role="alert">
          {error}
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={load}><RefreshCw size={14} aria-hidden="true" /> Réessayer</button>
        </p>
      )}

      {letters === null ? (
        <div className="mycv-loading" role="status"><Loader2 size={20} className="spin-animate" aria-hidden="true" /> Chargement de vos lettres…</div>
      ) : letters.length > 0 ? (
        <div className="mycv-grid">
          {letters.map((letter) => (
            <LetterCard
              key={letter.id}
              letter={letter}
              busy={busyId === letter.id}
              flash={flashId === letter.id}
              onOpen={open}
              onCopy={(item) => setPendingCopy({ letter: item, company: '', job: item.coverLetter.jobTitle || '' })}
              onExport={setExported}
              onDelete={setPendingDelete}
            />
          ))}
        </div>
      ) : !error && (
        <section className="mycv-empty">
          <FileText size={40} aria-hidden="true" />
          <h2>Aucune lettre enregistrée pour l’instant</h2>
          <p>Écrivez votre lettre, puis touchez « Enregistrer » : elle apparaîtra ici.</p>
          <Link to="/lettre-motivation" className="app-btn app-btn--primary"><PencilLine size={17} aria-hidden="true" /> Écrire ma lettre</Link>
        </section>
      )}

      {pendingOpen && (
        <AppDialog
          title="Votre lettre en cours n’est pas enregistrée"
          description={pendingOpen.letter ? `Ouvrir « ${pendingOpen.letter.title} » va la remplacer.` : 'Commencer une nouvelle lettre va l’effacer.'}
          onClose={() => setPendingOpen(null)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setPendingOpen(null)}>Annuler</button>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => replaceDraft(pendingOpen.letter)}>Remplacer</button>
              <button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={() => replaceDraft(pendingOpen.letter, { saveFirst: true })}>Enregistrer d’abord</button>
            </>
          )}
        />
      )}

      {pendingCopy && (
        <AppDialog
          title="Copier pour une autre entreprise"
          description="Le nom de l’entreprise est changé partout dans la lettre. L’originale ne bouge pas."
          onClose={() => setPendingCopy(null)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setPendingCopy(null)}>Annuler</button>
              <button type="submit" form="copy-letter-form" className="app-btn app-btn--yellow"><Copy size={16} aria-hidden="true" /> Copier</button>
            </>
          )}
        >
          <form id="copy-letter-form" className="direct-email" onSubmit={copy}>
            <label className="app-field">
              <span>Nouvelle entreprise</span>
              <input data-autofocus required pattern=".*\S.*" maxLength={120} value={pendingCopy.company} onChange={(event) => setPendingCopy({ ...pendingCopy, company: event.target.value })} placeholder="Ex. : Orange Cameroun" />
            </label>
            <label className="app-field">
              <span>Poste visé</span>
              <input maxLength={120} value={pendingCopy.job} onChange={(event) => setPendingCopy({ ...pendingCopy, job: event.target.value })} placeholder="Ex. : Comptable" />
            </label>
          </form>
        </AppDialog>
      )}

      {pendingDelete && (
        <AppDialog
          title={`Supprimer « ${pendingDelete.title} » ?`}
          description="Cette lettre sera définitivement supprimée. Vos CV et vos candidatures ne changent pas."
          onClose={() => setPendingDelete(null)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPendingDelete(null)}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={confirmDelete}><Trash2 size={16} aria-hidden="true" /> Supprimer</button>
            </>
          )}
        />
      )}

      {exported && <LetterDownloadDialog onDownload={download} onClose={() => setExported(null)} />}
    </main>
  )
}
