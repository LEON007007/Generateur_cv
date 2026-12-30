import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, Loader2, Plus, RefreshCw, Search } from 'lucide-react'
import { getAdminData } from '../controllers/adminController'
import { findOffers } from '../controllers/smallJobs'
import AppDialog from '../views/components/AppDialog'
import { CHANNEL, POSTER_HD, POSTER_OFFERS, POSTER_SIZE, drawPoster, noteText, posterMessage, todayText } from '../models/poster'
import { ErrorBox, Loading, SITE_URL, useAdminData } from './shared'

const MAX_FOUND = 30
const KINDS = [
  { value: 'offers', label: 'Offres', keep: (offer) => offer.auto && offer.deadline },
  { value: 'small', label: 'Petits boulots', keep: (offer) => offer.auto && offer.small }
]

/** Cherche un métier dans les offres du Cameroun : celles déjà gardées tout de suite, puis « Chercher » lit aussi les sites. */
function PosterSearch({ offers, chosen, onAdd }) {
  const [query, setQuery] = useState('')
  const [read, setRead] = useState({ query: '', offers: [], state: '' })
  const wanted = query.trim()
  const found = useMemo(() => [...new Map(findOffers([...offers, ...read.offers], wanted).map((offer) => [offer.id, offer])).values()], [offers, read, wanted])
  const isRead = read.query === wanted
  const search = async (event) => {
    event.preventDefault()
    if (!wanted || read.state === 'loading') return
    setRead({ query: wanted, offers: [], state: 'loading' })
    try {
      setRead({ query: wanted, offers: (await getAdminData('poster', { q: wanted })).offers, state: 'done' })
    } catch (error) {
      setRead({ query: wanted, offers: [], state: 'error', error: error.message })
    }
  }
  const count = `${found.length} offre${found.length > 1 ? 's' : ''} au Cameroun`

  return (
    <div className="adm-poster-search">
      <form onSubmit={search}>
        <label className="adm-search">
          <Search size={17} aria-hidden="true" /><span className="sr-only">Chercher un métier au Cameroun</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Chauffeur, nounou…" maxLength={60} enterKeyHint="search" />
        </label>
        <button type="submit" className="app-btn app-btn--ghost" disabled={!wanted || read.state === 'loading'}>{read.state === 'loading' && <Loader2 size={16} className="spin-animate" aria-hidden="true" />} Chercher</button>
      </form>
      {wanted && (
        <p className="adm-muted" role="status">
          {read.state === 'loading' ? `${count}. Lecture des sites en cours, environ 30 secondes…`
            : isRead && read.state === 'error' ? `${count}. Les sites n’ont pas pu être lus : ${read.error}`
            : isRead && read.state === 'done' ? (found.length ? `${count}, sites lus à l’instant.` : `Aucune offre « ${wanted} » au Cameroun depuis 30 jours.`)
            : `${count} déjà dans douzCv. Touche « Chercher » pour lire aussi les sites.`}
        </p>
      )}
      {wanted && found.length > 0 && (
        <ul>
          {found.slice(0, MAX_FOUND).map((offer) => {
            const isOn = chosen.some(({ id }) => id === offer.id)
            return (
              <li key={offer.id}>
                <strong>{offer.title}</strong>
                <span>{[offer.company, offer.city].filter(Boolean).join(', ')}. {noteText(offer)}. <a href={offer.url} target="_blank" rel="noopener noreferrer">Voir l’annonce</a></span>
                <button type="button" onClick={() => onAdd(offer)} disabled={isOn}>{isOn ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />} {isOn ? 'Sur l’affiche' : 'Ajouter'}</button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Affiche des offres du jour pour la chaîne WhatsApp : image à télécharger et message à copier. */
export default function PosterDialog({ onClose }) {
  const { data, loading, error, reload } = useAdminData('poster')
  const [kind, setKind] = useState(KINDS[0].value)
  const [chosen, setChosen] = useState([])
  const [next, setNext] = useState(POSTER_OFFERS)
  const [status, setStatus] = useState('')
  const canvas = useRef(null)
  const text = useRef(null)
  const offers = data?.offers
  const choices = useMemo(() => offers?.filter(KINDS.find(({ value }) => value === kind).keep), [offers, kind])
  const message = useMemo(() => (chosen.length ? posterMessage(chosen, SITE_URL) : ''), [chosen])

  useEffect(() => { if (choices) { setChosen(choices.slice(0, POSTER_OFFERS)); setNext(POSTER_OFFERS) } }, [choices])
  useEffect(() => {
    if (!chosen.length) return undefined
    let live = true
    // Le dessin attend les polices du site, sinon l'affiche sort avec une police de secours.
    Promise.allSettled(['400 50px Anton', '500 35px Inter', '600 35px Inter'].map((font) => document.fonts.load(font)))
      .then(() => { if (live && canvas.current) drawPoster(canvas.current, chosen) })
    return () => { live = false }
  }, [chosen])

  const rename = (index, title) => setChosen((list) => list.map((offer, at) => (at === index ? { ...offer, title } : offer)))
  // « Changer » prend l'offre suivante qui n'est pas déjà sur l'affiche, puis revient au début de la liste.
  const swap = (index) => {
    let at = next
    while (chosen.some((offer) => offer.id === choices[at % choices.length].id)) at += 1
    setChosen((list) => list.map((offer, position) => (position === index ? choices[at % choices.length] : offer)))
    setNext((at + 1) % choices.length)
  }

  // L'offre trouvée passe en tête ; la dernière laisse sa place.
  const add = (offer) => setChosen((list) => [offer, ...list].slice(0, POSTER_OFFERS))

  const download = () => {
    setStatus('drawing')
    // L'aperçu reste léger ; l'image à poster est redessinée en grand, sans rien agrandir après coup.
    const sheet = document.createElement('canvas')
    drawPoster(sheet, chosen, POSTER_HD)
    sheet.toBlob(save, 'image/png')
  }
  const save = (blob) => {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `offres-${todayText().replace(/\s+/g, '-')}.png` })
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    setStatus('download')
  }
  const copy = () => navigator.clipboard.writeText(message).then(() => setStatus('copy'), () => { text.current.select(); setStatus('manual') })

  return (
    <AppDialog
      title="Affiche du jour"
      description={`Cinq annonces récentes au Cameroun. Vérifie-les, puis poste l’image et le message sur ${CHANNEL}.`}
      size="lg"
      onClose={onClose}
      footer={chosen.length > 0 && (
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={copy}>{status === 'copy' ? <Check size={16} /> : <Copy size={16} />} {status === 'copy' ? 'Message copié' : 'Copier le message'}</button>
          <button type="button" className="app-btn app-btn--primary" onClick={download} disabled={status === 'drawing'}>{status === 'drawing' ? <Loader2 size={16} className="spin-animate" /> : status === 'download' ? <Check size={16} /> : <Download size={16} />} Télécharger en ultra HD</button>
        </>
      )}
    >
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {offers && (
        <div className="adm-poster-tools">
          <div className="adm-segments" role="group" aria-label="Annonces proposées">
            {KINDS.map(({ value, label, keep }) => <button key={value} type="button" className={kind === value ? 'is-active' : undefined} aria-pressed={kind === value} onClick={() => setKind(value)}>{label} <span>{offers.filter(keep).length}</span></button>)}
          </div>
          <PosterSearch offers={offers} chosen={chosen} onAdd={add} />
        </div>
      )}
      {choices && !chosen.length && <p className="adm-state">Rien de récent ici. Cherche un métier, ou réessaie demain matin.</p>}
      {chosen.length > 0 && (
        <div className="adm-poster">
          <canvas ref={canvas} {...POSTER_SIZE} role="img" aria-label={`Affiche : ${chosen.map((offer) => offer.title).join(', ')}`} />
          <div className="adm-poster-side">
            <ol>
              {chosen.map((offer, index) => (
                <li key={offer.id}>
                  <textarea value={offer.title} rows={offer.title.length > 28 ? 2 : 1} onChange={(event) => rename(index, event.target.value.replace(/\n/g, ' '))} maxLength={60} aria-label={`Titre de l’offre ${index + 1}`} />
                  <span>
                    {noteText(offer)}, <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.company || offer.city || 'voir l’annonce'}</a>
                  </span>
                  {choices.length > chosen.length && <button type="button" onClick={() => swap(index)} aria-label={`Changer l’offre ${index + 1}`}><RefreshCw size={14} aria-hidden="true" /> Changer</button>}
                </li>
              ))}
            </ol>
            <label className="adm-field">Message à coller sous l’affiche
              <textarea ref={text} value={message} readOnly rows={7} />
            </label>
            <p className="sr-only" role="status">{{ copy: 'Message copié.', download: 'Affiche téléchargée.', manual: 'Copie impossible : le message est sélectionné.' }[status]}</p>
            {status === 'manual' && <p className="adm-muted">Copie impossible ici : le message est sélectionné, appuie longuement dessus puis « Copier ».</p>}
          </div>
        </div>
      )}
    </AppDialog>
  )
}
