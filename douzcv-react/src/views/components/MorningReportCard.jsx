import React, { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { relativeDay } from '../../models/applicationStatuses'
import { offerAction, readReport } from '../../models/morningReport'

function Offer({ offer, send }) {
  const { label, tone } = offerAction(offer, send)
  const place = [...new Set([offer.city, offer.near === false && offer.country])].filter(Boolean).join(', ')
  return (
    <li>
      <span className="report-score" style={{ '--score': offer.score }}><strong>{offer.score}</strong><span className="sr-only"> sur 100</span></span>
      <div className="report-offer">
        <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.title} <ArrowUpRight size={15} aria-hidden="true" /></a>
        <p>{[offer.company, place].filter(Boolean).join(', ')}{offer.publishedAt && <>, <span className="report-day">{relativeDay(offer.publishedAt).toLowerCase()}</span></>}</p>
        <span className={`report-tag is-${tone}`}>{label}</span>
      </div>
    </li>
  )
}

const FIRST_SHOWN = 5

/** Rapport du matin : les offres, près de la personne d'abord. `sends` : candidatures automatiques du compte. */
export default function MorningReportCard({ report, sends = [] }) {
  const { read, sites, notes } = readReport(report)
  const [isFull, setIsFull] = useState(false)
  const offers = report.offers || []
  const visible = isFull ? offers : offers.slice(0, FIRST_SHOWN)
  const byUrl = new Map(sends.map((send) => [send.url, send]))
  const groups = [
    ['Près de vous', visible.filter((offer) => offer.near !== false)],
    ['Ailleurs et dans les pays voisins', visible.filter((offer) => offer.near === false)]
  ].filter(([, list]) => list.length)

  return (
    <div className="report">
      {groups.map(([title, list]) => (
        <section key={title} className="report-group">
          {groups.length > 1 && <h4>{title}</h4>}
          <ul className="report-offers">{list.map((offer) => <Offer key={offer.id} offer={offer} send={byUrl.get(offer.url)} />)}</ul>
        </section>
      ))}
      {visible.length < offers.length && <button type="button" className="report-more" onClick={() => setIsFull(true)}>{`Voir ${offers.length - visible.length} autre${offers.length - visible.length > 1 ? 's' : ''}`}</button>}
      {/* Avec des offres, seule une raison particulière mérite une ligne (pause, aucune candidature…). */}
      {(offers.length ? notes.slice(1) : notes).map((note) => <p key={note} className="report-note">{note}</p>)}
      {sites > 0 && read < sites / 2 && <p className="report-note">Beaucoup de sites n’ont pas répondu : la prochaine recherche en montrera sans doute plus.</p>}
    </div>
  )
}
