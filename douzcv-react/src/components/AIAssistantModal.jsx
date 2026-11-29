import React, { useState, useEffect } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { 
  faWandMagicSparkles, 
  faXmark, 
  faKey, 
  faCheck, 
  faCopy, 
  faArrowsRotate, 
  faPenNib, 
  faBullseye, 
  faMicrochip, 
  faCircleCheck, 
  faSpellCheck, 
  faCircleExclamation 
} from '@fortawesome/free-solid-svg-icons'
import { generateWithGemini } from '../services/geminiService'

// Helper to strip HTML tags and decode entities for clean display and prompts
const stripHtml = (html) => {
  if (!html) return ''
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

export default function AIAssistantModal({ 
  isOpen, 
  onClose, 
  onApplyText, 
  initialPrompt = '', 
  currentText = '', 
  userRole = '', 
  sectionType = 'summary',
  title = 'Assistant IA Gemini' 
}) {
  const [prompt, setPrompt] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [showKeyInput, setShowKeyInput] = useState(false)
  const [keySaveMessage, setKeySaveMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [generatedText, setGeneratedText] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const cleanText = stripHtml(currentText)

  // Sync state whenever modal opens or props change
  useEffect(() => {
    if (isOpen) {
      const storedKey = localStorage.getItem('douzcv_gemini_api_key') || import.meta.env.VITE_GEMINI_API_KEY || ''
      setApiKey(storedKey)

      const textForPrompt = stripHtml(currentText)
      if (initialPrompt) {
        setPrompt(stripHtml(initialPrompt))
      } else if (textForPrompt) {
        setPrompt(textForPrompt)
      } else {
        setPrompt('')
      }
    }
  }, [isOpen, initialPrompt, currentText])

  if (!isOpen) return null

  const isKeyConnected = Boolean(apiKey.trim())

  const handleSaveApiKey = () => {
    const trimmed = apiKey.trim()
    if (trimmed) {
      localStorage.setItem('douzcv_gemini_api_key', trimmed)
      setKeySaveMessage('Clé API enregistrée avec succès.')
      setTimeout(() => {
        setKeySaveMessage('')
        setShowKeyInput(false)
      }, 1500)
    } else {
      localStorage.removeItem('douzcv_gemini_api_key')
      setKeySaveMessage('Clé supprimée.')
      setTimeout(() => setKeySaveMessage(''), 1500)
    }
  }

  const handleGenerate = async (customPrompt) => {
    const finalPrompt = customPrompt || prompt
    if (!finalPrompt.trim()) {
      setError('Veuillez saisir des instructions ou choisir une suggestion.')
      return
    }

    setIsLoading(true)
    setError('')
    setGeneratedText('')
    setCopied(false)

    try {
      let roleContext = userRole ? `Pour un profil de : ${userRole}. ` : ''
      let sectionInstruction = ''

      if (sectionType === 'experience') {
        sectionInstruction = 'Format attendu : liste à puces percutante commençant par des verbes d\'action avec réalisations chiffrées, maximum 3-5 points.'
      } else if (sectionType === 'education') {
        sectionInstruction = 'Format attendu : mention des compétences acquises, spécialités et projets majeurs.'
      } else if (sectionType === 'skills') {
        sectionInstruction = 'Format attendu : compétences séparées par des virgules ou courtes lignes avec niveau de maîtrise.'
      } else {
        sectionInstruction = 'Format attendu : paragraphe percutant de 3 à 4 lignes soulignant l\'expérience et la valeur ajoutée.'
      }

      const fullPrompt = `${roleContext}${sectionInstruction}\n\nDemande de l'utilisateur : ${finalPrompt}`

      const result = await generateWithGemini(fullPrompt, apiKey)
      setGeneratedText(result)
    } catch (err) {
      setError(err.message || 'Une erreur est survenue lors de la génération avec Gemini.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCopy = () => {
    if (generatedText) {
      navigator.clipboard.writeText(generatedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleApply = () => {
    if (generatedText) {
      // Transform plain text or markdown bullets to clean HTML for the rich text editor
      let formattedHtml = generatedText
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0)
        .map(line => {
          if (line.startsWith('•') || line.startsWith('-') || line.startsWith('*')) {
            return `<li>${line.replace(/^[•\-\*]\s*/, '')}</li>`
          }
          return `<p>${line}</p>`
        })
        .join('')

      if (formattedHtml.includes('<li>')) {
        formattedHtml = `<ul>${formattedHtml.replace(/<p><li>/g, '<li>').replace(/<\/li><\/p>/g, '</li>')}</ul>`
      }

      onApplyText(formattedHtml)
      onClose()
    }
  }

  // Smart suggestions tailored to sectionType
  const getQuickActions = () => {
    const role = userRole || 'Professionnel'
    const hasText = Boolean(cleanText && cleanText.length > 10)

    if (sectionType === 'experience') {
      return [
        {
          label: "Formuler avec verbes d'action & résultats chiffrés",
          icon: faBullseye,
          prompt: hasText 
            ? `Réécris cette expérience de ${role} sous forme de 3-4 puces percutantes avec verbes d'action au passé et résultats quantifiés :\n"${cleanText}"`
            : `Rédige 3 accomplissements percutants avec résultats mesurables pour un poste de ${role}.`
        },
        {
          label: "Sublimer la formulation actuelle",
          icon: faPenNib,
          prompt: hasText
            ? `Sublime et professionnalise la syntaxe et le vocabulaire de cette expérience de ${role} pour un impact maximal :\n"${cleanText}"`
            : `Rédige 3 accomplissements majeurs démontrant le leadership et la rigueur d'un ${role}.`
        },
        {
          label: "Suggérer compétences techniques",
          icon: faMicrochip,
          prompt: `Génère une liste de 6 compétences clés et outils incontournables pour un ${role}.`
        },
        {
          label: "Corriger l'orthographe & le style",
          icon: faSpellCheck,
          prompt: hasText
            ? `Corrige toute faute et perfectionne le style de ce texte pour un CV professionnel :\n"${cleanText}"`
            : `Rédige une description d'expérience percutante pour un ${role} de haut niveau.`
        }
      ]
    }

    if (sectionType === 'skills') {
      return [
        {
          label: "Top 8 compétences les plus recherchées",
          icon: faMicrochip,
          prompt: `Génère les 8 compétences clés techniques et stratégiques les plus valorisées pour un ${role} en 2026.`
        },
        {
          label: "Compétences managériales & Leadership",
          icon: faBullseye,
          prompt: `Génère 6 compétences comportementales et de leadership essentielles pour un ${role}.`
        },
        {
          label: "Outils & Méthodologies agiles",
          icon: faPenNib,
          prompt: `Génère une sélection de 6 méthodologies et outils modernes indispensables pour un ${role}.`
        },
        {
          label: "Compétences transverses & stratégie",
          icon: faSpellCheck,
          prompt: `Propose 6 compétences analytiques et stratégiques à forte valeur ajoutée pour un ${role}.`
        }
      ]
    }

    // Default: Summary
    return [
      {
        label: hasText ? "Sublimer mon résumé actuel" : "Rédiger un résumé captivant",
        icon: faPenNib,
        prompt: hasText 
          ? `Perfectionne ce résumé professionnel pour un ${role} en le rendant ultra-percutant, fluide et orienté résultats :\n"${cleanText}"`
          : `Rédige un résumé professionnel captivant et structuré de 3-4 lignes pour un ${role}, mettant en avant l'expérience, les forces stratégiques et la création de valeur.`
      },
      {
        label: "Accroche orientée performance & leadership",
        icon: faBullseye,
        prompt: `Rédige un profil professionnel percutant de 3 lignes axé sur le leadership, l'atteinte d'objectifs ambitieux et l'excellence opérationnelle pour un ${role}.`
      },
      {
        label: "Suggérer compétences clés",
        icon: faMicrochip,
        prompt: `Liste les 6 compétences fondamentales et stratégiques pour un ${role}.`
      },
      {
        label: "Corriger la syntaxe & le vocabulaire",
        icon: faSpellCheck,
        prompt: hasText
          ? `Corrige et rehausse le niveau de langue de ce texte pour un CV exécutif :\n"${cleanText}"`
          : `Rédige une présentation de profil professionnel haut de gamme pour un ${role}.`
      }
    ]
  }

  const quickActions = getQuickActions()

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-[640px] max-h-[92vh] sm:max-h-[88vh] bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-rose-50 text-[var(--color-coral)] flex items-center justify-center text-lg">
              <FontAwesomeIcon icon={faWandMagicSparkles} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">
                {userRole ? `Ciblé pour : ${userRole}` : 'Optimisé par Google Gemini'}
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <FontAwesomeIcon icon={faXmark} className="text-lg" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* Gemini API Status & Connection Bar */}
          <div className={`p-3 rounded-xl border flex items-center justify-between flex-wrap gap-2 text-xs font-semibold ${
            isKeyConnected ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}>
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={isKeyConnected ? faCircleCheck : faCircleExclamation} className={isKeyConnected ? 'text-emerald-600' : 'text-amber-600'} />
              <span>{isKeyConnected ? 'Clé API Gemini connectée' : 'Clé API non connectée'}</span>
            </div>

            <button 
              type="button" 
              onClick={() => setShowKeyInput(!showKeyInput)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 font-semibold shadow-sm hover:bg-slate-50"
            >
              <FontAwesomeIcon icon={faKey} style={{ color: 'var(--color-coral)' }} />
              <span>{showKeyInput ? 'Masquer' : (isKeyConnected ? 'Modifier' : 'Ajouter une clé')}</span>
            </button>
          </div>

          {/* API Key Input Form */}
          {showKeyInput && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <FontAwesomeIcon icon={faKey} style={{ color: 'var(--color-coral)' }} />
                <span>Clé API Google Gemini</span>
              </label>
              <div className="flex gap-2">
                <input 
                  type="password" 
                  value={apiKey} 
                  onChange={(e) => setApiKey(e.target.value)} 
                  placeholder="Collez votre clé API Gemini (Google AI Studio)" 
                  className="input-field text-xs flex-1" 
                />
                <button 
                  type="button" 
                  onClick={handleSaveApiKey} 
                  className="btn-primary text-xs px-3 py-2 shrink-0"
                >
                  Enregistrer
                </button>
              </div>
              {keySaveMessage && (
                <p className="text-[11px] font-semibold text-emerald-600">{keySaveMessage}</p>
              )}
            </div>
          )}

          {/* Quick Action Suggestions */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Suggestions instantanées
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {quickActions.map((action, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleGenerate(action.prompt)}
                  disabled={isLoading}
                  className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[var(--color-coral)] bg-slate-50/60 hover:bg-rose-50/30 text-left transition-all group disabled:opacity-50"
                >
                  <FontAwesomeIcon icon={action.icon} className="mt-0.5 text-xs text-slate-400 group-hover:text-[var(--color-coral)] shrink-0" />
                  <span className="text-xs font-semibold text-slate-700 group-hover:text-slate-900 leading-snug">
                    {action.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Instruction Textarea */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Ou décrivez votre besoin sur-mesure
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ex: Rends ce profil plus dynamique et ajoute une mention sur la conduite du changement..."
              rows={3}
              className="input-field text-xs w-full resize-y"
            />
          </div>

          {/* Error display */}
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <FontAwesomeIcon icon={faCircleExclamation} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Generate Button */}
          <button
            type="button"
            onClick={() => handleGenerate()}
            disabled={isLoading || !prompt.trim()}
            className="btn-primary w-full py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50"
          >
            <FontAwesomeIcon icon={isLoading ? faArrowsRotate : faWandMagicSparkles} spin={isLoading} />
            <span>{isLoading ? 'Génération IA en cours...' : 'Générer avec Gemini'}</span>
          </button>

          {/* Result Output Block */}
          {generatedText && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faCheck} className="text-emerald-600" />
                  Proposition de l'IA
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-xs text-slate-600 hover:text-slate-900 font-semibold flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200"
                >
                  <FontAwesomeIcon icon={copied ? faCheck : faCopy} className={copied ? 'text-emerald-600' : ''} />
                  <span>{copied ? 'Copié !' : 'Copier'}</span>
                </button>
              </div>

              <div className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap max-h-48 overflow-y-auto bg-white p-3 rounded-lg border border-slate-200/80">
                {generatedText}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleApply}
                  className="btn-primary flex-1 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Insérer dans mon CV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerate()}
                  disabled={isLoading}
                  className="btn-secondary px-3 py-2 text-xs font-semibold flex items-center gap-1.5"
                  title="Régénérer une autre version"
                >
                  <FontAwesomeIcon icon={faArrowsRotate} />
                  <span className="hidden sm:inline">Autre version</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
