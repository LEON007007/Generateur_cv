import React from 'react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'

/** Où en est un CV inachevé : barre, pourcentage et ce qu'il reste à remplir (cadenas et Mes CV). */
export default function CvProgress({ cv }) {
  const { percent, checks } = getCvCompleteness(cv)
  return (
    <div className="cv-progress">
      <div className="cv-progress-bar"><span style={{ width: `${percent}%` }} /></div>
      <p><strong>{`Rempli à ${percent} %.`}</strong> <span>Il manque :</span></p>
      <ul>{checks.filter((check) => !check.ok).map((check) => <li key={check.id}>{check.label}</li>)}</ul>
    </div>
  )
}
