import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faArrowRight,
  faBriefcase,
  faCamera,
  faChevronDown,
  faChevronUp,
  faEye,
  faGlobe,
  faGraduationCap,
  faPalette,
  faPenNib,
  faPenToSquare,
  faPlus,
  faTrashCan,
  faUser,
  faWandMagicSparkles,
  faXmark
} from '@fortawesome/free-solid-svg-icons'
import { useCVStore } from '../store'
import CVPreview from '../components/CVPreview'
import AIAssistantModal from '../components/AIAssistantModal'
import GeminiApiKeyModal from '../components/GeminiApiKeyModal'
import RichTextEditor from '../components/RichTextEditor'

const Accordion = ({ title, icon, badgeCount, children, defaultOpen = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  
  return (
    <div className="card" style={{ marginBottom: '14px', overflow: 'hidden' }}>
      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between"
        style={{ width: '100%', padding: '14px 18px', backgroundColor: 'var(--color-surface)', textAlign: 'left', cursor: 'pointer', border: 'none' }}
      >
        <div className="flex items-center gap-3">
          <FontAwesomeIcon icon={icon} style={{ color: 'var(--color-primary)', fontSize: '16px', width: '18px' }} />
          <span style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: '700', letterSpacing: '-0.01em', color: 'var(--ink)' }}>{title}</span>
          {badgeCount !== undefined && badgeCount > 0 && (
            <span style={{ 
              backgroundColor: 'var(--color-background)', 
              color: 'var(--color-text-muted)', 
              fontSize: '12px', 
              fontWeight: '600', 
              padding: '2px 8px', 
              borderRadius: 'var(--radius-full)' 
            }}>
              {badgeCount}
            </span>
          )}
        </div>
        <FontAwesomeIcon icon={isOpen ? faChevronUp : faChevronDown} style={{ color: 'var(--color-text-muted)', fontSize: '14px' }} />
      </button>
      {isOpen && (
        <div style={{ padding: '0 18px 18px 18px', borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
          {children}
        </div>
      )}
    </div>
  )
}

export default function Editor() {
  const navigate = useNavigate()
  const { 
    personalInfo, 
    updatePersonalInfo, 
    experiences, 
    addExperience, 
    updateExperience, 
    removeExperience,
    education,
    addEducation,
    updateEducation,
    removeEducation,
    skills,
    addSkill,
    removeSkill,
    languages,
    addLanguage,
    updateLanguage,
    removeLanguage,
    selectedTemplate, 
    setSelectedTemplate,
    accentColor,
    setAccentColor,
    fontFamily,
    setFontFamily,
    spacing,
    setSpacing,
    guestUser
  } = useCVStore()

  // Dynamic document name based on entered names or login name
  const getDocumentDisplayName = () => {
    const names = [personalInfo.lastName, personalInfo.firstName].filter(Boolean).map(s => s.trim())
    if (names.length > 0) {
      return `CV_${names.join('_')}`
    }
    if (guestUser?.name?.trim()) {
      return `CV_${guestUser.name.trim().replace(/\s+/g, '_')}`
    }
    const localName = typeof window !== 'undefined' ? localStorage.getItem('douzcv_guest_name') : ''
    if (localName?.trim()) {
      return `CV_${localName.trim().replace(/\s+/g, '_')}`
    }
    return 'CV_MonCV'
  }

  const [mobileTab, setMobileTab] = useState('edit') // 'edit' | 'preview'
  const [newSkillInput, setNewSkillInput] = useState('')
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [aiTargetSection, setAiTargetSection] = useState('summary')
  const [aiTargetExpId, setAiTargetExpId] = useState(null)
  const [aiInitialPrompt, setAiInitialPrompt] = useState('')
  const [aiCurrentText, setAiCurrentText] = useState('')
  const [aiUserRole, setAiUserRole] = useState('')
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false)

  const colorPalette = [
    { name: 'Bleu Nuit', value: '#1B3041' },
    { name: 'Corail Douz', value: '#FF6154' },
    { name: 'Émeraude', value: '#0F766E' },
    { name: 'Indigo Royal', value: '#4338CA' },
    { name: 'Bordeaux', value: '#881337' },
    { name: 'Charbon', value: '#1F2937' }
  ]

  // Ensure selectedTemplate has a default if directly visited
  useEffect(() => {
    if (!selectedTemplate) {
      setSelectedTemplate("L'Exécutif")
    }
  }, [selectedTemplate, setSelectedTemplate])

  const handlePersonalChange = (e) => {
    const { name, value } = e.target
    updatePersonalInfo(name, value)
  }

  // Helper to convert plain text / markdown from AI output into clean HTML for RichTextEditor
  const formatPlainTextToHtml = (text) => {
    if (!text) return ''
    if (text.includes('<p>') || text.includes('<ul>')) return text
    
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
    const hasBullets = lines.some(l => l.startsWith('•') || l.startsWith('-') || l.startsWith('*'))
    
    if (hasBullets) {
      const listItems = lines.map(line => {
        const clean = line.replace(/^[•\-\*]\s*/, '').trim()
        return `<li>${clean}</li>`
      }).join('')
      return `<ul>${listItems}</ul>`
    }
    
    return lines.map(l => `<p>${l}</p>`).join('')
  }

  // Dynamic AI Modal Handlers with integrated Gemini AI
  const openAiModalForSection = (section, id = null) => {
    setAiTargetSection(section)
    setAiTargetExpId(id)
    setAiUserRole(personalInfo.title || 'Professionnel')

    if (section === 'summary') {
      setAiCurrentText(personalInfo.summary || '')
      setAiInitialPrompt(personalInfo.summary
        ? `Perfectionne et sublime ce résumé professionnel pour un profil de ${personalInfo.title || 'Professionnel'} :\n"${personalInfo.summary.replace(/<[^>]*>/g, '')}"`
        : `Rédige un résumé professionnel percutant et captivant de 3-4 lignes pour un ${personalInfo.title || 'Consultant Senior'}`)
    } else if (section === 'experience' && id) {
      const exp = experiences.find(e => e.id === id)
      setAiCurrentText(exp?.description || '')
      setAiInitialPrompt(exp?.description
        ? `Transforme et sublime ces missions en 3-4 puces de réalisations majeures et chiffrées avec verbes d'action pour le poste de ${exp.title || 'Collaborateur'} chez ${exp.company || 'l\'entreprise'} :\n"${exp.description.replace(/<[^>]*>/g, '')}"`
        : `Rédige 4 réalisations majeures et chiffrées avec verbes d'action pour le poste de ${exp?.title || 'Collaborateur'} chez ${exp?.company || 'l\'entreprise'}`)
    } else if (section === 'education' && id) {
      const edu = education.find(e => e.id === id)
      setAiCurrentText(edu?.description || '')
      setAiInitialPrompt(edu?.description
        ? `Améliore cette description de formation pour ${edu.degree || 'mon diplôme'} chez ${edu.school || 'mon établissement'} :\n"${edu.description.replace(/<[^>]*>/g, '')}"`
        : `Rédige une description concise et valorisante des compétences et projets majeurs acquis lors de la formation ${edu?.degree || 'Diplôme'} chez ${edu?.school || 'Établissement'}`)
    } else if (section === 'skills') {
      setAiCurrentText(skills.join(', '))
      setAiInitialPrompt(`Génère une sélection des 6 à 8 compétences techniques et stratégiques incontournables pour un ${personalInfo.title || 'Professionnel'}.`)
    }

    setAiModalOpen(true)
  }

  const handleAddSkill = (e) => {
    e?.preventDefault()
    if (newSkillInput.trim()) {
      addSkill(newSkillInput.trim())
      setNewSkillInput('')
    }
  }

  const handleApplyAIText = (generatedText) => {
    const formattedHtml = formatPlainTextToHtml(generatedText)
    if (aiTargetSection === 'summary') {
      updatePersonalInfo('summary', formattedHtml)
    } else if (aiTargetSection === 'experience' && aiTargetExpId) {
      updateExperience(aiTargetExpId, 'description', formattedHtml)
    } else if (aiTargetSection === 'education' && aiTargetExpId) {
      updateEducation(aiTargetExpId, 'description', formattedHtml)
    } else if (aiTargetSection === 'skills') {
      const items = generatedText
        .split(/[\n,•]/)
        .map(s => s.replace(/^\d+[\.\)]\s*/, '').trim())
        .filter(s => s.length > 1 && s.length < 40)
      items.forEach(skill => addSkill(skill))
    }
  }

  return (
    <div className="flex flex-col flex-1">
      {/* Sub Header & Customization Bar */}
      <div className="editor-subheader">
        <div className="editor-subheader-doc truncate">
          DOCUMENT · <strong>{getDocumentDisplayName()}</strong>
        </div>

        {/* Customization Toolbar */}
        <div className="editor-subheader-actions flex items-center gap-2 sm:gap-3 flex-wrap">
          {/* Color Palette Dots */}
          <div className="color-palette-dots flex items-center gap-1.5" title="Couleur d'accent du CV">
            {colorPalette.map((c) => (
              <button
                key={c.value}
                type="button"
                className="w-5 h-5 rounded-full transition-transform hover:scale-110 shrink-0"
                onClick={() => setAccentColor(c.value)}
                style={{
                  backgroundColor: c.value,
                  border: accentColor === c.value ? '2.5px solid #FFFFFF' : '1px solid rgba(0,0,0,0.12)',
                  boxShadow: accentColor === c.value ? `0 0 0 2px ${c.value}` : 'none'
                }}
                title={c.name}
              />
            ))}
          </div>

          <button 
            type="button"
            onClick={() => openAiModalForSection('summary')}
            className="btn-subheader-action btn-ai-pill flex items-center gap-1.5 text-xs sm:text-sm font-bold transition-colors"
          >
            <FontAwesomeIcon icon={faWandMagicSparkles} />
            <span>Assistant IA</span>
          </button>

          <button 
            onClick={() => navigate('/exporter')} 
            className="btn-primary btn-coral btn-subheader-action text-xs sm:text-sm font-bold flex items-center gap-1.5"
          >
            <span>Exporter</span>
            <FontAwesomeIcon icon={faArrowRight} className="text-xs" />
          </button>
        </div>
      </div>

      {/* Mobile Tab Toggle (Sticky on Mobile) */}
      <div className="mobile-view-tabs">
        <button 
          type="button"
          onClick={() => setMobileTab('edit')} 
          className={`mobile-tab-btn ${mobileTab === 'edit' ? 'active' : ''}`}
        >
          <FontAwesomeIcon icon={faPenToSquare} />
          <span>Formulaire</span>
        </button>
        <button 
          type="button"
          onClick={() => setMobileTab('preview')} 
          className={`mobile-tab-btn ${mobileTab === 'preview' ? 'active' : ''}`}
        >
          <FontAwesomeIcon icon={faEye} />
          <span>Aperçu CV</span>
        </button>
      </div>

      {/* Main Workspace (Standard 2-Column Desktop Split) */}
      <div className={`editor-workspace tab-${mobileTab}`}>
        
        {/* Left Panel: Form Sections */}
        <div className="editor-left-panel space-y-4">
          <div className="mb-2">
            <p className="page-kicker">remplis, l'aperçu suit en direct</p>
            <div className="flex items-end justify-between gap-2 flex-wrap">
              <h1 className="page-title" style={{ fontSize: 'clamp(28px, 3vw, 36px)' }}>
                Ton CV, rubrique par rubrique.
              </h1>
              <span className="status-pill">
                <span className="dot-green" aria-hidden="true"></span>
                SAUVEGARDE AUTO
              </span>
            </div>
          </div>
          
          {/* SECTION 0: Personnalisation */}
          <Accordion title="Personnalisation visuelle" icon={faPalette} defaultOpen={false}>
            <div className="space-y-4">
              <div>
                <label className="label text-xs font-bold text-slate-700">Modèle de CV</label>
                <div className="relative">
                  <select 
                    value={selectedTemplate || "L'Exécutif"} 
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                    className="input-field pr-8 text-xs font-semibold"
                  >
                    <optgroup label="ATS & Classique">
                      <option value="L'Exécutif">1. L'Exécutif Standard</option>
                      <option value="Le Minimaliste (ATS)">2. Le Minimaliste Pur</option>
                      <option value="L'Académique & Recherche">3. L'Académique</option>
                    </optgroup>
                    <optgroup label="Tech & Moderne">
                      <option value="Le Tech Lead">4. Le Tech Lead</option>
                      <option value="Le Silicon Valley">5. Le Silicon Valley</option>
                      <option value="L'Ingénieur & Industriel">6. L'Ingénieur</option>
                    </optgroup>
                    <optgroup label="Créatif & Design">
                      <option value="Le Créatif">7. Le Créatif Studio</option>
                      <option value="L'Élégant Prestige">8. L'Élégant Prestige</option>
                      <option value="Le Portfolio Visuel">9. Le Portfolio Visuel</option>
                    </optgroup>
                    <optgroup label="Compact & Spécialisé">
                      <option value="Le Condensé 1-Page">10. Le Condensé 1-Page</option>
                      <option value="L'International / Expat">11. L'International</option>
                      <option value="Le Polyvalent Pro-Afrique">12. Pro-Afrique</option>
                    </optgroup>
                  </select>
                  <FontAwesomeIcon icon={faChevronDown} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="label text-xs font-bold text-slate-700">Typographie</label>
                <div className="relative">
                  <select 
                    value={fontFamily} 
                    onChange={(e) => setFontFamily(e.target.value)}
                    className="input-field pr-8 text-xs font-semibold"
                  >
                    <option value="Inter">Inter (Moderne)</option>
                    <option value="Plus Jakarta Sans">Plus Jakarta (Tech)</option>
                    <option value="DM Sans">DM Sans (Géométrique)</option>
                    <option value="Playfair Display">Playfair (Élégant)</option>
                    <option value="Merriweather">Merriweather (Sérif)</option>
                  </select>
                  <FontAwesomeIcon icon={faChevronDown} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="label text-xs font-bold text-slate-700">Densité (Espacement)</label>
                <div className="grid grid-cols-3 gap-2">
                  <button 
                    type="button"
                    onClick={() => setSpacing('compact')}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                      spacing === 'compact' 
                        ? 'border-[var(--color-primary)] bg-slate-100 text-[var(--color-primary)]' 
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Compact
                  </button>
                  <button 
                    type="button"
                    onClick={() => setSpacing('normal')}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                      spacing === 'normal' 
                        ? 'border-[var(--color-primary)] bg-slate-100 text-[var(--color-primary)]' 
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Standard
                  </button>
                  <button 
                    type="button"
                    onClick={() => setSpacing('spacious')}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                      spacing === 'spacious' 
                        ? 'border-[var(--color-primary)] bg-slate-100 text-[var(--color-primary)]' 
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Spacieux
                  </button>
                </div>
              </div>
            </div>
          </Accordion>

          {/* SECTION 1: Informations personnelles */}
          <Accordion title="Informations personnelles" icon={faUser} defaultOpen={true}>
            <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div 
                style={{ 
                  width: '70px', 
                  height: '70px', 
                  borderRadius: '50%', 
                  backgroundColor: 'var(--color-surface)', 
                  border: '1px dashed var(--color-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden'
                }}
              >
                {personalInfo.avatar ? (
                  <img src={personalInfo.avatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <FontAwesomeIcon icon={faCamera} style={{ color: 'var(--color-text-muted)', fontSize: '22px' }} />
                )}
              </div>
              <div style={{ flex: 1 }}>
                <label className="label">Photo de profil (Optionnelle)</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <label className="btn-outline-dashed" style={{ padding: '6px 12px', cursor: 'pointer', fontSize: '12px', flex: 1, display: 'block', textAlign: 'center', margin: 0 }}>
                    <input 
                      type="file" 
                      accept="image/*" 
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            updatePersonalInfo('avatar', reader.result);
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                    Ajouter / Modifier
                  </label>
                  {personalInfo.avatar && (
                    <button 
                      type="button"
                      className="btn-delete"
                      onClick={() => updatePersonalInfo('avatar', '')}
                      style={{ padding: '6px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', backgroundColor: 'transparent' }}
                      title="Supprimer la photo"
                    >
                      <FontAwesomeIcon icon={faTrashCan} style={{ fontSize: '14px' }} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                <div>
                  <label className="label text-xs font-bold text-slate-700">Prénom</label>
                  <input 
                    type="text" 
                    name="firstName" 
                    value={personalInfo.firstName} 
                    onChange={handlePersonalChange} 
                    className="input-field text-xs sm:text-sm" 
                    placeholder="ex: Leon" 
                  />
                </div>
                <div>
                  <label className="label text-xs font-bold text-slate-700">Nom</label>
                  <input 
                    type="text" 
                    name="lastName" 
                    value={personalInfo.lastName} 
                    onChange={handlePersonalChange} 
                    className="input-field text-xs sm:text-sm" 
                    placeholder="ex: Atangana" 
                  />
                </div>
              </div>
              
              <div>
                <label className="label text-xs font-bold text-slate-700">Titre professionnel</label>
                <input 
                  type="text" 
                  name="title" 
                  value={personalInfo.title} 
                  onChange={handlePersonalChange} 
                  className="input-field text-xs sm:text-sm" 
                  placeholder="ex: Consultant Senior en Stratégie" 
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs font-bold text-slate-700">Email</label>
                  <input 
                    type="email" 
                    name="email" 
                    value={personalInfo.email} 
                    onChange={handlePersonalChange} 
                    className="input-field text-xs sm:text-sm" 
                    placeholder="leon.atangana@email.com" 
                  />
                </div>
                <div>
                  <label className="label text-xs font-bold text-slate-700">Téléphone</label>
                  <input 
                    type="tel" 
                    name="phone" 
                    value={personalInfo.phone} 
                    onChange={handlePersonalChange} 
                    className="input-field text-xs sm:text-sm" 
                    placeholder="+33 6 12 34 56 78" 
                  />
                </div>
              </div>

              <div>
                <label className="label text-xs font-bold text-slate-700">Localisation / Ville</label>
                <input 
                  type="text" 
                  name="location" 
                  value={personalInfo.location} 
                  onChange={handlePersonalChange} 
                  className="input-field text-xs sm:text-sm" 
                  placeholder="ex: Paris, France" 
                />
              </div>

              <div>
                <label className="label text-xs font-bold text-slate-700 block mb-1">Résumé professionnel</label>
                <RichTextEditor 
                  value={personalInfo.summary} 
                  onChange={(html) => updatePersonalInfo('summary', html)} 
                  placeholder="Présentez brièvement vos compétences clés et votre parcours..."
                />
                <button 
                  type="button" 
                  onClick={() => openAiModalForSection('summary')} 
                  className="mt-2.5 px-3 py-2 rounded-lg bg-rose-50 text-[var(--color-coral)] border border-rose-200 text-xs font-bold inline-flex items-center gap-2 hover:bg-rose-100 transition-colors shadow-sm"
                >
                  <FontAwesomeIcon icon={faWandMagicSparkles} />
                  <span>Rédiger & Optimiser avec l'IA Gemini</span>
                </button>
              </div>
            </div>
          </Accordion>

          {/* SECTION 2: Expériences professionnelles */}
          <Accordion title="Expériences professionnelles" icon={faBriefcase} badgeCount={experiences.length} defaultOpen={false}>
            <div className="space-y-4">
              {experiences.map((exp, index) => (
                <div key={exp.id} className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[var(--color-primary)]">
                      Expérience #{index + 1}
                    </span>
                    <button 
                      type="button" 
                      onClick={() => removeExperience(exp.id)} 
                      className="text-slate-400 hover:text-rose-600 text-xs p-1"
                      title="Supprimer cette expérience"
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="label text-xs font-bold text-slate-700">Poste</label>
                      <input 
                        type="text" 
                        value={exp.title} 
                        onChange={(e) => updateExperience(exp.id, 'title', e.target.value)} 
                        className="input-field text-xs" 
                        placeholder="ex: Consultant Senior" 
                      />
                    </div>
                    <div>
                      <label className="label text-xs font-bold text-slate-700">Entreprise</label>
                      <input 
                        type="text" 
                        value={exp.company} 
                        onChange={(e) => updateExperience(exp.id, 'company', e.target.value)} 
                        className="input-field text-xs" 
                        placeholder="ex: Cabinet de Conseil" 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="label text-xs font-bold text-slate-700">Début</label>
                      <input 
                        type="text" 
                        value={exp.startDate} 
                        onChange={(e) => updateExperience(exp.id, 'startDate', e.target.value)} 
                        className="input-field text-xs" 
                        placeholder="ex: 2019" 
                      />
                    </div>
                    <div>
                      <label className="label text-xs font-bold text-slate-700">Fin</label>
                      <input 
                        type="text" 
                        value={exp.endDate} 
                        onChange={(e) => updateExperience(exp.id, 'endDate', e.target.value)} 
                        className="input-field text-xs" 
                        placeholder="ex: Présent" 
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label text-xs font-bold text-slate-700 block mb-1">Missions & Réalisations</label>
                    <RichTextEditor 
                      value={exp.description} 
                      onChange={(html) => updateExperience(exp.id, 'description', html)} 
                      placeholder="Détaillez vos réalisations principales (utilisez les puces)..."
                    />
                    <button 
                      type="button" 
                      onClick={() => openAiModalForSection('experience', exp.id)} 
                      className="mt-2 px-3 py-1.5 rounded-lg bg-rose-50 text-[var(--color-coral)] border border-rose-200 text-xs font-bold inline-flex items-center gap-2 hover:bg-rose-100 transition-colors shadow-sm"
                    >
                      <FontAwesomeIcon icon={faWandMagicSparkles} />
                      <span>Générer des réalisations percutantes avec l'IA</span>
                    </button>
                  </div>
                </div>
              ))}

              <button 
                type="button" 
                onClick={addExperience} 
                className="btn-secondary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2"
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Ajouter une expérience</span>
              </button>
            </div>
          </Accordion>

          {/* SECTION 3: Formation */}
          <Accordion title="Formation" icon={faGraduationCap} badgeCount={education.length} defaultOpen={false}>
            <div className="space-y-4">
              {education.map((edu, index) => (
                <div key={edu.id} className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[var(--color-primary)]">
                      Formation #{index + 1}
                    </span>
                    <button 
                      type="button" 
                      onClick={() => removeEducation(edu.id)} 
                      className="text-slate-400 hover:text-rose-600 text-xs p-1"
                      title="Supprimer cette formation"
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </div>

                  <div>
                    <label className="label text-xs font-bold text-slate-700">Diplôme</label>
                    <input 
                      type="text" 
                      value={edu.degree} 
                      onChange={(e) => updateEducation(edu.id, 'degree', e.target.value)} 
                      className="input-field text-xs" 
                      placeholder="ex: Master en Management" 
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="label text-xs font-bold text-slate-700">École</label>
                      <input 
                        type="text" 
                        value={edu.school} 
                        onChange={(e) => updateEducation(edu.id, 'school', e.target.value)} 
                        className="input-field text-xs" 
                        placeholder="ex: Grande École de Commerce" 
                      />
                    </div>
                    <div>
                      <label className="label text-xs font-bold text-slate-700">Période</label>
                      <input 
                        type="text" 
                        value={`${edu.startDate} - ${edu.endDate}`} 
                        onChange={(e) => {
                          const parts = e.target.value.split('-')
                          updateEducation(edu.id, 'startDate', parts[0]?.trim() || '')
                          updateEducation(edu.id, 'endDate', parts[1]?.trim() || '')
                        }} 
                        className="input-field text-xs" 
                        placeholder="ex: 2013 - 2015" 
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label text-xs font-bold text-slate-700 block mb-1">Description (Optionnel)</label>
                    <RichTextEditor 
                      value={edu.description || ''} 
                      onChange={(html) => updateEducation(edu.id, 'description', html)} 
                      placeholder="Ajoutez une description de votre formation..."
                    />
                    <button 
                      type="button" 
                      onClick={() => openAiModalForSection('education', edu.id)} 
                      className="mt-2 px-3 py-1.5 rounded-lg bg-rose-50 text-[var(--color-coral)] border border-rose-200 text-xs font-bold inline-flex items-center gap-2 hover:bg-rose-100 transition-colors shadow-sm"
                    >
                      <FontAwesomeIcon icon={faWandMagicSparkles} />
                      <span>Enrichir avec l'IA</span>
                    </button>
                  </div>
                </div>
              ))}

              <button 
                type="button" 
                onClick={addEducation} 
                className="btn-secondary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2"
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Ajouter une formation</span>
              </button>
            </div>
          </Accordion>

          {/* SECTION 4: Compétences */}
          <Accordion title="Compétences" icon={faPenNib} badgeCount={skills.length} defaultOpen={false}>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <label className="label text-xs font-bold text-slate-700 mb-0">Ajouter une compétence</label>
                <button 
                  type="button" 
                  onClick={() => openAiModalForSection('skills')} 
                  className="text-xs text-[var(--color-coral)] font-bold inline-flex items-center gap-1.5 hover:underline"
                >
                  <FontAwesomeIcon icon={faWandMagicSparkles} />
                  <span>Suggérer avec l'IA</span>
                </button>
              </div>

              <form onSubmit={handleAddSkill} className="flex gap-2">
                <input 
                  type="text" 
                  value={newSkillInput} 
                  onChange={(e) => setNewSkillInput(e.target.value)} 
                  className="input-field text-xs flex-1" 
                  placeholder="ex: React.js, Négociation, Python..." 
                />
                <button type="submit" className="btn-primary px-4 py-2 text-xs font-bold shrink-0">
                  <FontAwesomeIcon icon={faPlus} />
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5 pt-2">
                {skills.map((skill) => (
                  <span 
                    key={skill} 
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200"
                  >
                    <span>{skill}</span>
                    <button 
                      type="button" 
                      onClick={() => removeSkill(skill)}
                      className="text-slate-400 hover:text-rose-600 text-[10px]"
                      title="Supprimer cette compétence"
                    >
                      <FontAwesomeIcon icon={faXmark} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </Accordion>

          {/* SECTION 5: Langues */}
          <Accordion title="Langues" icon={faGlobe} badgeCount={languages.length} defaultOpen={false}>
            <div className="space-y-3">
              {languages.map((lang) => (
                <div key={lang.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                  <input 
                    type="text" 
                    value={lang.name} 
                    onChange={(e) => updateLanguage(lang.id, 'name', e.target.value)} 
                    className="input-field text-xs" 
                    placeholder="ex: Français" 
                  />
                  <input 
                    type="text" 
                    value={lang.level} 
                    onChange={(e) => updateLanguage(lang.id, 'level', e.target.value)} 
                    className="input-field text-xs" 
                    placeholder="ex: Courant (C1)" 
                  />
                  <button 
                    type="button" 
                    onClick={() => removeLanguage(lang.id)} 
                    className="text-slate-400 hover:text-rose-600 text-xs p-2"
                    title="Supprimer cette langue"
                  >
                    <FontAwesomeIcon icon={faTrashCan} />
                  </button>
                </div>
              ))}

              <button 
                type="button" 
                onClick={addLanguage} 
                className="btn-secondary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2"
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Ajouter une langue</span>
              </button>
            </div>
          </Accordion>
        </div>

        {/* Right Panel: Live CV Preview */}
        <div className="editor-right-panel">
          <CVPreview isActiveTab={mobileTab === 'preview'} />
        </div>
      </div>

      {/* Gemini AI Assistant Modal */}
      <AIAssistantModal 
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        initialPrompt={aiInitialPrompt}
        currentText={aiCurrentText}
        userRole={aiUserRole}
        sectionType={aiTargetSection}
        onApplyText={handleApplyAIText}
        title={
          aiTargetSection === 'summary' 
            ? 'Assistant IA : Résumé Professionnel' 
            : aiTargetSection === 'skills'
            ? 'Assistant IA : Compétences Clés'
            : 'Assistant IA : Rédaction d\'Expérience'
        }
      />

      {/* Standalone Gemini 3-Step Guide Modal */}
      <GeminiApiKeyModal 
        isOpen={apiKeyModalOpen}
        onClose={() => setApiKeyModalOpen(false)}
      />
    </div>
  )
}
