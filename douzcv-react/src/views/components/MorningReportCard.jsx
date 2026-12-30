import React, { useState } from 'react'
import { ArrowUpRight, Building2, Check, Clock, Globe, MapPin, PenLine, Send, TriangleAlert } from 'lucide-react'
import { relativeDay } from '../../models/applicationStatuses'
import { appliedOffers } from '../../models/appliedOffers'
import { useCVStore } from '../../models/cvStore'
import { offerAction, readReport } from '../../models/morningReport'
import FiveByFive from './FiveByFive'
import PrepareDialog from './PrepareDialog'

const TONE_ICON = { sent: Check, sending: Send, queued: Clock, later: Clock, review: PenLine, scam: TriangleAlert, failed: TriangleAlert, unknown: TriangleAlert }

/** À quel point l'offre va avec le CV : vert, jaune ou gris. */
export const Score = ({ value }) => (
  <span className={`report-score${value < 50 ? ' is-low' : value < 75 ? ' is-mid' : ''}`} style={{ '--score': value }}><strong>{value}</strong><span className="sr-only"> sur 100</span></span>
)

function Offer({ offer, send, isApplied, onPrepare }) {
  const { label, tone, canPrepare } = offerAction(offer, send, isApplied)
  const ToneIcon = TONE_ICON[tone]
  const place = [...new Set([offer.city, offer.near === false && offer.country])].filter(Boolean).join(', ')
  return (
    <li>
      <Score value={offer.score} />
      <div className="report-offer">
        <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.title} <ArrowUpRight size={15} aria-hidden="true" /></a>
        <p className="offer-facts">
          {offer.company && <span><Building2 size={15} aria-hidden="true" /> {offer.company}</span>}
          {place && <span><MapPin size={15} aria-hidden="true" /> {place}</span>}
          {offer.publishedAt && <span><Clock size={15} aria-hidden="true" /> {relativeDay(offer.publishedAt)}</span>}
        </p>
        {canPrepare
          ? <button type="button" className="report-prepare relief relief--yellow" onClick={() => onPrepare(offer)}><PenLine size={15} aria-hidden="true" /> Préparer ma candidature</button>
          : <span className={`report-tag is-${tone}`}>{ToneIcon && <ToneIcon size={14} strokeWidth={2.6} aria-hidden="true" />} {label}</span>}
      </div>
    </li>
  )
}

/** Rapport du matin : les offres, près de la personne d'abord. `sends` : candidatures automatiques du compte ; `cv` : le CV qu'elles envoient. */
export default function MorningReportCard({ report, sends = [], cv }) {
  const { read, sites, notes } = readReport(report)
  const [preparing, setPreparing] = useState(null) // offre dont la candidature se prépare
  const applied = appliedOffers({ applications: useCVStore((state) => state.applications) })
  const offers = report.offers || []
  const byUrl = new Map(sends.map((send) => [send.url, send]))
  const groups = [
    { title: 'Près de vous', Icon: MapPin, belongs: (offer) => offer.near !== false },
    { title: 'Ailleurs et dans les pays voisins', Icon: Globe, belongs: (offer) => offer.near === false }
  ]

  return (
    <div className="report">
      <FiveByFive items={offers}>
        {(visible) => groups.map(({ title, Icon, belongs }) => visible.some(belongs) && (
          <section key={title} className="report-group">
            <h4><Icon size={16} aria-hidden="true" /> <span>{title}</span> <b>{offers.filter(belongs).length}</b></h4>
            <ul className="report-offers">{visible.filter(belongs).map((offer) => <Offer key={offer.id} offer={offer} send={byUrl.get(offer.url)} isApplied={applied.has(offer.url)} onPrepare={setPreparing} />)}</ul>
          </section>
        ))}
      </FiveByFive>
      {/* Avec des offres, seule une raison particulière mérite une ligne (pause, aucune candidature…). */}
      {(offers.length ? notes.slice(1) : notes).map((note) => <p key={note} className="report-note">{note}</p>)}
      {sites > 0 && read < sites / 2 && <p className="report-note">Beaucoup de sites n’ont pas répondu : la prochaine recherche en montrera sans doute plus.</p>}
      {preparing && <PrepareDialog offer={preparing} cv={cv} onClose={() => setPreparing(null)} />}
    </div>
  )
}
