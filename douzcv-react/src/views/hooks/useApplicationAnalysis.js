import { useState } from 'react'
import { useCVStore } from '../../models/cvStore'
import { analyzeJobMatch, buildCandidateProfile } from '../../controllers/applicationController'

/** Évaluation IA d'une candidature (CV ↔ offre), partagée par « Mes candidatures » et « Suivi ». */
export function useApplicationAnalysis() {
  const { personalInfo, experiences, education, skills, languages, updateApplication, applyJobSuggestions } = useCVStore()
  const [analyzingId, setAnalyzingId] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [reviewingId, setReviewingId] = useState('')

  const analyze = async (application) => {
    setAnalyzingId(application.id)
    setAnalysisError('')
    try {
      const analysis = await analyzeJobMatch({
        application,
        profile: buildCandidateProfile({ personalInfo, experiences, education, skills, languages })
      })
      updateApplication(application.id, { analysis })
      setReviewingId(application.id)
    } catch (error) {
      setAnalysisError(`Évaluation IA impossible : ${error.message || 'réessayez plus tard.'}`)
    } finally {
      setAnalyzingId('')
    }
  }

  const applySuggestion = (application) => {
    if (!application?.analysis) return
    applyJobSuggestions(application.analysis)
    updateApplication(application.id, { appliedToCVAt: new Date().toISOString() })
    setReviewingId('')
  }

  return { analyzingId, analysisError, setAnalysisError, reviewingId, setReviewingId, analyze, applySuggestion }
}
