import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, Loader2, RefreshCw } from 'lucide-react'
import AppDialog from '../views/components/AppDialog'
import { CHANNEL, POSTER_HD, POSTER_OFFERS, POSTER_SIZE, deadlineText, drawPoster, posterMessage, todayText } from '../models/poster'
import { ErrorBox, Loading, SITE_URL, useAdminData } from './shared'

/** Affiche des offres du jour pour la chaîne WhatsApp : image à télécharger et message à copier. */
export default function PosterDialog({ onClose }) {
  const { data, loading, error, reload } = useAdminData('poster')
  const [chosen, setChosen] = useState([])
  const [next, setNext] = useState(POSTER_OFFERS)
  const [status, setStatus] = useState('')
  const canvas = useRef(null)
  const text = useRef(null)
  const choices = data?.offers
  const message = useMemo(() => (chosen.length ? posterMessage(chosen, SITE_URL) : ''), [chosen])

  useEffect(() => { if (choices) setChosen(choices.slice(0, POSTER_OFFERS)) }, [choices])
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
      description={`Cinq offres récentes au Cameroun, encore ouvertes. Vérifie-les, puis poste l’image et le message sur ${CHANNEL}.`}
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
      {choices?.length === 0 && <p className="adm-state">Aucune offre récente avec une date limite. Réessaie demain matin.</p>}
      {chosen.length > 0 && (
        <div className="adm-poster">
          <canvas ref={canvas} {...POSTER_SIZE} role="img" aria-label={`Affiche : ${chosen.map((offer) => offer.title).join(', ')}`} />
          <div className="adm-poster-side">
            <ol>
              {chosen.map((offer, index) => (
                <li key={offer.id}>
                  <textarea value={offer.title} rows={offer.title.length > 28 ? 2 : 1} onChange={(event) => rename(index, event.target.value.replace(/\n/g, ' '))} maxLength={60} aria-label={`Titre de l’offre ${index + 1}`} />
                  <span>
                    Jusqu’au {deadlineText(offer.deadline)}, <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.company || offer.city || 'voir l’annonce'}</a>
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
