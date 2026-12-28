import React from 'react'
import { ArrowUpRight, Send } from 'lucide-react'
import { readReport, SEND_STATUS } from '../../models/morningReport'

/** Rapport du matin : chiffres, offres en cartes, puis informations. `sends` : candidatures automatiques du compte. */
export default function MorningReportCard({ report, sends = [] }) {
  const { read, sites, failed, notes } = readReport(report)
  const offers = report.offers || []
  const byUrl = new Map(sends.map((send) => [send.url, send]))
  const applied = offers.filter((offer) => byUrl.has(offer.url) && byUrl.get(offer.url).status !== 'review').length

  return (
    <div className="report">
      <dl className="report-figures">
        <div className={offers.length ? 'is-strong' : ''}><dt>{offers.length > 1 ? 'offres pour vous' : 'offre pour vous'}</dt><dd>{offers.length}</dd></div>
        <div><dt>{applied > 1 ? 'candidatures automatiques' : 'candidature automatique'}</dt><dd>{applied}</dd></div>
        {sites > 0 && (
          <div className={read < sites / 2 ? 'is-low' : ''}>
            <dt>sites lus</dt><dd>{read}<small>/{sites}</small></dd>
            <span className="report-sites" aria-hidden="true">{Array.from({ length: sites }, (_, index) => <i key={index} className={index < read ? 'is-read' : ''} />)}</span>
          </div>
        )}
      </dl>

      {offers.length > 0 && (
        <ul className="report-offers">
          {offers.map((offer) => {
            const send = byUrl.get(offer.url)
            return (
              <li key={offer.id}>
                <span className="report-score" style={{ '--score': offer.score }}><strong>{offer.score}</strong><span className="sr-only"> sur 100</span></span>
                <div>
                  <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.title} <ArrowUpRight size={15} aria-hidden="true" /></a>
                  <p>{[offer.company, offer.city, offer.source].filter(Boolean).join(', ')}</p>
                </div>
                {send
                  ? <span className={`report-tag is-${send.status}`}><Send size={13} aria-hidden="true" /> {SEND_STATUS[send.status]}{send.mode === 'test' ? ' (essai)' : ''}</span>
                  : <span className="report-tag">À vous de postuler</span>}
              </li>
            )
          })}
        </ul>
      )}

      {notes.map((note) => <p key={note} className="report-note">{note}</p>)}
      {failed.length > 0 && (
        <details className="report-failed">
          <summary>{failed.length} site{failed.length > 1 ? 's' : ''} sans réponse</summary>
          <p>{failed.join(', ')}. C’est souvent passager : ils sont relus au prochain passage.</p>
        </details>
      )}
    </div>
  )
}
