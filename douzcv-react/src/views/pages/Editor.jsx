import { documentName } from '../../models/documentName'
import { CV_PLACEHOLDERS } from '../../models/cvPlaceholders'
import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { 
  ChevronDown, 
  ChevronUp, 
  User, 
  Briefcase, 
  GraduationCap, 
  PenTool, 
  Eye, 
  Edit3, 
  Plus, 
  Trash2, 
  Globe, 
  X,
  Palette,
  Camera,
  Loader2,
  Upload,
  Download
} from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import CVPreview from '../components/CVPreview'
import InlineAIAssistant from '../components/InlineAIAssistant'
import MonthYearPicker from '../components/MonthYearPicker'
import { CvChecklist, EditorDatalists, SkillSuggestions } from '../components/EditorChecklists'
import { LANGUAGE_LEVELS } from '../../models/cvSuggestions'
import SaveToMyCvsButton from '../components/SaveToMyCvsButton'
import RichTextEditor from '../components/RichTextEditor'
import { generateWithGemini } from '../../controllers/geminiController'
import { importCVFile } from '../../controllers/cvImportController'
import AppDialog from '../components/AppDialog'

const Accordion = ({ title, icon: Icon, badgeCount, children, defaultOpen = false, sectionId }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const [flash, setFlash] = useState(false)
  const cardRef = useRef(null)

  // La checklist du CV peut ouvrir cette section et l'amener à l'écran.
  useEffect(() => {
    if (!sectionId) return undefined
    const onOpen = (event) => {
      if (event.detail !== sectionId) return
      setIsOpen(true)
      setFlash(true)
      window.setTimeout(() => setFlash(false), 1200)
      window.requestAnimationFrame(() => cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
    window.addEventListener('douzcv:open-section', onOpen)
    return () => window.removeEventListener('douzcv:open-section', onOpen)
  }, [sectionId])

  return (
    <div ref={cardRef} className={`card${flash ? ' is-section-flash' : ''}`} style={{ marginBottom: '14px', overflow: 'hidden' }}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between"
        style={{ width: '100%', padding: '14px 18px', backgroundColor: 'var(--color-surface)', textAlign: 'left' }}
      >
        <div className="flex items-center gap-3">
          <Icon size={18} color="var(--color-primary)" />
          <span style={{ fontSize: '15px', fontWeight: '600', color: 'var(--color-primary)' }}>{title}</span>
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
        {isOpen ? <ChevronUp size={18} color="var(--color-text-muted)" /> : <ChevronDown size={18} color="var(--color-text-muted)" />}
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
    guestUser,
    mergeImportedCV
  } = useCVStore()

  // Nom du document : nom du compte de l'utilisateur (ex. CV_Olivier_Atangana)
  const getDocumentDisplayName = () => documentName('CV', { guestUser, personalInfo })

  const [mobileTab, setMobileTab] = useState('edit') // 'edit' | 'preview'
  const [newSkillInput, setNewSkillInput] = useState('')
  const [isSuggestingSkills, setIsSuggestingSkills] = useState(false)
  const [skillsAiError, setSkillsAiError] = useState('')
  const [isImportingCV, setIsImportingCV] = useState(false)
  const [importCVStatus, setImportCVStatus] = useState(null) // { type: 'info' | 'success' | 'error', text }
  const [pendingImport, setPendingImport] = useState(null) // fichier en attente de confirmation
  const importCVInputRef = useRef(null)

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

  // Le CV contient déjà quelque chose : l'import le remplace, on demande confirmation.
  const cvHasContent = Boolean(personalInfo.summary || experiences.length || education.length || skills.length || languages.length)

  const runImportCV = async (file) => {
    setPendingImport(null)
    setIsImportingCV(true)
    setImportCVStatus({ type: 'info', text: `Lecture et analyse de « ${file.name} »… (quelques secondes)` })
    try {
      const { data, method } = await importCVFile(file)
      mergeImportedCV(data)
      setImportCVStatus({
        type: 'success',
        text: method === 'simple'
          ? `CV importé : ${file.name}. L’analyse IA n’étant pas disponible, une lecture simple a été faite : vérifiez bien chaque section.`
          : `CV importé : ${file.name}. Vérifiez les informations reconnues et modifiez-les librement dans le formulaire.`
      })
    } catch (error) {
      setImportCVStatus({ type: 'error', text: error.message || 'Impossible de lire ce CV. Essayez un fichier PDF, DOCX, TXT ou JSON douzCv.' })
    } finally {
      setIsImportingCV(false)
    }
  }

  const handleImportCV = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (cvHasContent) setPendingImport(file)
    else runImportCV(file)
  }

  const handleAddSkill = (e) => {
    e?.preventDefault()
    if (newSkillInput.trim()) {
      addSkill(newSkillInput.trim())
      setNewSkillInput('')
    }
  }

  // Direct Inline AI Skills Suggestion
  const handleSuggestSkills = async () => {
    setIsSuggestingSkills(true)
    setSkillsAiError('')
    try {
      const role = personalInfo.title || 'Professionnel'
      const existing = skills.length > 0 ? ` (compétences déjà présentes : ${skills.join(', ')})` : ''
      const result = await generateWithGemini({
        prompt: `Génère une sélection des 6 à 8 compétences techniques et stratégiques indispensables pour un profil de ${role}${existing}. Réponds UNIQUEMENT avec la liste des compétences séparées par des virgules, sans aucune phrase d'introduction, de politesse ni de conclusion.`
      })

      if (result) {
        const items = result
          .split(/[\n,•]/)
          .map(s => s.replace(/^\d+[.)]\s*/, '').trim())
          .filter(s => s.length > 1 && s.length < 45)
        
        items.forEach(skill => addSkill(skill))
      }
    } catch (err) {
      setSkillsAiError(err.message || 'Erreur lors de la suggestion des compétences avec Gemini.')
    } finally {
      setIsSuggestingSkills(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      {/* Sub Header & Customization Bar */}
      <div className="editor-subheader">
        <div className="editor-subheader-doc">
          Document : <strong style={{ color: 'var(--color-primary)' }}>{getDocumentDisplayName()}</strong>
        </div>

        {/* Customization Toolbar */}
        <div className="editor-subheader-actions">
          {/* Color Palette Dots */}
          <div className="color-palette-dots flex items-center gap-1.5" title="Couleur d'accent du CV">
            {colorPalette.map((c) => (
              <button
                key={c.value}
                type="button"
                className="color-dot-btn"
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

          {/* Selects moved to Personnalisation Accordion */}

          <input
            ref={importCVInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/json"
            onChange={handleImportCV}
            style={{ display: 'none' }}
            aria-label="Sélectionner un CV à importer"
          />

          <button
            type="button"
            onClick={() => importCVInputRef.current?.click()}
            disabled={isImportingCV}
            className="btn-subheader-action btn-import-cv"
          >
            {isImportingCV ? <Loader2 size={15} className="spin-animate" /> : <Upload size={15} />}
            {isImportingCV ? 'Import...' : <span>Importer<span className="hide-on-mobile"> un CV</span></span>}
          </button>

          <SaveToMyCvsButton />

          <button
            onClick={() => navigate('/exporter')}
            className="btn-subheader-action btn-primary"
          >
            <Download size={15} />
            <span>Exporter</span>
          </button>
        </div>
        {importCVStatus && (
          <p role={importCVStatus.type === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ flexBasis: '100%', margin: '0', color: importCVStatus.type === 'error' ? '#B42318' : importCVStatus.type === 'success' ? '#1F5135' : 'var(--color-text-muted)', fontSize: '12px', fontWeight: importCVStatus.type === 'info' ? 400 : 600 }}>
            {importCVStatus.text}
          </p>
        )}
        {pendingImport && (
          <AppDialog
            title="Remplacer le CV actuel ?"
            description={`Les informations de « ${pendingImport.name} » vont remplacer le contenu de ce CV (votre photo est conservée). Pour garder la version actuelle, enregistrez-la d’abord dans Mes CV.`}
            onClose={() => setPendingImport(null)}
            footer={(
              <>
                <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPendingImport(null)}>Annuler</button>
                <button type="button" className="app-btn app-btn--primary" onClick={() => runImportCV(pendingImport)}>
                  <Upload size={16} aria-hidden="true" /> Importer et remplacer
                </button>
              </>
            )}
          />
        )}
      </div>

      {/* Mobile Tab Toggle */}
      <div className="mobile-view-tabs">
        <button 
          onClick={() => setMobileTab('edit')} 
          className={`mobile-tab-btn ${mobileTab === 'edit' ? 'active' : ''}`}
        >
          <Edit3 size={15} />
          Formulaire
        </button>
        <button 
          onClick={() => setMobileTab('preview')} 
          className={`mobile-tab-btn ${mobileTab === 'preview' ? 'active' : ''}`}
        >
          <Eye size={15} />
          Aperçu CV
        </button>
      </div>

      {/* Main Workspace */}
      <div className={`editor-workspace tab-${mobileTab}`}>
        {/* Left Panel: Full Form Editor */}
        <div className="editor-left-panel">
          <h1 style={{ fontSize: 'clamp(20px, 3vw, 26px)', marginBottom: '20px' }}>
            Édition du contenu
          </h1>
          <CvChecklist cv={{ personalInfo, experiences, education, skills, languages }} />
          <EditorDatalists />
          
          {/* SECTION 0: Personnalisation */}
          <Accordion title="Personnalisation visuelle" icon={Palette} defaultOpen={false}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              <div>
                <label className="label">Modèle de CV</label>
                <div style={{ position: 'relative' }}>
                  <select 
                    value={selectedTemplate || "L'Exécutif"} 
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                    className="input-field"
                    style={{ appearance: 'none', paddingRight: '32px', cursor: 'pointer', fontWeight: '600' }}
                  >
                    <optgroup label="ATS & Classique">
                      <option value="L'Européen">1. L'Européen (nouveau)</option>
                      <option value="L'Exécutif">2. L'Exécutif Standard</option>
                      <option value="Le Minimaliste (ATS)">3. Le Minimaliste Pur</option>
                      <option value="L'ATS Bleu">4. L'ATS Bleu</option>
                      <option value="L'Académique & Recherche">5. L'Académique</option>
                    </optgroup>
                    <optgroup label="Tech & Moderne">
                      <option value="Le Tech Lead">6. Le Tech Lead</option>
                      <option value="Le Silicon Valley">7. Le Silicon Valley</option>
                      <option value="L'Ingénieur & Industriel">8. L'Ingénieur</option>
                    </optgroup>
                    <optgroup label="Créatif & Design">
                      <option value="Le Créatif">9. Le Créatif Studio</option>
                      <option value="L'Élégant Prestige">10. L'Élégant Prestige</option>
                      <option value="Le Portfolio Visuel">11. Le Portfolio Visuel</option>
                    </optgroup>
                    <optgroup label="Compact & Spécialisé">
                      <option value="Le Condensé 1-Page">12. Le Condensé 1-Page</option>
                      <option value="L'International / Expat">13. L'International</option>
                      <option value="Le Polyvalent Pro-Afrique">14. Pro-Afrique</option>
                    </optgroup>
                  </select>
                  <ChevronDown size={16} color="var(--color-text-muted)" style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                </div>
              </div>

              <div>
                <label className="label">Typographie</label>
                <div style={{ position: 'relative' }}>
                  <select 
                    value={fontFamily === 'Inter' ? 'Poppins' : fontFamily} 
                    onChange={(e) => setFontFamily(e.target.value)}
                    className="input-field"
                    style={{ appearance: 'none', paddingRight: '32px', cursor: 'pointer' }}
                  >
                    <optgroup label="Sans empattement (moderne)">
                      <option value="Poppins">Poppins (Recommandé)</option>
                      <option value="Source Sans 3">Source Sans 3 (Classique pro)</option>
                      <option value="Lato">Lato (Chaleureux)</option>
                      <option value="Plus Jakarta Sans">Plus Jakarta (Tech)</option>
                      <option value="DM Sans">DM Sans (Géométrique)</option>
                    </optgroup>
                    <optgroup label="Avec empattement (traditionnel)">
                      <option value="Lora">Lora (Élégant et lisible)</option>
                      <option value="Merriweather">Merriweather (Sérieux)</option>
                      <option value="Playfair Display">Playfair + Lora (Prestige)</option>
                    </optgroup>
                  </select>
                  <ChevronDown size={16} color="var(--color-text-muted)" style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                </div>
              </div>

              <div>
                <label className="label">Densité (Espacement)</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  <button 
                    onClick={() => setSpacing('compact')}
                    style={{
                      padding: '8px',
                      borderRadius: 'var(--radius-sm)',
                      border: spacing === 'compact' ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                      backgroundColor: spacing === 'compact' ? 'rgba(27, 48, 65, 0.05)' : 'var(--color-surface)',
                      color: spacing === 'compact' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      fontSize: '12px',
                      fontWeight: '600',
                      transition: 'all var(--duration-fast) var(--ease-premium)'
                    }}
                  >
                    Compact
                  </button>
                  <button 
                    onClick={() => setSpacing('normal')}
                    style={{
                      padding: '8px',
                      borderRadius: 'var(--radius-sm)',
                      border: spacing === 'normal' ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                      backgroundColor: spacing === 'normal' ? 'rgba(27, 48, 65, 0.05)' : 'var(--color-surface)',
                      color: spacing === 'normal' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      fontSize: '12px',
                      fontWeight: '600',
                      transition: 'all var(--duration-fast) var(--ease-premium)'
                    }}
                  >
                    Standard
                  </button>
                  <button 
                    onClick={() => setSpacing('spacious')}
                    style={{
                      padding: '8px',
                      borderRadius: 'var(--radius-sm)',
                      border: spacing === 'spacious' ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                      backgroundColor: spacing === 'spacious' ? 'rgba(27, 48, 65, 0.05)' : 'var(--color-surface)',
                      color: spacing === 'spacious' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      fontSize: '12px',
                      fontWeight: '600',
                      transition: 'all var(--duration-fast) var(--ease-premium)'
                    }}
                  >
                    Spacieux
                  </button>
                </div>
              </div>
              
            </div>
          </Accordion>

          {/* SECTION 1: Personal Information */}
          <Accordion title="Informations personnelles" icon={User} defaultOpen={true} sectionId="infos">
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
                  <Camera size={24} color="var(--color-text-muted)" />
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
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="label">Prénom</label>
                <input 
                  type="text" 
                  name="firstName" 
                  value={personalInfo.firstName} 
                  onChange={handlePersonalChange} 
                  className="input-field" 
                  placeholder={CV_PLACEHOLDERS.firstName} 
                />
              </div>
              <div>
                <label className="label">Nom</label>
                <input 
                  type="text" 
                  name="lastName" 
                  value={personalInfo.lastName} 
                  onChange={handlePersonalChange} 
                  className="input-field" 
                  placeholder={CV_PLACEHOLDERS.lastName} 
                />
              </div>
            </div>
            
            <div style={{ marginBottom: '12px' }}>
              <label className="label">Titre professionnel</label>
              <input 
                type="text" 
                name="title" 
                value={personalInfo.title} 
                onChange={handlePersonalChange} 
                className="input-field" 
                list="cv-job-titles"
                placeholder={CV_PLACEHOLDERS.title} 
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="label">Email</label>
                <input 
                  type="email" 
                  name="email" 
                  value={personalInfo.email} 
                  onChange={handlePersonalChange} 
                  className="input-field" 
                  placeholder={CV_PLACEHOLDERS.email} 
                />
              </div>
              <div>
                <label className="label">Téléphone</label>
                <input 
                  type="tel" 
                  name="phone" 
                  value={personalInfo.phone} 
                  onChange={handlePersonalChange} 
                  className="input-field" 
                  placeholder={CV_PLACEHOLDERS.phone} 
                />
              </div>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label className="label">Localisation / Ville</label>
              <input 
                type="text" 
                name="location" 
                value={personalInfo.location} 
                onChange={handlePersonalChange} 
                className="input-field" 
                list="cv-cities"
                placeholder={CV_PLACEHOLDERS.location} 
              />
            </div>

            <div>
              <div className="flex justify-between items-center" style={{ marginBottom: '6px' }}>
                <label className="label" style={{ marginBottom: 0 }}>Résumé professionnel</label>
              </div>
              <div style={{ marginTop: '8px' }}>
                <RichTextEditor 
                  value={personalInfo.summary} 
                  onChange={(html) => updatePersonalInfo('summary', html)} 
                  placeholder={CV_PLACEHOLDERS.summary}
                />
                <InlineAIAssistant 
                  currentText={personalInfo.summary}
                  onApply={(newHtml) => updatePersonalInfo('summary', newHtml)}
                  userRole={personalInfo.title || 'Professionnel'}
                  contextType="summary"
                  placeholder="Consigne libre (ex: axer sur l'impact managérial et les résultats)..."
                />
              </div>
            </div>
          </Accordion>

          {/* SECTION 2: Professional Experiences */}
          <Accordion title="Expériences professionnelles" icon={Briefcase} badgeCount={experiences.length} defaultOpen={false} sectionId="experiences">
            {experiences.map((exp, index) => (
              <div key={exp.id} className="form-item-box">
                <div className="flex justify-between items-center" style={{ marginBottom: '10px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--color-primary)' }}>
                    Expérience #{index + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <button 
                      type="button" 
                      onClick={() => removeExperience(exp.id)} 
                      className="btn-delete"
                      title="Supprimer cette expérience"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label className="label">Poste occupé</label>
                    <input 
                      type="text" 
                      value={exp.title} 
                      onChange={(e) => updateExperience(exp.id, 'title', e.target.value)} 
                      className="input-field" 
                      placeholder={CV_PLACEHOLDERS.experience.title} 
                    />
                  </div>
                  <div>
                    <label className="label">Entreprise</label>
                    <input 
                      type="text" 
                      value={exp.company} 
                      onChange={(e) => updateExperience(exp.id, 'company', e.target.value)} 
                      className="input-field" 
                      placeholder={CV_PLACEHOLDERS.experience.company} 
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label className="label">Début</label>
                    <MonthYearPicker
                      value={exp.startDate}
                      onChange={(value) => updateExperience(exp.id, 'startDate', value)}
                      placeholder="Ex. Janv. 2022"
                      label="Début de l’expérience"
                    />
                  </div>
                  <div>
                    <label className="label">Fin</label>
                    <MonthYearPicker
                      value={exp.endDate}
                      onChange={(value) => updateExperience(exp.id, 'endDate', value)}
                      placeholder="Ex. Présent"
                      label="Fin de l’expérience"
                      allowPresent
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center" style={{ marginBottom: '6px' }}>
                    <label className="label" style={{ marginBottom: 0 }}>Missions & Réalisations</label>
                  </div>
                  <div style={{ marginTop: '4px' }}>
                    <RichTextEditor 
                      value={exp.description} 
                      onChange={(html) => updateExperience(exp.id, 'description', html)} 
                      placeholder={CV_PLACEHOLDERS.experience.description}
                    />
                    <InlineAIAssistant 
                      currentText={exp.description}
                      onApply={(newHtml) => updateExperience(exp.id, 'description', newHtml)}
                      userRole={exp.title || personalInfo.title || 'Collaborateur'}
                      extraContext={exp.company}
                      contextType="experience"
                      placeholder="Consigne libre (ex: souligner le management et les KPI chiffrés)..."
                    />
                  </div>
                </div>
              </div>
            ))}

            <button 
              type="button" 
              onClick={addExperience} 
              className="btn-secondary"
              style={{ width: '100%' }}
            >
              <Plus size={16} />
              Ajouter une expérience
            </button>
          </Accordion>

          {/* SECTION 3: Education / Formation */}
          <Accordion title="Formation" icon={GraduationCap} badgeCount={education.length} defaultOpen={false} sectionId="education">
            {education.map((edu, index) => (
              <div key={edu.id} className="form-item-box">
                <div className="flex justify-between items-center" style={{ marginBottom: '10px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--color-primary)' }}>
                    Formation #{index + 1}
                  </span>
                  <button 
                    type="button" 
                    onClick={() => removeEducation(edu.id)} 
                    className="btn-delete"
                    title="Supprimer cette formation"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div style={{ marginBottom: '10px' }}>
                  <label className="label">Diplôme / Intitulé</label>
                  <input 
                    type="text" 
                    value={edu.degree} 
                    onChange={(e) => updateEducation(edu.id, 'degree', e.target.value)} 
                    className="input-field" 
                    list="cv-degrees"
                    placeholder={CV_PLACEHOLDERS.education.degree} 
                  />
                </div>

                <div style={{ marginBottom: '10px' }}>
                  <label className="label">École / Université</label>
                  <input
                    type="text"
                    value={edu.school}
                    onChange={(e) => updateEducation(edu.id, 'school', e.target.value)}
                    className="input-field"
                    placeholder={CV_PLACEHOLDERS.education.school}
                  />
                </div>

                {/* Période : début et fin sur toute la largeur, comme pour les expériences. */}
                <div className="edu-dates">
                  <div>
                    <label className="label">Début</label>
                    <MonthYearPicker
                      value={edu.startDate}
                      onChange={(value) => updateEducation(edu.id, 'startDate', value)}
                      placeholder="Ex. Sept. 2019"
                      label="Début de la formation"
                    />
                  </div>
                  <div>
                    <label className="label">Fin</label>
                    <MonthYearPicker
                      value={edu.endDate}
                      onChange={(value) => updateEducation(edu.id, 'endDate', value)}
                      placeholder="Ex. Juil. 2022"
                      label="Fin de la formation"
                      allowPresent
                    />
                  </div>
                </div>

                <div style={{ marginTop: '10px' }}>
                  <div className="flex justify-between items-center" style={{ marginBottom: '6px' }}>
                    <label className="label" style={{ marginBottom: 0 }}>Description (Optionnel)</label>
                  </div>
                  <div style={{ marginTop: '4px' }}>
                    <RichTextEditor 
                      value={edu.description || ''} 
                      onChange={(html) => updateEducation(edu.id, 'description', html)} 
                      placeholder="Ajoutez une description de votre formation..."
                    />
                    <InlineAIAssistant 
                      currentText={edu.description}
                      onApply={(newHtml) => updateEducation(edu.id, 'description', newHtml)}
                      userRole={personalInfo.title || 'Diplômé'}
                      extraContext={`${edu.degree || ''} ${edu.school ? 'chez ' + edu.school : ''}`.trim()}
                      contextType="education"
                      placeholder="Consigne libre (ex: projets de fin d'études et mention obtenue)..."
                    />
                  </div>
                </div>
              </div>
            ))}

            <button 
              type="button" 
              onClick={addEducation} 
              className="btn-secondary"
              style={{ width: '100%' }}
            >
              <Plus size={16} />
              Ajouter une formation
            </button>
          </Accordion>

          {/* SECTION 4: Compétences (Skills) */}
          <Accordion title="Compétences" icon={PenTool} badgeCount={skills.length} defaultOpen={false} sectionId="skills">
            <div className="flex justify-between items-center" style={{ marginBottom: '12px' }}>
              <label className="label" style={{ marginBottom: 0 }}>Ajouter une compétence</label>
              <button 
                type="button" 
                disabled={isSuggestingSkills}
                onClick={handleSuggestSkills} 
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-accent-ink)',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: isSuggestingSkills ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  opacity: isSuggestingSkills ? 0.7 : 1
                }}
              >
                {isSuggestingSkills ? (
                  <>
                    <Loader2 size={13} className="spin-animate" />
                    <span>Génération en cours...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-robot" style={{ fontSize: '13px' }} />
                    <span>Rédiger avec IA</span>
                  </>
                )}
              </button>
            </div>
            {skillsAiError && (
              <div style={{ color: '#DC2626', fontSize: '11.5px', marginBottom: '8px' }}>
                {skillsAiError}
              </div>
            )}
            <div style={{ marginBottom: '16px' }}>
              <form onSubmit={handleAddSkill} className="flex gap-2">
                <input 
                  type="text" 
                  value={newSkillInput} 
                  onChange={(e) => setNewSkillInput(e.target.value)} 
                  className="input-field" 
                  placeholder="ex: React.js, Négociation, Python..." 
                />
                <button type="submit" className="btn-primary" style={{ padding: '0 16px' }}>
                  <Plus size={16} />
                </button>
              </form>
            </div>
            <SkillSuggestions personalInfo={personalInfo} experiences={experiences} skills={skills} onAdd={addSkill} />

            <div className="flex flex-wrap gap-2" style={{ marginBottom: '8px' }}>
              {skills.map((skill) => (
                <span 
                  key={skill} 
                  style={{ 
                    backgroundColor: 'var(--color-surface)', 
                    border: '1px solid var(--color-border)', 
                    padding: '5px 10px', 
                    borderRadius: 'var(--radius-full)', 
                    fontSize: '13px',
                    color: 'var(--color-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {skill}
                  <button 
                    type="button" 
                    onClick={() => removeSkill(skill)}
                    style={{ color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center' }}
                    title="Supprimer cette compétence"
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
          </Accordion>

          {/* SECTION 5: Langues (Languages) */}
          <Accordion title="Langues" icon={Globe} badgeCount={languages.length} defaultOpen={false} sectionId="languages">
            {languages.map((lang) => (
              <div key={lang.id} className="form-item-box" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                <input 
                  type="text" 
                  value={lang.name} 
                  onChange={(e) => updateLanguage(lang.id, 'name', e.target.value)} 
                  className="input-field" 
                  list="cv-languages"
                  placeholder={CV_PLACEHOLDERS.language.name} 
                />
                <select
                  value={lang.level || ''}
                  onChange={(e) => updateLanguage(lang.id, 'level', e.target.value)}
                  className="input-field lang-level-select"
                  aria-label="Niveau de langue"
                >
                  <option value="">Niveau…</option>
                  {[...new Set([...LANGUAGE_LEVELS, ...(lang.level ? [lang.level] : [])])].map((level) => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
                <button 
                  type="button" 
                  onClick={() => removeLanguage(lang.id)} 
                  className="btn-delete"
                  title="Supprimer cette langue"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}

            <button 
              type="button" 
              onClick={addLanguage} 
              className="btn-secondary"
              style={{ width: '100%' }}
            >
              <Plus size={16} />
              Ajouter une langue
            </button>
          </Accordion>

          <div
            className="editor-cover-letter-cta"
            style={{
              marginTop: '24px',
              padding: '16px 18px',
              borderRadius: '14px',
              border: '1px solid rgba(255, 225, 77, 0.25)',
              background: 'linear-gradient(135deg, rgba(255, 225, 77, 0.08) 0%, rgba(27, 48, 65, 0.04) 100%)'
            }}
          >
            <p style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-primary)', marginBottom: '6px' }}>
              Lettre de motivation
            </p>
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', lineHeight: 1.45, marginBottom: '12px' }}>
              Créez une lettre assortie au modèle <strong>{selectedTemplate || 'sélectionné'}</strong>, avec l&apos;IA et export PDF.
            </p>
            <Link
              to="/lettre-motivation"
              className="btn-secondary"
              style={{
                width: '100%',
                justifyContent: 'center',
                textDecoration: 'none',
                fontWeight: 700,
                borderColor: 'var(--color-coral)',
                color: 'var(--color-accent-ink)'
              }}
            >
              Rédiger ma lettre de motivation →
            </Link>
          </div>
        </div>

        {/* Right Panel: Live CV Preview */}
        <div className="editor-right-panel">
          <CVPreview isActiveTab={mobileTab === 'preview'} />
        </div>
      </div>

    </div>
  )
}
