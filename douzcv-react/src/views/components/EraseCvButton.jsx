import React, { useEffect, useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { hasCvData, useCVStore } from '../../models/cvStore'
import AppDialog from './AppDialog'

/** « Vider le CV » (éditeur) : efface les informations de l'ancien CV, qui restent sinon quand on change de modèle. */
export default function EraseCvButton() {
  const hasData = useCVStore(hasCvData)
  const eraseDraft = useCVStore((state) => state.eraseDraft)
  const [isAsking, setIsAsking] = useState(false)
  const [isErased, setIsErased] = useState(false)

  useEffect(() => {
    if (!isErased) return undefined
    const timer = window.setTimeout(() => setIsErased(false), 5000)
    return () => window.clearTimeout(timer)
  }, [isErased])

  return (
    <>
      {hasData && (
        <div className="cv-erase">
          <p><strong>Vous faites un nouveau CV ?</strong> Effacez les informations de l’ancien.</p>
          <button type="button" className="app-btn app-btn--danger" onClick={() => setIsAsking(true)}>
            <Trash2 size={18} aria-hidden="true" /> Vider le CV
          </button>
        </div>
      )}

      {isAsking && (
        <AppDialog
          title="Vider ce CV ?"
          description="Tout ce qui est écrit ici sera effacé pour toujours : vos informations, votre photo, vos expériences, vos formations, vos compétences, vos langues et la lettre de motivation. Pour garder ce CV, enregistrez-le d’abord dans Mes CV. Les CV déjà rangés dans Mes CV ne changent pas."
          onClose={() => setIsAsking(false)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setIsAsking(false)}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={() => { eraseDraft(); setIsAsking(false); setIsErased(true) }}>
                <Trash2 size={16} aria-hidden="true" /> Tout effacer
              </button>
            </>
          )}
        />
      )}

      {isErased && (
        <div className="app-toast" role="status">
          <Check size={18} aria-hidden="true" />
          <span>C’est vide. Vous pouvez écrire votre nouveau CV.</span>
        </div>
      )}
    </>
  )
}
