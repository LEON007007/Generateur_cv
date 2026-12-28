import React, { useState } from 'react'
import { Loader2, RotateCcw, Check, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react'
import { generateWithGemini } from '../../controllers/geminiController'

function formatPlainTextToHtml(text) {
  if (!text) return ''
  if (text.includes('<p>') || text.includes('<ul>')) return text

  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
  const hasBullets = lines.some(l => l.startsWith('•') || l.startsWith('-') || l.startsWith('*'))

  if (hasBullets) {
    const listItems = lines.map(line => {
      const clean = line.replace(/^[•\-*]\s*/, '').trim()
      return `<li>${clean}</li>`
    }).join('')
    return `<ul>${listItems}</ul>`
  }

  return lines.map(l => `<p>${l}</p>`).join('')
}

function stripHtml(html) {
  if (!html) return ''
  return html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim()
}

export default function InlineAIAssistant({
  currentText = '',
  onApply,
  userRole = 'Professionnel',
  contextType = 'summary',
  extraContext = '',
  systemInstruction,
  placeholder = 'Ex: accentuer l\'impact managérial et les chiffres clés...',
  // 'bare' : sans cadre, retouches en pastilles discrètes (page Lettre, déjà dans une carte).
  variant = 'boxed'
}) {
  const bare = variant === 'bare'
  const [customPrompt, setCustomPrompt] = useState('')
  const [isExpanded, setIsExpanded] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [previousText, setPreviousText] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')

  const cleanCurrent = contextType === 'coverLetter'
    ? (currentText || '').trim()
    : stripHtml(currentText)
  const hasContent = cleanCurrent.length > 0

  // ── Presets ──────────────────────────────────────────────────────────────
  const getPresets = () => {
    if (contextType === 'summary') {
      return [
        {
          id: 'enhance',
          icon: 'fa-solid fa-wand-magic-sparkles',
          label: hasContent ? 'Sublimer le résumé' : 'Rédiger un résumé percutant',
          prompt: hasContent
            ? `Réécris ce résumé de CV (${userRole}) en 2 à 4 phrases qui donnent envie de rencontrer la personne, avec les mêmes faits :\n"${cleanCurrent}"`
            : `Écris un résumé de CV de 2 ou 3 phrases pour ce métier : ${userRole}. Tu ne connais que le métier : dis ce que l'on y fait et ce que l'on y apporte, sans durée, chiffre ni diplôme.`
        },
        {
          id: 'leadership',
          icon: 'fa-solid fa-bullseye',
          label: 'Montrer mon rôle de responsable',
          prompt: `Écris 2 ou 3 phrases de résumé de CV (${userRole}) qui montrent quelqu'un qui décide, organise et entraîne une équipe.` + (hasContent ? ` Garde seulement les responsabilités présentes ici : "${cleanCurrent}"` : ' Sans durée, chiffre ni diplôme.')
        },
        {
          id: 'polish',
          icon: 'fa-solid fa-spell-check',
          label: 'Corriger les fautes et le style',
          prompt: hasContent
            ? `Corrige les fautes de ce texte et rends-le plus élégant, sans changer le fond ni l'allonger :\n"${cleanCurrent}"`
            : `Écris trois lignes sur ce que ce métier demande au quotidien : ${userRole}.`
        }
      ]
    }

    if (contextType === 'coverLetter') {
      const offerCtx = extraContext ? ` pour ${extraContext}` : ''
      return [
        {
          id: 'align_offer',
          icon: 'fa-solid fa-bullseye',
          label: 'Aligner sur l\'offre',
          prompt: hasContent
            ? `Réécris cette lettre${offerCtx} : pars du besoin du recruteur et réponds-y avec les faits de la lettre, dans les mots du métier, sans copier l'annonce :\n"${cleanCurrent}"`
            : `Écris une courte lettre de motivation${offerCtx}. Métier : ${userRole}. Tu ne connais que cela : n'ajoute aucun fait sur le parcours.`
        },
        {
          id: 'concise',
          icon: 'fa-solid fa-compress',
          label: 'Plus concis',
          prompt: `Réduis cette lettre à 180 mots au plus. Garde les faits les plus forts et l'élan du début :\n"${cleanCurrent || userRole}"`
        },
        {
          id: 'formal',
          icon: 'fa-solid fa-user-tie',
          label: 'Plus formel',
          prompt: `Réécris cette lettre dans une langue plus soutenue, sans la rendre froide ni changer les faits :\n"${cleanCurrent || userRole}"`
        }
      ]
    }

    if (contextType === 'experience') {
      return [
        {
          id: 'star',
          icon: 'fa-solid fa-chart-line',
          label: hasContent ? 'Montrer ce que j’ai réussi' : 'Proposer des missions à corriger',
          prompt: hasContent
            ? `Réécris ces missions (${userRole}${extraContext ? ', ' + extraContext : ''}) en 3 ou 4 lignes commençant par • : ce qui a été fait, et le résultat seulement si le texte le donne. N'ajoute aucun chiffre, aucune conséquence, aucune qualité :\n"${cleanCurrent}"`
            : `Écris 4 lignes commençant par • avec les missions habituelles de ce poste : ${userRole}. La personne les corrigera : aucun chiffre, aucun résultat, aucun nom.`
        },
        {
          id: 'action_verbs',
          icon: 'fa-solid fa-bolt',
          label: 'Enrichir avec verbes d\'action',
          prompt: `Reformule cette expérience (${userRole}) avec des verbes précis, fidèles au rôle réel, sans grossir les responsabilités :\n"${cleanCurrent || userRole}"`
        },
        {
          id: 'bullet_format',
          icon: 'fa-solid fa-list-check',
          label: 'Mettre en points courts',
          prompt: `Mets ce texte en lignes courtes commençant par •, une idée par ligne, sans perdre de fait :\n"${cleanCurrent || userRole}"`
        }
      ]
    }

    // education
    return [
      {
        id: 'edu_enhance',
        icon: 'fa-solid fa-graduation-cap',
        label: 'Valoriser les acquis & projets',
        prompt: hasContent
          ? `Réécris cette description de formation (${extraContext || 'formation'}) en une ou deux phrases : ce qui a été appris et ce que cela permet de faire, avec les mêmes faits :\n"${cleanCurrent}"`
          : `Écris une ou deux phrases sur ce que l'on apprend d'habitude dans cette formation : ${extraContext || 'ce diplôme'}. Aucun projet, note ni mention inventés.`
      },
      {
        id: 'edu_bullets',
        icon: 'fa-solid fa-list-ul',
        label: 'Synthétiser en compétences clés',
        prompt: `Résume cette formation en 2 ou 3 lignes commençant par •, une chose apprise par ligne, avec les mêmes faits :\n"${cleanCurrent || extraContext || 'Formation'}"`
      }
    ]
  }

  // ── Execute ───────────────────────────────────────────────────────────────
  const handleExecutePrompt = async (promptText) => {
    if (!promptText || !promptText.trim()) return

    setIsLoading(true)
    setError('')
    setSuccessMessage('')
    setPreviousText(currentText)

    try {
      const result = await generateWithGemini({
        prompt: promptText.trim(),
        ...(systemInstruction ? { systemInstruction } : {})
      })

      if (result) {
        if (contextType === 'coverLetter') {
          onApply(result.trim())
        } else {
          onApply(formatPlainTextToHtml(result))
        }
        setSuccessMessage('Texte inséré avec succès !')
        setCustomPrompt('')
        setIsExpanded(false)
        setTimeout(() => setSuccessMessage(''), 4000)
      } else {
        throw new Error('Aucun texte renvoyé par Gemini.')
      }
    } catch (err) {
      setError(err.message || 'Erreur lors de la génération.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleUndo = () => {
    if (previousText !== null) {
      onApply(previousText)
      setPreviousText(null)
      setSuccessMessage('Texte initial restauré')
      setTimeout(() => setSuccessMessage(''), 2500)
    }
  }

  const presets = getPresets()

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div
      className={bare ? 'inline-ai inline-ai--bare' : 'inline-ai'}
      style={bare ? { marginTop: '14px' } : {
        marginTop: '10px',
        borderRadius: '10px',
        border: isLoading
          ? '1px solid var(--color-coral)'
          : '1px solid rgba(226, 232, 240, 0.9)',
        boxShadow: isLoading
          ? '0 0 0 3px rgba(255, 225, 77, 0.10)'
          : '0 1px 3px rgba(0,0,0,0.03)',
        overflow: 'hidden',
        transition: 'all 0.22s ease'
      }}
    >
      {/* ── Header bar ──────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: bare ? '0 0 8px' : '9px 12px',
          backgroundColor: bare ? 'transparent' : '#F8FAFC',
          borderBottom: isExpanded && !bare ? '1px solid rgba(226, 232, 240, 0.8)' : 'none',
          gap: '8px',
          flexWrap: 'wrap'
        }}
      >
        {/* Left: title + status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {(!bare || isLoading) && <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              borderRadius: '6px',
              backgroundColor: 'rgba(255, 225, 77,0.12)',
              color: 'var(--color-accent-ink)',
              flexShrink: 0
            }}
          >
            {isLoading
              ? <Loader2 size={13} className="spin-animate" />
              : <i className="fa-solid fa-robot" style={{ fontSize: '12px' }} />}
          </div>}

          <span style={bare ? { fontSize: '12.5px', fontWeight: '600', color: 'var(--color-text-muted)' } : { fontSize: '13px', fontWeight: '700', color: 'var(--color-primary)' }}>
            {bare ? 'Retoucher le texte' : 'Rédiger avec IA'}
          </span>

          {isLoading && (
            <span style={{ fontSize: '11.5px', color: 'var(--color-accent-ink)', fontWeight: '600' }}>
              Rédaction en cours...
            </span>
          )}
        </div>

        {/* Right: success / undo / consigne libre */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
          {successMessage && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11.5px',
                fontWeight: '600',
                color: '#059669',
                backgroundColor: '#ECFDF5',
                padding: '2px 8px',
                borderRadius: '6px'
              }}
            >
              <Check size={12} />
              {successMessage}
            </span>
          )}

          {previousText !== null && !isLoading && (
            <button
              type="button"
              onClick={handleUndo}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 9px',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontWeight: '600',
                color: '#64748B',
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                cursor: 'pointer'
              }}
              title="Revenir au texte d'avant"
            >
              <RotateCcw size={11} />
              <span>Annuler</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              background: 'none',
              border: 'none',
              color: 'var(--color-text-muted)',
              fontSize: '11.5px',
              fontWeight: '600',
              cursor: 'pointer',
              padding: '2px 4px'
            }}
          >
            <i className="fa-solid fa-pen-to-square" style={{ fontSize: '11px' }} />
            <span>{isExpanded ? 'Masquer' : 'Consigne libre'}</span>
            {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          </button>
        </div>
      </div>

      {/* ── Quick preset chips ───────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          padding: bare ? '0' : '10px 12px',
          backgroundColor: bare ? 'transparent' : '#FFFFFF'
        }}
      >
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            disabled={isLoading}
            onClick={() => handleExecutePrompt(preset.prompt)}
            className={bare ? 'inline-ai-chip' : undefined}
            style={bare ? { opacity: isLoading ? 0.6 : 1 } : {
              padding: '6px 12px',
              borderRadius: '8px',
              backgroundColor: '#F8FAFC',
              border: '1px solid rgba(203,213,225,0.9)',
              color: 'var(--color-text-main)',
              fontSize: '12px',
              fontWeight: '600',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              opacity: isLoading ? 0.6 : 1,
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              if (!isLoading && !bare) {
                e.currentTarget.style.borderColor = 'var(--color-coral)'
                e.currentTarget.style.color = 'var(--color-accent-ink)'
                e.currentTarget.style.backgroundColor = 'rgba(255, 225, 77,0.05)'
              }
            }}
            onMouseLeave={(e) => {
              if (!isLoading && !bare) {
                e.currentTarget.style.borderColor = 'rgba(203,213,225,0.9)'
                e.currentTarget.style.color = 'var(--color-text-main)'
                e.currentTarget.style.backgroundColor = '#F8FAFC'
              }
            }}
          >
            {!bare && <i className={preset.icon} style={{ fontSize: '11px', color: 'var(--color-accent-ink)', flexShrink: 0 }} />}
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      {/* ── Expandable free-text instruction ────────────────────────── */}
      {isExpanded && (
        <div
          style={bare ? {} : {
            padding: '0 12px 12px 12px',
            backgroundColor: '#FFFFFF',
            borderTop: '1px dashed #E2E8F0'
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleExecutePrompt(
                cleanCurrent
                  ? `${customPrompt} en modifiant ce texte existant :\n"${cleanCurrent}"`
                  : customPrompt
              )
            }}
            style={{ display: 'flex', gap: '6px', paddingTop: '10px' }}
          >
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder={placeholder}
              disabled={isLoading}
              className="input-field"
              style={{ fontSize: '12px', padding: '7px 11px', borderRadius: '8px' }}
            />
            <button
              type="submit"
              disabled={isLoading || !customPrompt.trim()}
              className="btn-primary"
              style={{
                padding: '0 14px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                opacity: (isLoading || !customPrompt.trim()) ? 0.6 : 1,
                cursor: (isLoading || !customPrompt.trim()) ? 'not-allowed' : 'pointer'
              }}
            >
              {isLoading
                ? <Loader2 size={13} className="spin-animate" />
                : <i className="fa-solid fa-paper-plane" style={{ fontSize: '12px' }} />}
              <span>Générer</span>
            </button>
          </form>
        </div>
      )}

      {/* ── Error ───────────────────────────────────────────────────── */}
      {error && (
        <div
          style={{
            margin: '0 12px 10px 12px',
            padding: '7px 10px',
            borderRadius: '6px',
            backgroundColor: '#FEF2F2',
            border: '1px solid #FCA5A5',
            color: '#B91C1C',
            fontSize: '11.5px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <AlertCircle size={13} />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
