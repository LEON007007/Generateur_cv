import React, { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2 } from 'lucide-react'
import { adminDataAction } from '../controllers/adminController'
import { TEMPLATE_CATALOG, TEMPLATE_PREVIEWS, applyTemplateSettings } from '../models/templateCatalog'
import { ErrorBox, Loading, PageHeader, RefreshButton, number, useAdminData } from './shared'


function TemplateRow({ template, index, count, usage, busy, onSave, onMove }) {
  const [title, setTitle] = useState(template.setting.title || '')
  const [badge, setBadge] = useState(template.setting.badge || '')
  const dirty = title !== (template.setting.title || '') || badge !== (template.setting.badge || '')

  return (
    <li className={`adm-tpl${template.hidden ? ' is-hidden' : ''}`}>
      <img src={TEMPLATE_PREVIEWS[template.id]} alt="" loading="lazy" className="adm-tpl-thumb" />
      <div className="adm-tpl-body">
        <div className="adm-tpl-head">
          <span className="adm-tpl-rank">{index + 1}</span>
          <strong>{template.title}</strong>
          {template.badge && <span className="adm-pill">{template.badge}</span>}
          {template.hidden && <span className="adm-pill adm-pill--banned">Masqué</span>}
        </div>
        <p className="adm-muted">{template.category} · {number.format(usage)} CV {usage > 1 ? 'l’utilisent' : 'l’utilise'}</p>
        <form className="adm-tpl-form" onSubmit={(event) => { event.preventDefault(); onSave({ title, badge }) }}>
          <label><span>Nom affiché</span><input value={title} maxLength={80} placeholder={template.defaultTitle} onChange={(event) => setTitle(event.target.value)} /></label>
          <label><span>Badge</span><input value={badge} maxLength={30} placeholder={template.defaultBadge || 'Aucun'} onChange={(event) => setBadge(event.target.value)} /></label>
          <button type="submit" className="app-btn app-btn--primary app-btn--sm" disabled={!dirty || busy}>Enregistrer</button>
        </form>
      </div>
      <div className="adm-tpl-actions">
        <button type="button" className="adm-icon-btn" disabled={busy || index === 0} onClick={() => onMove(-1)} title="Monter"><ArrowUp size={16} aria-hidden="true" /><span className="sr-only">Monter {template.title}</span></button>
        <button type="button" className="adm-icon-btn" disabled={busy || index === count - 1} onClick={() => onMove(1)} title="Descendre"><ArrowDown size={16} aria-hidden="true" /><span className="sr-only">Descendre {template.title}</span></button>
        <button type="button" className="app-btn app-btn--ghost app-btn--sm" disabled={busy} onClick={() => onSave({ hidden: !template.hidden })}>
          {busy ? <Loader2 size={14} className="spin-animate" aria-hidden="true" /> : template.hidden ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
          {template.hidden ? 'Afficher' : 'Masquer'}
        </button>
      </div>
    </li>
  )
}

export default function Templates() {
  const { data, loading, error, reload, setData } = useAdminData('templates')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  // Tous les modèles, masqués compris, dans l'ordre affiché sur le site.
  const all = useMemo(() => {
    const settings = data?.settings || []
    const byId = new Map(settings.map((setting) => [setting.template_id, setting]))
    const defaults = new Map(TEMPLATE_CATALOG.map((template) => [template.id, template]))
    return applyTemplateSettings(TEMPLATE_CATALOG, settings, { includeHidden: true }).map((template) => ({
      ...template,
      setting: byId.get(template.id) || {},
      defaultTitle: defaults.get(template.id).title,
      defaultBadge: defaults.get(template.id).badge
    }))
  }, [data])

  const save = async (rows, message) => {
    setBusy(true)
    setNotice('')
    try {
      for (const row of rows) await adminDataAction({ action: 'template', ...row })
      setData((current) => {
        const settings = new Map((current?.settings || []).map((setting) => [setting.template_id, setting]))
        for (const row of rows) settings.set(row.templateId, { template_id: row.templateId, hidden: row.hidden, position: row.position, title: row.title || null, badge: row.badge || null })
        return { ...current, settings: [...settings.values()] }
      })
      setNotice(message)
    } catch (saveError) {
      setNotice(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  // Chaque modification renvoie la ligne complète (le serveur remplace la ligne du modèle).
  const rowFor = (template, changes = {}) => ({
    templateId: template.id,
    hidden: template.hidden,
    position: Number.isInteger(template.setting.position) ? template.setting.position : null,
    title: template.setting.title || '',
    badge: template.setting.badge || '',
    ...changes
  })

  const move = (index, step) => {
    const order = [...all]
    const [moved] = order.splice(index, 1)
    order.splice(index + step, 0, moved)
    save(order.map((template, position) => rowFor(template, { position })), 'Ordre enregistré. Il s’applique tout de suite sur le site.')
  }

  return (
    <>
      <PageHeader title="Modèles de CV" lede="L’ordre, les noms et les badges s’appliquent tout de suite à la page Modèles et à l’éditeur. Un modèle masqué reste utilisable par ceux qui l’ont déjà choisi.">
        <RefreshButton onClick={reload} loading={loading} />
      </PageHeader>
      {notice && <p className="adm-notice" role="status">{notice}</p>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <ol className="adm-tpls">
          {all.map((template, index) => (
            <TemplateRow
              key={`${template.id}-${template.setting.title || ''}-${template.setting.badge || ''}`}
              template={template}
              index={index}
              count={all.length}
              usage={data.usage[template.id] || 0}
              busy={busy}
              onMove={(step) => move(index, step)}
              onSave={(changes) => save([rowFor(template, changes)], changes.hidden === undefined ? `« ${changes.title || template.defaultTitle} » enregistré.` : changes.hidden ? `« ${template.title} » est masqué sur le site.` : `« ${template.title} » est de nouveau visible.`)}
            />
          ))}
        </ol>
      )}
    </>
  )
}
