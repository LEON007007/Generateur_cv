import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useUser } from '@clerk/react'
import { ArrowLeft, ArrowRight, BellRing, Check, Compass, Download, Loader2, Volume2, VolumeX, X } from 'lucide-react'
import { canEnablePush, enablePush, pushState } from '../../controllers/pushController'
import { useGuide } from '../../models/guideStore'
import { installApp, installState } from '../../models/install'
import { getTour, POSES, WELCOME_TOUR_ID } from '../../models/guideTours'
import { guideSounds, hasGuideVoice, isGuideSoundMuted, loadGuideVoices, onGuideSoundChange, playGuideVoice, preloadGuideVoice, setGuideSoundMuted, stopGuideVoice } from '../../models/guideSounds'
import '../styles/guide.css'

/**
 * Guide animé : l'avatar de Léon présente chaque étape sur une note punaisée.
 * Pour passer à l'étape suivante, un fil se tend de la punaise de la note actuelle vers celle de
 * la note suivante ; la note actuelle s'efface au fur et à mesure, et le fil disparaît au moment
 * où il atteint la nouvelle note, qui se pose alors (même esprit que le tableau de la page d'accueil).
 */

const THREAD_MS = 380
const MARGIN = 12
const GAP = 18

// Activation des notifications : ce que Léon dit selon la réponse de l'appareil (`push`), à la place du texte de l'étape.
const PUSH_STEP = {
  slow: { title: 'Autorise sur ton écran', text: 'Ton appareil attend ta réponse : touche « Autoriser ». Tu ne vois rien ? Regarde la petite cloche ou le cadenas, en haut, à côté de l’adresse.' },
  granted: { pose: 'bravo', title: 'C’est activé !', text: 'Regarde, un premier message vient d’arriver sur ton appareil. On reprend la visite.' },
  default: { pose: 'reflechit', title: 'Pas encore activé', text: 'La question s’est fermée sans réponse. Touche « Réessayer », puis « Autoriser ».' },
  denied: { pose: 'reflechit', title: 'Ton appareil dit non', text: 'Les notifications de douzCv sont bloquées. Ouvre les réglages de ton appareil ou de ton navigateur, puis Notifications, puis douzCv, et autorise. Reviens ensuite toucher « Réessayer ».' },
  error: { pose: 'reflechit', title: 'Ça n’a pas marché', text: 'Vérifie ta connexion internet, puis touche « Réessayer ».' }
}
const INSTALLED = { pose: 'bravo', title: 'C’est installé !', text: 'Tu trouveras douzCv avec tes autres applications. On reprend la visite.' }
const MAX_REFUSALS = 2 // l'appareil bloque vraiment les notifications : au-delà, la visite peut continuer sans, sinon la personne serait enfermée
const PUSH_SLOW_MS = 9000 // certains navigateurs posent la question dans un coin, sans rien afficher au milieu
const PAGE_MAX_MS = 5000 // temps laissé à une page pour s'afficher avant de poser la note

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2)
const pad2 = (value) => String(value).padStart(2, '0')

// Premier élément visible parmi les sélecteurs de l'étape.
function findTarget(selectors) {
  for (const selector of selectors || []) {
    for (const element of document.querySelectorAll(selector)) {
      const rect = element.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== 'hidden') return element
    }
  }
  return null
}

// Zone mise en lumière : l'élément avec une marge, limité à l'écran.
function spotRect(element) {
  if (!element) return null
  const rect = element.getBoundingClientRect()
  const left = Math.max(4, rect.left - 8)
  const top = Math.max(4, rect.top - 8)
  const right = Math.min(window.innerWidth - 4, rect.right + 8)
  const bottom = Math.min(window.innerHeight - 4, rect.bottom + 8)
  if (right - left < 8 || bottom - top < 8) return null
  return { left, top, width: right - left, height: bottom - top }
}

// Position de la note : à côté de l'élément mis en lumière, sinon en zigzag d'une étape à l'autre.
function placeCard(size, spot, index) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clampX = (x) => Math.max(MARGIN, Math.min(vw - size.width - MARGIN, x))
  const clampY = (y) => Math.max(MARGIN, Math.min(vh - size.height - MARGIN, y))

  if (spot) {
    const fitsBelow = vh - (spot.top + spot.height) >= size.height + GAP + MARGIN
    const fitsAbove = spot.top >= size.height + GAP + MARGIN
    const fitsLeft = spot.left >= size.width + GAP + MARGIN
    const fitsRight = vw - (spot.left + spot.width) >= size.width + GAP + MARGIN
    const centerX = clampX(spot.left + spot.width / 2 - size.width / 2)
    const centerY = clampY(spot.top + spot.height / 2 - size.height / 2)
    // Élément bas et large (lien, barre) : la note se met dessous ou dessus.
    const flat = spot.height < 140
    const order = flat ? ['below', 'above', 'left', 'right'] : ['left', 'right', 'below', 'above']
    for (const side of order) {
      if (side === 'below' && fitsBelow) return { left: centerX, top: spot.top + spot.height + GAP }
      if (side === 'above' && fitsAbove) return { left: centerX, top: spot.top - GAP - size.height }
      if (side === 'left' && fitsLeft) return { left: spot.left - GAP - size.width, top: centerY }
      if (side === 'right' && fitsRight) return { left: spot.left + spot.width + GAP, top: centerY }
    }
    // Grand élément : la note se pose dans un coin, par-dessus.
    return { left: clampX(vw - size.width - MARGIN * 2), top: clampY(vh - size.height - MARGIN * 2) }
  }

  const even = index % 2 === 0
  return {
    left: clampX(even ? vw / 2 - size.width * 0.78 : vw / 2 - size.width * 0.22),
    top: clampY(even ? vh * 0.1 : vh * 0.26)
  }
}

// Centre de la punaise d'une note.
function pinCenter(card) {
  const pin = card?.querySelector('.guide-pin')
  if (!pin) return null
  const rect = pin.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

// Fil légèrement détendu entre deux punaises.
function threadPath(a, b) {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
  const cx = horizontal ? mx : mx + (mx < window.innerWidth / 2 ? 130 : -130)
  const cy = horizontal ? my + 110 : my
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
}

// Texte tapé au fil de la parole de l'avatar.
//  mode « wait » : rien d'affiché (la voix se prépare) ; « type » : le texte s'écrit en totalMs ;
//  « full » : texte affiché d'un coup.
function useTyping(text, mode, totalMs) {
  const [count, setCount] = useState(mode === 'full' ? text.length : 0)
  useEffect(() => {
    if (mode === 'full') { setCount(text.length); return undefined }
    setCount(0)
    if (mode === 'wait') return undefined
    const perTick = Math.max(0.5, (text.length * 22) / Math.max(600, totalMs))
    let shown = 0
    const timer = window.setInterval(() => {
      shown = Math.min(text.length, shown + perTick)
      setCount((value) => Math.max(value, Math.floor(shown)))
      if (shown >= text.length) window.clearInterval(timer)
    }, 22)
    return () => window.clearInterval(timer)
  }, [text, mode, totalMs])
  return [count, () => setCount(text.length)]
}

// Son du guide activé ou coupé (partagé entre toutes les notes).
function useGuideSound() {
  const [muted, setMuted] = useState(isGuideSoundMuted)
  useEffect(() => onGuideSoundChange(setMuted), [])
  const toggle = () => {
    setGuideSoundMuted(!muted)
    if (muted) guideSounds.toggleOn()
  }
  return [muted, toggle]
}

// Durée d'écriture du texte quand Léon n'a pas de voix enregistrée.
const DEFAULT_TYPING_MS = 850

function GuideCard({ cardRef, step, index, total, tour, pos, pending, entering, voiceDelay = 0, push, isLocked, onPush, installed, onInstall, onPrev, onNext, onGoTo, onClose, onFinish, onCta, onWelcome }) {
  const pose = POSES[step.pose] || POSES.neutre
  // Espaces insécables : ni guillemet ni ponctuation seuls en début ou fin de ligne.
  const text = (window.langue?.t(step.text) ?? step.text).replace(/« | (?=[»:;!?])/g, (match) => match.replace(' ', '\u00a0'))
  const reduced = prefersReducedMotion()
  const [muted, toggleSound] = useGuideSound()
  const primaryRef = useRef(null)

  // Voix enregistrée de l'étape : 'loading' → 'playing' → 'done', ou 'none' (pas de voix : seulement les effets sonores).
  const voiceKey = `${tour.id}-${pad2(index + 1)}`
  const [voice, setVoice] = useState({ state: pending || hasGuideVoice(voiceKey) === false ? 'none' : 'loading', ms: DEFAULT_TYPING_MS })
  const voiceRef = useRef(null)
  const startDelay = useRef(voiceDelay) // figé à l’apparition de la note
  useEffect(() => {
    // Étape sans voix : le texte s'écrit tout de suite, sans attendre.
    if (pending || hasGuideVoice(voiceKey) === false) return undefined
    let alive = true
    const timer = window.setTimeout(() => {
      playGuideVoice(voiceKey).then((result) => {
        if (!alive) return
        if (!result) { setVoice({ state: 'none', ms: DEFAULT_TYPING_MS }); return }
        voiceRef.current = result
        result.element.onended = () => { if (alive) setVoice((current) => ({ ...current, state: 'done' })) }
        setVoice({ state: 'playing', ms: Math.max(800, result.duration * 1000 * 0.92) })
      })
    }, startDelay.current)
    return () => { alive = false; window.clearTimeout(timer); stopGuideVoice(voiceKey); voiceRef.current = null }
  }, [pending, voiceKey])
  // Son coupé pendant que Léon parle : on passe au texte complet.
  useEffect(() => { if (muted && voice.state === 'playing') setVoice((current) => ({ ...current, state: 'done' })) }, [muted, voice.state])

  const typingMode = pending || reduced ? 'full' : voice.state === 'loading' ? 'wait' : 'type'
  const [typed, finishTyping] = useTyping(text, typingMode, voice.ms)
  const typing = typed < text.length
  const recorded = voice.state === 'playing'
  const speaking = recorded || (voice.state === 'none' && typing && !pending)
  const [mouthOpen, setMouthOpen] = useState(false)

  // Bouche : suit le volume de la voix enregistrée, sinon s'ouvre et se ferme en rythme.
  useEffect(() => {
    if (!speaking || !pose.talk) { setMouthOpen(false); return undefined }
    if (recorded) {
      const timer = window.setInterval(() => {
        const level = voiceRef.current?.level?.()
        setMouthOpen((open) => (level == null ? !open : level > 0.035))
      }, 90)
      return () => window.clearInterval(timer)
    }
    const timer = window.setInterval(() => setMouthOpen((open) => !open), 150)
    return () => window.clearInterval(timer)
  }, [speaking, recorded, pose.talk])

  useEffect(() => {
    if (!pending && pos) primaryRef.current?.focus({ preventScroll: true })
  }, [pending, pos])

  const isLast = index === total - 1
  const style = pos
    ? { left: pos.left, top: pos.top, '--rot': `${index % 2 ? 1.1 : -1.3}deg` }
    : { left: 0, top: 0 }

  return (
    <div
      ref={cardRef}
      className={`guide-card${pending ? ' is-pending' : ''}${entering && pos ? ' is-entering' : ''}`}
      style={style}
      aria-hidden={pending || undefined}
    >
      <div className={`guide-avatar${speaking ? ' is-speaking' : ''}`} aria-hidden="true">
        <img src={pose.src} alt="" className={mouthOpen ? 'is-hidden' : undefined} />
        {pose.talk && <img src={pose.talk} alt="" className={mouthOpen ? undefined : 'is-hidden'} />}
      </div>

      <div className="guide-paper">
        <span className="guide-pin" aria-hidden="true" />
        <div className="guide-tools">
          <button type="button" className="guide-sound" onClick={toggleSound} aria-label={muted ? 'Activer le son du guide' : 'Couper le son du guide'} aria-pressed={!muted} tabIndex={pending ? -1 : 0}>
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          {!isLocked && (
            <button type="button" className="guide-stop" onClick={isLast ? onFinish : onClose} tabIndex={pending ? -1 : 0}>
              <X size={16} aria-hidden="true" /> Arrêter
            </button>
          )}
        </div>
        <p className="guide-kicker">{pad2(index + 1)} / {pad2(total)} · {tour.label}</p>
        <h2 className="guide-title" id={pending ? undefined : 'guide-title'}>{step.title}</h2>
        <p className="guide-text" onClick={finishTyping} aria-live={step.push || step.install ? 'polite' : undefined}>
          <span className="sr-only">{text}</span>
          <span aria-hidden="true">
            {text.slice(0, typed)}
            <span className="guide-text-rest">{text.slice(typed)}</span>
          </span>
        </p>

        <div className="guide-dots" aria-hidden={pending || undefined}>
          {Array.from({ length: total }, (_, dot) => (
            <button
              key={dot}
              type="button"
              tabIndex={-1}
              className={`guide-dot${dot === index ? ' is-active' : ''}${dot < index ? ' is-done' : ''}`}
              onClick={() => onGoTo(dot)}
              aria-label={`Étape ${dot + 1}`}
            />
          ))}
        </div>

        <div className="guide-actions">
          {step.push && push !== 'granted'
            ? !isLocked && push !== 'busy' && <button type="button" className="guide-btn guide-btn--ghost" onClick={onNext}>Continuer sans</button>
            : step.install && !installed ? <button type="button" className="guide-btn guide-btn--ghost" onClick={onNext} tabIndex={pending ? -1 : 0}>Plus tard</button>
            : index > 0 && <button type="button" className="guide-btn guide-btn--ghost" onClick={onPrev} tabIndex={pending ? -1 : 0}><ArrowLeft size={15} aria-hidden="true" /> Précédent</button>}
          {step.push && push !== 'granted' ? (
            <button ref={primaryRef} type="button" className="guide-btn guide-btn--primary" onClick={onPush} disabled={push === 'busy' || push === 'slow'} tabIndex={pending ? -1 : 0}>
              {push === 'busy' || push === 'slow' ? <><Loader2 size={15} className="spin-animate" aria-hidden="true" /> J’attends…</> : <><BellRing size={15} aria-hidden="true" /> {push ? 'Réessayer' : 'Activer'}</>}
            </button>
          ) : step.install && !installed ? (
            <button ref={primaryRef} type="button" className="guide-btn guide-btn--primary" onClick={onInstall} tabIndex={pending ? -1 : 0}>
              <Download size={15} aria-hidden="true" /> Installer
            </button>
          ) : step.cta ? (
            <button ref={primaryRef} type="button" className="guide-btn guide-btn--primary" onClick={() => onCta(step.cta)} tabIndex={pending ? -1 : 0}>
              {step.cta.label} <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : isLast ? (
            <button ref={primaryRef} type="button" className="guide-btn guide-btn--primary" onClick={onFinish} tabIndex={pending ? -1 : 0}>
              <Check size={15} aria-hidden="true" /> Terminer
            </button>
          ) : (
            <button ref={primaryRef} type="button" className="guide-btn guide-btn--primary" onClick={onNext} tabIndex={pending ? -1 : 0}>
              {step.next || 'Suivant'} <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {isLast && tour.id !== WELCOME_TOUR_ID && (
          <button type="button" className="guide-tour-link" onClick={onWelcome} tabIndex={pending ? -1 : 0}>
            <Compass size={14} aria-hidden="true" /> Voir la visite complète de DouzCV
          </button>
        )}
      </div>
    </div>
  )
}

function GuideTour({ tour, steps, userId, onClose, onStart }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [home] = useState(location.pathname + location.search + location.hash) // page où le guide a commencé : on y revient
  const [push, setPush] = useState('') // '' | 'busy' | 'slow' | 'granted' | 'default' | 'denied' | 'error' (voir PUSH_STEP)
  const [refusals, setRefusals] = useState(0)
  const [installed, setInstalled] = useState(false)
  const pageTimer = useRef(0)
  const [active, setActive] = useState({ index: 0, pos: null })
  const [pending, setPending] = useState(null) // { index, pos, spot }
  const [spot, setSpot] = useState(null)
  const activeRef = useRef(null)
  const pendingRef = useRef(null)
  const pathRef = useRef(null)
  const headRef = useRef(null)
  const busy = useRef(false)
  const frame = useRef(0)

  // Images chargées d'avance : pas de clignement quand la bouche bouge.
  useEffect(() => {
    steps.forEach((step) => {
      const pose = POSES[step.pose]
      ;[pose?.src, pose?.talk].filter(Boolean).forEach((src) => { new Image().src = src })
    })
  }, [steps])

  // Léon apparaît : petit son d'entrée, et sa voix (déjà chargée) démarre au même instant.
  useEffect(() => {
    guideSounds.appear()
    loadGuideVoices()
    return () => stopGuideVoice()
  }, [])
  // La voix de l'étape suivante se charge pendant qu'on lit celle-ci.
  useEffect(() => {
    if (active.index + 1 < steps.length) preloadGuideVoice(`${tour.id}-${pad2(active.index + 2)}`)
  }, [active.index, steps.length, tour.id])

  // La page derrière ne défile plus pendant le guide.
  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = previous; cancelAnimationFrame(frame.current) }
  }, [])

  // Prépare une étape : élément cible amené à l'écran, mise en lumière et place de la note.
  const layoutStep = useCallback((index, card) => {
    const target = findTarget(steps[index].target)
    // Bouton à toucher : en haut, pour que la note tienne dessous sans le cacher.
    target?.scrollIntoView({ block: steps[index].push || steps[index].install ? 'start' : 'center', inline: 'nearest', behavior: 'instant' })
    const rect = spotRect(target)
    const size = { width: card.offsetWidth, height: card.offsetHeight }
    return { spot: rect, pos: placeCard(size, rect, index) }
  }, [steps])

  // Première note (et après un redimensionnement).
  useLayoutEffect(() => {
    if (active.pos || !activeRef.current) return
    const { spot: rect, pos } = layoutStep(active.index, activeRef.current)
    setSpot(rect)
    setActive((current) => ({ ...current, pos }))
  }, [active, layoutStep])

  // Note suivante : mesurée et placée, encore invisible.
  useLayoutEffect(() => {
    if (!pending || pending.pos || !pendingRef.current) return
    const { spot: rect, pos } = layoutStep(pending.index, pendingRef.current)
    setPending((current) => ({ ...current, pos, spot: rect }))
  }, [pending, layoutStep])

  // Le fil se tend vers la note suivante pendant que l'actuelle s'efface.
  useEffect(() => {
    if (!pending?.pos) return undefined
    const finish = () => {
      guideSounds.land()
      setActive({ index: pending.index, pos: pending.pos, entering: true })
      setPending(null)
      busy.current = false
    }
    setSpot(pending.spot)
    const from = pinCenter(activeRef.current)
    const to = pinCenter(pendingRef.current)
    const path = pathRef.current
    if (prefersReducedMotion() || !from || !to || !path) { finish(); return undefined }

    guideSounds.thread()
    path.setAttribute('d', threadPath(from, to))
    const length = path.getTotalLength()
    const card = activeRef.current
    const startedAt = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - startedAt) / THREAD_MS)
      const head = easeInOut(t)
      // La queue du fil le suit : il disparaît entièrement en touchant la nouvelle punaise.
      const tail = t < 0.42 ? 0 : easeInOut((t - 0.42) / 0.58)
      path.style.strokeDasharray = `${Math.max(0, head - tail) * length} ${length * 2}`
      path.style.strokeDashoffset = `${-tail * length}`
      const point = path.getPointAtLength(head * length)
      headRef.current?.setAttribute('cx', point.x)
      headRef.current?.setAttribute('cy', point.y)
      headRef.current?.setAttribute('opacity', t < 1 ? '1' : '0')
      if (card) {
        const fade = easeInOut(Math.min(1, t * 1.1))
        card.style.opacity = String(1 - fade)
        card.style.translate = `0 ${fade * 16}px`
        card.style.scale = String(1 - fade * 0.05)
      }
      if (t < 1) frame.current = requestAnimationFrame(tick)
      else {
        path.style.strokeDasharray = `0 ${length * 2}`
        finish()
      }
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [pending])

  // La cloche est obligatoire : ni les points ni les flèches ne la sautent, et une fois devant, on n'arrête pas la visite.
  const gate = push === 'granted' || refusals >= MAX_REFUSALS ? -1 : steps.findIndex((step) => step.push)
  const isLocked = gate >= 0 && active.index === gate
  const goTo = useCallback((wanted) => {
    const index = gate >= 0 ? Math.min(wanted, gate) : wanted
    if (busy.current || isLocked || index < 0 || index >= steps.length || index === active.index) return
    busy.current = true
    const show = () => setPending({ index, pos: null, spot: null })
    const page = steps[index].path || home
    if (page.split(/[?#]/)[0] === location.pathname) { show(); return }
    // L'étape se passe sur une autre page : on y va, et la note se pose quand ce qu'elle montre est là.
    navigate(page)
    const limit = Date.now() + PAGE_MAX_MS
    const wait = () => { if (findTarget(steps[index].target) || Date.now() > limit) show(); else pageTimer.current = window.setTimeout(wait, 80) }
    pageTimer.current = window.setTimeout(wait, 200)
  }, [active.index, steps, gate, isLocked, home, location.pathname, navigate])
  useEffect(() => () => window.clearTimeout(pageTimer.current), [])

  // Le texte change avec la réponse de l'appareil : la note se replace.
  const answerPush = useCallback((state) => { setPush(state); setActive((current) => ({ ...current, pos: null, entering: false })) }, [])
  const activatePush = async () => {
    setPush('busy')
    const slow = window.setTimeout(answerPush, PUSH_SLOW_MS, 'slow')
    try {
      const answer = await enablePush(userId) // appelé dans le geste de la personne : l'iPhone l'exige
      if (answer === 'granted') { guideSounds.success(); window.dispatchEvent(new Event('push-change')) } // Paramètres se met à jour
      window.clearTimeout(slow)
      if (answer === 'denied') setRefusals((count) => count + 1)
      answerPush(answer)
    } catch (error) {
      console.warn('[guide] notifications :', error.message)
      window.clearTimeout(slow)
      setRefusals((count) => count + 1)
      answerPush('error')
    }
  }
  // Installée ou non, la visite continue.
  const install = async () => {
    if (!await installApp()) { goTo(active.index + 1); return }
    guideSounds.success()
    setInstalled(true)
    setActive((current) => ({ ...current, pos: null, entering: false }))
  }
  // Activé, ou installé : on laisse lire la bonne nouvelle, puis la visite reprend toute seule.
  useEffect(() => {
    if (!(steps[active.index].push ? push === 'granted' : steps[active.index].install && installed)) return undefined
    const timer = window.setTimeout(goTo, 3200, active.index + 1)
    return () => window.clearTimeout(timer)
  }, [push, installed, active.index, steps, goTo])

  // Redimensionnement : la note et la mise en lumière se replacent.
  useEffect(() => {
    let timer = 0
    const onResize = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { if (!busy.current) setActive((current) => ({ ...current, pos: null, entering: false })) }, 120)
    }
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize); window.clearTimeout(timer) }
  }, [])

  // Clavier : Échap arrête, flèches pour naviguer.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !isLocked) { guideSounds.close(); onClose() }
      else if (event.key === 'ArrowRight') goTo(active.index + 1)
      else if (event.key === 'ArrowLeft') goTo(active.index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active.index, goTo, isLocked, onClose])

  const finish = () => { guideSounds.success(); onClose({ completed: true }) }
  const dismiss = () => { guideSounds.close(); onClose() }
  const handleCta = (cta) => { finish(); navigate(cta.to) }
  const step = steps[active.index]
  // Étapes où l'élément éclairé se touche, comme le bouton de la note.
  const touchSpot = step.next ? () => goTo(active.index + 1) : step.push && !['busy', 'slow', 'granted'].includes(push) ? activatePush : step.install && !installed ? install : undefined
  const common = {
    total: steps.length, push, onPush: activatePush, installed, onInstall: install, tour, onClose: dismiss, onFinish: finish, onGoTo: goTo, onCta: handleCta,
    onWelcome: () => { finish(); onStart(WELCOME_TOUR_ID) }
  }

  return (
    <div className="guide-layer" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <div
        className={`guide-spot${spot ? '' : ' is-empty'}${touchSpot && !pending ? ' is-touch' : ''}`}
        onClick={touchSpot}
        style={spot
          ? { left: spot.left, top: spot.top, width: spot.width, height: spot.height }
          : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 }}
        aria-hidden="true"
      />

      <svg className="guide-thread" aria-hidden="true">
        <path ref={pathRef} className="guide-thread-line" style={{ strokeDasharray: '0 99999' }} />
        <circle ref={headRef} className="guide-thread-head" r="7" opacity="0" />
      </svg>

      <GuideCard
        key={`card-${active.index}`}
        cardRef={activeRef}
        step={step.push && PUSH_STEP[push] ? { ...step, ...PUSH_STEP[push] } : step.install && installed ? { ...step, ...INSTALLED } : step}
        index={active.index}
        pos={active.pos}
        isLocked={isLocked}
        entering={active.entering !== false}
        voiceDelay={0}
        onPrev={() => goTo(active.index - 1)}
        onNext={() => goTo(active.index + 1)}
        {...common}
      />
      {pending && (
        <GuideCard
          key={`pending-${pending.index}`}
          cardRef={pendingRef}
          step={steps[pending.index]}
          index={pending.index}
          pos={pending.pos}
          pending
          onPrev={() => {}}
          onNext={() => {}}
          {...common}
        />
      )}
    </div>
  )
}

/** Guide ouvert via le bouton « ? » ou automatiquement (nouveaux comptes, première visite). */
export default function Guide() {
  const tourId = useGuide((state) => state.tourId)
  const run = useGuide((state) => state.run)
  const close = useGuide((state) => state.close)
  const start = useGuide((state) => state.start)
  const userId = useUser().user?.id
  const tour = getTour(tourId)
  // Étapes figées à l'ouverture du guide.
  const steps = useMemo(() => (tour ? tour.steps({ bell: canEnablePush(userId) ? 'todo' : pushState(userId) === 'on' ? 'on' : '', install: installState() }) : []), [tour, run]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!tour || !steps.length) return null
  return <GuideTour key={run} tour={tour} steps={steps} userId={userId} onClose={close} onStart={start} />
}
