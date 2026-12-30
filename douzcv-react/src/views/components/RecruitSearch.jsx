import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, FileText, Loader2, MapPin, MessageCircle, Plus, Search, Send, SlidersHorizontal, X } from 'lucide-react'
import { searchProfiles, startChat } from '../../controllers/recruitController'
import { publicRowToCv } from '../../models/recruit'
import { CITIES, JOB_TITLES, LANGUAGES } from '../../models/cvSuggestions'
import { useChats } from '../../models/chatStore'
import AppDialog from './AppDialog'
import CVPreview from './CVPreview'
import RecruitProfile from './RecruitProfile'

export const EMPTY_SEARCH = { filters: { job: '', city: '', years: 0, skills: [], languages: [] }, rows: null, total: 0, jobs: null, done: null }
const YEARS = [[0, 'Toutes'], [2, '2 ans et +'], [5, '5 ans et +']]
const MAX_SKILLS = 10
const subjectOf = ({ job, city }) => [job.trim(), city.trim()].filter(Boolean).join(', ').slice(0, 160)

const Chip = ({ on, onClick, children }) => (
  <button type="button" className={`rec-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onClick}>{children}</button>
)

function Filters({ filters, onChange, onSubmit, loading }) {
  const [skill, setSkill] = useState('')
  const set = (patch) => onChange({ ...filters, ...patch })
  const withSkill = () => {
    const name = skill.trim()
    const known = filters.skills.some((item) => item.toLowerCase() === name.toLowerCase())
    return name && !known && filters.skills.length < MAX_SKILLS ? [...filters.skills, name] : filters.skills
  }
  const addSkill = () => { set({ skills: withSkill() }); setSkill('') }
  const toggleLanguage = (name) => set({ languages: filters.languages.includes(name) ? filters.languages.filter((item) => item !== name) : [...filters.languages, name] })

  return (
    <form
      className="rec-box rec-filter"
      onSubmit={(event) => {
        event.preventDefault()
        // Une compétence tapée sans toucher « + » compte aussi.
        const next = { ...filters, skills: withSkill() }
        setSkill('')
        onSubmit(next)
      }}
    >
      <h2>Je cherche</h2>
      <label htmlFor="rec-job">Métier ou service</label>
      <div className="rec-field"><Search size={16} aria-hidden="true" /><input id="rec-job" required minLength={2} maxLength={100} list="rec-jobs" value={filters.job} onChange={(event) => set({ job: event.target.value })} placeholder="Community manager" /></div>
      <datalist id="rec-jobs">{JOB_TITLES.map((title) => <option key={title} value={title} />)}</datalist>

      <label htmlFor="rec-city">Ville</label>
      <div className="rec-field"><MapPin size={16} aria-hidden="true" /><input id="rec-city" maxLength={80} list="rec-cities" value={filters.city} onChange={(event) => set({ city: event.target.value })} placeholder="Toutes les villes" /></div>
      <datalist id="rec-cities">{CITIES.map((city) => <option key={city} value={city.split(',')[0]} />)}</datalist>

      <fieldset><legend>Expérience</legend><div className="rec-chips">
        {YEARS.map(([years, label]) => <Chip key={years} on={filters.years === years} onClick={() => set({ years })}>{label}</Chip>)}
      </div></fieldset>

      <label htmlFor="rec-skill">Compétences</label>
      {filters.skills.length > 0 && (
        <div className="rec-chips">
          {filters.skills.map((name) => (
            <button key={name} type="button" className="rec-chip is-on" onClick={() => set({ skills: filters.skills.filter((item) => item !== name) })} aria-label={`Retirer ${name}`}>{name} <X size={13} aria-hidden="true" /></button>
          ))}
        </div>
      )}
      {filters.skills.length < MAX_SKILLS && (
        <div className="rec-field">
          <input id="rec-skill" maxLength={60} value={skill} onChange={(event) => setSkill(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && skill.trim()) { event.preventDefault(); addSkill() } }} placeholder="Canva, Excel…" />
          <button type="button" className="rec-add" onClick={addSkill} disabled={!skill.trim()} aria-label="Ajouter cette compétence"><Plus size={17} /></button>
        </div>
      )}

      <fieldset><legend>Langues</legend><div className="rec-chips">
        {LANGUAGES.slice(0, 4).map((name) => <Chip key={name} on={filters.languages.includes(name)} onClick={() => toggleLanguage(name)}>{name}</Chip>)}
      </div></fieldset>

      <button type="submit" className="rec-validate" disabled={loading}>
        {loading ? <Loader2 size={18} className="spin-animate" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />} {loading ? 'Recherche en cours…' : 'Valider la recherche'}
      </button>
    </form>
  )
}

// Premier message : le service demandé s'affiche dans la cloche de la personne.
function WriteDialog({ row, defaultSubject, onClose, onSent }) {
  const [subject, setSubject] = useState(defaultSubject)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const send = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSent(await startChat(row.id, subject.trim(), body.trim()))
    } catch (sendError) {
      setError(sendError.message)
      setBusy(false)
    }
  }
  return (
    <AppDialog
      size="sheet"
      title={`Écrire à ${row.full_name}`}
      onClose={onClose}
      busy={busy}
      footer={<button type="submit" form="rec-write" className="app-btn app-btn--yellow" disabled={busy || !subject.trim() || !body.trim()}>{busy ? <Loader2 size={16} className="spin-animate" /> : <Send size={16} aria-hidden="true" />} Envoyer</button>}
    >
      <form id="rec-write" className="rec-write" onSubmit={send}>
        <label className="app-field">Pour quel service ?<input value={subject} maxLength={160} required onChange={(event) => setSubject(event.target.value)} /></label>
        <label className="app-field">Votre message<textarea data-autofocus value={body} maxLength={2000} required onChange={(event) => setBody(event.target.value)} placeholder={`Bonjour ${row.full_name.split(' ')[0]}, je cherche une personne pour…`} /></label>
        {error && <p className="app-field-error" role="alert">{error}</p>}
      </form>
    </AppDialog>
  )
}

/** Recherche et fil de profils. `search` vit dans la page Recrutement : il reste là quand on va lire un message. */
export default function RecruitSearch({ search, setSearch, me }) {
  const navigate = useNavigate()
  const { chats, load: loadChats } = useChats()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(!search.rows) // téléphone : filtre ouvert ou replié
  const [viewed, setViewed] = useState(null)
  const [writing, setWriting] = useState(null)
  const request = useRef(0)
  const moreRef = useRef(null)
  const { filters, rows, total, jobs, done } = search
  const hasMore = Boolean(rows?.length) && rows.length < total

  const run = async (next, offset) => {
    const id = ++request.current
    setLoading(true)
    setError('')
    try {
      const result = await searchProfiles(next, offset ? { offset, jobs } : {})
      if (id !== request.current) return // une recherche plus récente est partie
      const known = new Set(offset ? rows.map((row) => row.id) : [])
      setSearch({
        filters: next, done: next, jobs: result.jobs,
        rows: offset ? [...rows, ...result.rows.filter((row) => !known.has(row.id))] : result.rows,
        // Page vide : la suite a disparu entre-temps, on arrête là.
        total: offset && !result.rows.length ? rows.length : result.total
      })
      if (!offset) { setEditing(false); window.scrollTo(0, 0) }
    } catch (searchError) {
      if (id === request.current) setError(searchError.message)
    } finally {
      if (id === request.current) setLoading(false)
    }
  }

  // La suite arrive en défilant ; après une erreur, il faut toucher le bouton.
  useEffect(() => {
    if (!hasMore || loading || error) return undefined
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) moreRef.current?.click() }, { rootMargin: '400px' })
    observer.observe(moreRef.current)
    return () => observer.disconnect()
  }, [hasMore, loading, error, rows])

  const write = (row) => {
    setViewed(null)
    const known = chats?.find((chat) => chat.otherId === row.user_id)
    if (known) navigate(`/recrutement/messages/${known.id}`)
    else setWriting(row)
  }

  return (
    <div className={`rec-search${editing ? ' is-editing' : ''}`}>
      {done && !editing && (
        <div className="rec-box rec-quick">
          <div>{done.job}<small>{[done.city, done.years > 0 && `${done.years} ans et +`, ...done.skills, ...done.languages].filter(Boolean).join(', ') || 'Toutes les villes'}</small></div>
          <button type="button" className="app-btn app-btn--primary" onClick={() => setEditing(true)}><SlidersHorizontal size={16} aria-hidden="true" /> Filtrer</button>
        </div>
      )}
      <aside><Filters filters={filters} onChange={(next) => setSearch((current) => ({ ...current, filters: next }))} onSubmit={(next) => run(next, 0)} loading={loading} /></aside>

      <div className="rec-feed" aria-live="polite" aria-busy={loading}>
        {error && <p className="mycv-error" role="alert">{error}</p>}
        {rows === null ? (
          <section className="mycv-empty rec-empty">
            <Search size={38} aria-hidden="true" />
            <h2>Qui cherchez-vous ?</h2>
            <p>Indiquez un métier ou un service, puis « Valider la recherche ». Les profils les plus proches s’affichent en premier.</p>
          </section>
        ) : rows.length === 0 ? (
          <section className="mycv-empty">
            <Search size={38} aria-hidden="true" />
            <h2>Aucun profil pour « {done.job} »</h2>
            <p>Essayez un nom de métier plus simple. De nouveaux CV peuvent être partagés à tout moment.</p>
          </section>
        ) : (
          <>
            <p className="rec-count"><strong>{total}</strong><span>{total > 1 ? 'profils correspondent' : 'profil correspond'}<small>Du plus proche au moins proche de votre recherche</small></span></p>
            {rows.map((row) => (
              <RecruitProfile
                key={row.id}
                row={row}
                actions={(
                  <>
                    <button type="button" className="app-btn" onClick={() => setViewed(row)}><FileText size={17} aria-hidden="true" /> Voir le CV</button>
                    <button type="button" className="app-btn app-btn--primary" onClick={() => write(row)}><MessageCircle size={17} aria-hidden="true" /> Écrire</button>
                  </>
                )}
              />
            ))}
            {hasMore && (
              <button type="button" ref={moreRef} className="app-btn rec-more" onClick={() => { if (!loading) run(done, rows.length) }} disabled={loading}>
                {loading ? <><Loader2 size={16} className="spin-animate" aria-hidden="true" /> Chargement…</> : 'Voir la suite'}
              </button>
            )}
          </>
        )}
      </div>

      {viewed && (
        <AppDialog
          size="lg"
          title={`CV de ${viewed.full_name}`}
          onClose={() => setViewed(null)}
          footer={<button type="button" className="app-btn app-btn--primary" data-autofocus onClick={() => write(viewed)}><MessageCircle size={17} aria-hidden="true" /> Écrire</button>}
        >
          <div className="rec-cv"><CVPreview cv={publicRowToCv(viewed)} chrome={false} fit showPlaceholders={false} /></div>
        </AppDialog>
      )}
      {writing && (
        <WriteDialog
          row={writing}
          defaultSubject={subjectOf(done)}
          onClose={() => setWriting(null)}
          onSent={async (id) => { await loadChats(me); navigate(`/recrutement/messages/${id}`) }}
        />
      )}
    </div>
  )
}
