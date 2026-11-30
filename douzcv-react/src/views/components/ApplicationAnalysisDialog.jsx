import React from 'react'
import { X } from 'lucide-react'

/** Résultat de l'évaluation IA « CV ↔ offre », avec application des propositions au CV. */
export default function ApplicationAnalysisDialog({ application, onClose, onApply }) {
  const analysis = application?.analysis
  if (!analysis) return null

  return (
    <div className="application-dialog-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="application-dialog" role="dialog" aria-modal="true" aria-labelledby="application-analysis-title">
        <button type="button" className="application-close-button" aria-label="Fermer l’analyse" onClick={onClose}><X size={19} /></button>
        <p className="applications-eyebrow">Analyse CV · Offre</p>
        <h2 id="application-analysis-title">Compatibilité : {analysis.score}/100</h2>
        <p className="application-analysis-summary">{analysis.summary}</p>
        <div className="application-analysis-columns">
          <div><h3>Points correspondants</h3>{analysis.strengths.length ? <ul>{analysis.strengths.map((item, index) => <li key={`strength-${index}`}>{item}</li>)}</ul> : <p>Aucun point listé.</p>}</div>
          <div><h3>À renforcer</h3>{analysis.gaps.length ? <ul>{analysis.gaps.map((item, index) => <li key={`gap-${index}`}>{item}</li>)}</ul> : <p>Aucun écart majeur relevé.</p>}</div>
        </div>
        <h3>Propositions pour le CV</h3>
        <dl className="application-suggestions">
          {analysis.suggestedTitle && <><dt>Titre professionnel</dt><dd>{analysis.suggestedTitle}</dd></>}
          {analysis.suggestedSummary && <><dt>Résumé</dt><dd>{analysis.suggestedSummary}</dd></>}
          {analysis.suggestedSkills?.length > 0 && <><dt>Compétences à mettre en avant</dt><dd>{analysis.suggestedSkills.join(' · ')}</dd></>}
          {analysis.experienceRewrites?.map((rewrite, index) => <React.Fragment key={`rewrite-${index}`}><dt>Expérience {rewrite.index + 1}</dt><dd>{rewrite.text}</dd></React.Fragment>)}
          {!analysis.suggestedTitle && !analysis.suggestedSummary && !analysis.suggestedSkills?.length && !analysis.experienceRewrites?.length && <dd>Aucune reformulation proposée.</dd>}
        </dl>
        <p className="application-disclaimer">Vérifiez les propositions. Votre CV ne sera modifié qu’après confirmation.</p>
        <div className="application-dialog-actions">
          <button type="button" className="applications-secondary-button" onClick={onClose}>Annuler</button>
          <button type="button" className="applications-primary-button" onClick={() => onApply(application)}>Appliquer au CV</button>
        </div>
      </section>
    </div>
  )
}
