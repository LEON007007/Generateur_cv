import React from 'react'
import { Trash2 } from 'lucide-react'
import { useConfirm } from '../../models/confirmStore'
import AppDialog from './AppDialog'

const close = () => useConfirm.setState({ asked: null })

/** Petite fenêtre « Supprimer … ? » de toute l'application (voir askRemoval). */
export default function ConfirmDialog() {
  const asked = useConfirm((state) => state.asked)
  if (!asked) return null
  return (
    <AppDialog
      title={asked.title.replace(' ?', '\u00a0?')}
      description={asked.text}
      onClose={close}
      footer={(
        <>
          <button type="button" className="app-btn app-btn--ghost relief" data-autofocus onClick={close}>Annuler</button>
          <button type="button" className="app-btn app-btn--danger relief relief--red" onClick={() => { close(); asked.run() }}><Trash2 size={16} aria-hidden="true" /> {asked.label}</button>
        </>
      )}
    />
  )
}
