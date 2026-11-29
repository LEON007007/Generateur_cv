import React, { useState, useEffect } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { 
  faXmark, 
  faKey, 
  faArrowUpRightFromSquare, 
  faCircleCheck, 
  faCircleExclamation, 
  faWandMagicSparkles, 
  faShieldHalved, 
  faCopy, 
  faCheck, 
  faTrashCan, 
  faCircleQuestion,
  faMicrochip,
  faArrowRight,
  faArrowsRotate
} from '@fortawesome/free-solid-svg-icons'

export default function GeminiApiKeyModal({ isOpen, onClose, onKeySaved }) {
  const [apiKey, setApiKey] = useState('')
  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState(null) // { success: boolean, message: string }
  const [copiedLink, setCopiedLink] = useState(false)
  const [activeStep, setActiveStep] = useState(1)

  useEffect(() => {
    if (isOpen) {
      const stored = localStorage.getItem('douzcv_gemini_api_key') || ''
      setApiKey(stored)
      setTestResult(stored ? { success: true, message: 'Clé active enregistrée dans votre navigateur' } : null)
      setIsTesting(false)
      setActiveStep(stored ? 3 : 1)
    }
  }, [isOpen])

  if (!isOpen) return null

  // Test API Key against Google Gemini Endpoint
  const handleTestAndSave = async () => {
    const keyToTest = apiKey.trim()
    if (!keyToTest) {
      setTestResult({ success: false, message: 'Veuillez saisir votre clé API Google Gemini.' })
      return
    }

    setIsTesting(true)
    setTestResult(null)

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${keyToTest}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Reponds "OK"' }] }]
          })
        }
      )

      const data = await response.json()

      if (!response.ok || data.error) {
        throw new Error(data.error?.message || 'Clé API invalide ou non autorisée par Google.')
      }

      // Key is valid! Save to localStorage
      localStorage.setItem('douzcv_gemini_api_key', keyToTest)
      setTestResult({
        success: true,
        message: 'Félicitations ! Votre clé API Google Gemini est 100% opérationnelle.'
      })
      if (onKeySaved) onKeySaved(keyToTest)
    } catch (err) {
      setTestResult({
        success: false,
        message: `Échec de validation : ${err.message || 'Vérifiez la clé saisie et votre connexion internet.'}`
      })
    } finally {
      setIsTesting(false)
    }
  }

  const handleRemoveKey = () => {
    localStorage.removeItem('douzcv_gemini_api_key')
    setApiKey('')
    setTestResult({ success: false, message: 'Clé supprimée. Le mode assistant intelligent par défaut est actif.' })
    if (onKeySaved) onKeySaved('')
  }

  const copyStudioUrl = () => {
    navigator.clipboard.writeText('https://aistudio.google.com/app/apikey')
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2500)
  }

  return (
    <div 
      className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-[560px] w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Google Coral/Indigo Gradient Accent */}
        <div className="p-4 sm:p-6 bg-gradient-to-br from-[#1B3041] to-[#0F172A] text-white flex items-center justify-between border-b border-slate-700/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-[var(--color-coral)] text-lg">
              <FontAwesomeIcon icon={faWandMagicSparkles} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
                Guide d'activation Clé Gemini IA
              </h2>
              <p className="text-xs text-slate-400">
                Obtenez votre clé API officielle en 3 étapes (100% Gratuit)
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <FontAwesomeIcon icon={faXmark} className="text-base" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          
          {/* 3 Step Interactive Workflow Cards */}
          <div className="space-y-3">
            
            {/* ÉTAPE 1 */}
            <div className={`p-3.5 rounded-xl border transition-all ${
              activeStep === 1 ? 'bg-rose-50/40 border-[var(--color-coral)] shadow-sm' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className={`w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${
                    activeStep === 1 ? 'bg-[var(--color-coral)]' : 'bg-slate-500'
                  }`}>
                    1
                  </span>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 mb-0.5">
                      Accédez à Google AI Studio
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Connectez-vous avec votre compte Google sur la plateforme officielle.
                    </p>
                  </div>
                </div>

                <a 
                  href="https://aistudio.google.com/app/apikey" 
                  target="_blank" 
                  rel="noreferrer"
                  className="btn-primary text-xs px-3 py-1.5 font-bold inline-flex items-center gap-1.5 shrink-0 shadow-sm"
                  onClick={() => setActiveStep(2)}
                >
                  <span>Google AI Studio</span>
                  <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[10px]" />
                </a>
              </div>
            </div>

            {/* ÉTAPE 2 */}
            <div className={`p-3.5 rounded-xl border transition-all ${
              activeStep === 2 ? 'bg-rose-50/40 border-[var(--color-coral)] shadow-sm' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-start gap-3">
                <span className={`w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${
                  activeStep === 2 ? 'bg-[var(--color-coral)]' : 'bg-slate-500'
                }`}>
                  2
                </span>
                <div className="flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 mb-0.5">
                    Créez votre clé en 1 clic
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed mb-2">
                    Cliquez sur <strong>"Create API key"</strong>, sélectionnez un projet (ou créez-en un nouveau), puis copiez la clé générée.
                  </p>
                  <button
                    type="button"
                    onClick={copyStudioUrl}
                    className="text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 px-2.5 py-1 rounded inline-flex items-center gap-1.5"
                  >
                    <FontAwesomeIcon icon={copiedLink ? faCheck : faCopy} className={copiedLink ? 'text-emerald-600' : ''} />
                    <span>{copiedLink ? 'Lien copié !' : 'Copier l\'adresse directe'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ÉTAPE 3 */}
            <div className={`p-3.5 rounded-xl border transition-all ${
              activeStep === 3 ? 'bg-rose-50/40 border-[var(--color-coral)] shadow-sm' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-start gap-3">
                <span className={`w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${
                  activeStep === 3 ? 'bg-[var(--color-coral)]' : 'bg-slate-500'
                }`}>
                  3
                </span>
                <div className="flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 mb-0.5">
                    Collez et activez votre clé
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed mb-3">
                    Votre clé est stockée localement dans votre navigateur pour une confidentialité maximale.
                  </p>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input 
                          type="password" 
                          value={apiKey} 
                          onChange={(e) => setApiKey(e.target.value)}
                          placeholder="AIzaSy..." 
                          className="input-field text-xs pl-8 w-full"
                        />
                        <FontAwesomeIcon icon={faKey} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                      </div>
                      <button 
                        type="button" 
                        onClick={handleTestAndSave}
                        disabled={isTesting || !apiKey.trim()}
                        className="btn-primary text-xs px-4 py-2 font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                      >
                        <FontAwesomeIcon icon={isTesting ? faArrowsRotate : faCheck} spin={isTesting} />
                        <span>{isTesting ? 'Test...' : 'Valider'}</span>
                      </button>
                    </div>

                    {apiKey && (
                      <button
                        type="button"
                        onClick={handleRemoveKey}
                        className="text-xs text-rose-600 hover:text-rose-700 font-semibold inline-flex items-center gap-1"
                      >
                        <FontAwesomeIcon icon={faTrashCan} />
                        <span>Supprimer la clé enregistrée</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Test & Validation Result Banner */}
          {testResult && (
            <div className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
              testResult.success 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              <FontAwesomeIcon 
                icon={testResult.success ? faCircleCheck : faCircleExclamation} 
                className={`text-base shrink-0 ${testResult.success ? 'text-emerald-600' : 'text-rose-600'}`} 
              />
              <span className="font-semibold">{testResult.message}</span>
            </div>
          )}

          {/* Privacy & Security Guarantee */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs text-slate-600">
            <FontAwesomeIcon icon={faShieldHalved} className="text-slate-500 text-sm shrink-0" />
            <span>
              <strong>Confidentialité garantie :</strong> Votre clé ne transite par aucun serveur intermédiaire.
            </span>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex justify-end">
          <button 
            type="button" 
            onClick={onClose} 
            className="btn-secondary text-xs font-semibold px-4 py-2"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  )
}
