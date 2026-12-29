import React, { useMemo, useState } from 'react'
import { ExternalLink, ImageDown, Loader2, Search, Trash2 } from 'lucide-react'
import { adminDataAction } from '../controllers/adminController'
import AppDialog from '../views/components/AppDialog'
import PosterDialog from './PosterDialog'
import { BarList, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, number, useAdminData } from './shared'

export default function Offers() {
  const { data, loading, error, reload, setData } = useAdminData('offers')
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('')
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [poster, setPoster] = useState(false)

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (data?.offers || []).filter((offer) => (!source || offer.source === source)
      && (!needle || `${offer.title} ${offer.company} ${offer.city}`.toLowerCase().includes(needle)))
  }, [data, query, source])

  const remove = async () => {
    setBusy(true)
    try {
      await adminDataAction({ action: 'deleteOffer', offerId: pending.id })
      setData((current) => ({ ...current, total: current.total - 1, offers: current.offers.filter((offer) => offer.id !== pending.id) }))
      setNotice(`Offre « ${pending.title} » retirée.`)
      setPending(null)
    } catch (removeError) {
      setNotice(removeError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Offres d’emploi" lede={data ? `${number.format(data.total)} offres dans le catalogue. Les 200 plus récentes sont listées ici.` : 'Le catalogue partagé par tous les utilisateurs.'}>
        <RefreshButton onClick={reload} loading={loading} />
        <button type="button" className="app-btn app-btn--primary app-btn--sm" onClick={() => setPoster(true)}><ImageDown size={15} aria-hidden="true" /> Affiche du jour</button>
      </PageHeader>
      {notice && <p className="adm-notice" role="status">{notice}</p>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-grid">
          <Panel title="Sources">
            <BarList items={Object.entries(data.sources).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))} empty="Aucune offre." />
          </Panel>

          <section className="adm-panel adm-panel--flush adm-span-2" aria-label="Liste des offres">
            <div className="adm-toolbar">
              <label className="adm-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Rechercher une offre</span>
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Poste, entreprise ou ville" />
              </label>
              <label className="adm-select">
                <span>Source</span>
                <select value={source} onChange={(event) => setSource(event.target.value)}>
                  <option value="">Toutes</option>
                  {Object.keys(data.sources).map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              </label>
            </div>
            <ul className="adm-rows adm-rows--padded">
              {shown.map((offer) => (
                <li key={offer.id}>
                  <span>
                    <strong>{offer.title}</strong>
                    <small>{[offer.company, offer.city || offer.country, offer.contract_type, offer.source].filter(Boolean).join(' · ')}</small>
                  </span>
                  <Since at={offer.published_at || offer.last_seen_at} empty="—" />
                  <span className="adm-row-actions">
                    <a className="adm-icon-btn" href={offer.url} target="_blank" rel="noopener noreferrer" title="Voir l’offre"><ExternalLink size={16} aria-hidden="true" /><span className="sr-only">Voir l’offre {offer.title}</span></a>
                    <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setPending(offer)} title="Retirer l’offre"><Trash2 size={16} aria-hidden="true" /><span className="sr-only">Retirer l’offre {offer.title}</span></button>
                  </span>
                </li>
              ))}
            </ul>
            {!shown.length && <p className="adm-state">Aucune offre ne correspond.</p>}
          </section>
        </div>
      )}
      {poster && <PosterDialog onClose={() => setPoster(false)} />}
      {pending && (
        <AppDialog
          title="Retirer cette offre du catalogue ?"
          description="Elle disparaît des offres proposées aux utilisateurs. Les candidatures déjà suivies sur cette offre sont conservées."
          onClose={() => setPending(null)}
          busy={busy}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPending(null)} disabled={busy}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={remove} disabled={busy}>
                {busy ? <Loader2 size={16} className="spin-animate" /> : <Trash2 size={16} />} Retirer l’offre
              </button>
            </>
          )}
        >
          <p className="adm-muted">{pending.title} · {pending.company}</p>
        </AppDialog>
      )}
    </>
  )
}
