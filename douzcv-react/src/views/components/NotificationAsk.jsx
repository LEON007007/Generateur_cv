import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUser } from '@clerk/react'
import { BellRing, Loader2 } from 'lucide-react'
import { useSyncStatus } from '../../models/syncStatusStore'
import { alreadyNotified, askPushLater, enablePush, pushState, refreshPush } from '../../controllers/pushController'
import '../styles/notifications.css'

// Application installée : ouverte peu de temps, on demande vite. Dans un navigateur, la carte d'installation passe d'abord.
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const LEAVE_MS = 250

// Ne coupe ni le guide, ni une fenêtre ouverte, ni la carte d'installation, ni une saisie (mêmes règles que pwa-install.js).
// Ne cache pas non plus ce qu'il faut régler pour que l'envoi automatique marche, ni son « C'est parti ».
function isBusy() {
  const field = document.activeElement
  return document.hidden || document.querySelector('[role="dialog"], [role="alertdialog"], .douzcv-install, .run-fix, .morning-ready, .morning-flash') ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(field?.tagName) || field?.isContentEditable
}

/**
 * Carte qui demande l'accès aux notifications : à chaque visite, puis toutes les 3 minutes, jusqu'à l'accord.
 * Le compte les reçoit déjà ailleurs : on ne demande plus que dans l'application installée, une fois par visite
 * (chaque appareil a besoin de son propre accord : sans lui, le téléphone reste muet quand l'ordinateur sonne).
 */
export default function NotificationAsk() {
  const { user } = useUser()
  const userId = user?.id
  const navigate = useNavigate()
  const hydrated = useSyncStatus((state) => state.hydrated)
  const [step, setStep] = useState('') // '' | 'ask' | 'done' | 'denied'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const [mayAsk, setMayAsk] = useState(false)
  const [elsewhere, setElsewhere] = useState(false) // un autre appareil du compte est déjà prévenu

  // Application installée : noté dans le compte, pour que la carte d'installation (pwa-install.js) ne revienne sur aucun appareil ni navigateur.
  useEffect(() => {
    if (user?.unsafeMetadata.appInstallee) localStorage.setItem('pwa-install-done', '1')
    else if (user && isInstalled()) user.update({ unsafeMetadata: { ...user.unsafeMetadata, appInstallee: true } }).catch((failure) => console.warn('[installation]', failure.message))
  }, [user])

  useEffect(() => {
    if (userId && hydrated) alreadyNotified(userId).then((already) => { setElsewhere(already); setMayAsk(!already || isInstalled()) }, () => {})
  }, [userId, hydrated])

  // Bouton « Activer sur cet appareil » des Paramètres.
  useEffect(() => {
    const open = () => setStep(Notification.permission === 'denied' ? 'denied' : 'ask')
    window.addEventListener('push-ask', open)
    return () => window.removeEventListener('push-ask', open)
  }, [])

  useEffect(() => { refreshPush(userId).catch((failure) => console.warn('[notifications]', failure.message)) }, [userId])

  useEffect(() => {
    if (!userId || !mayAsk || step) return undefined
    const timer = window.setInterval(() => {
      const state = pushState(userId)
      if ((state === 'ask' || state === 'blocked') && !isBusy()) setStep(state === 'ask' ? 'ask' : 'denied')
    }, isInstalled() ? 4000 : 20000)
    return () => window.clearInterval(timer)
  }, [userId, mayAsk, step])

  // Notification touchée pendant que douzCv est ouvert : la bonne page s'affiche sans recharger (voir sw.js).
  useEffect(() => {
    const open = (event) => { if (event.data?.open) navigate(event.data.open) }
    navigator.serviceWorker?.addEventListener('message', open)
    return () => navigator.serviceWorker?.removeEventListener('message', open)
  }, [navigate])

  const close = () => {
    setLeaving(true)
    window.setTimeout(() => { setStep(''); setLeaving(false) }, LEAVE_MS)
  }
  const later = (nextVisit = elsewhere) => { askPushLater(nextVisit); close() }

  useEffect(() => {
    if (step !== 'done') return undefined
    const timer = window.setTimeout(close, 5000)
    return () => window.clearTimeout(timer)
  }, [step])

  const accept = async () => {
    setBusy(true)
    setError('')
    try {
      const permission = await enablePush(userId)
      window.dispatchEvent(new Event('push-change')) // Paramètres se met à jour
      if (permission === 'default') later() // question du téléphone fermée sans réponse
      else setStep(permission === 'granted' ? 'done' : 'denied')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (!step || !userId) return null
  const isPhone = window.matchMedia('(pointer: coarse)').matches
  return (
    <section className={`push-ask${leaving ? ' is-leaving' : ''}`} aria-labelledby="push-ask-title">
      {step === 'ask' && (
        <>
          <div className="push-ask-sample" aria-hidden="true">
            <img src="/icons/icon-192.png" alt="" width="40" height="40" />
            <p><strong>Un recruteur vous a écrit</strong>Au sujet de : Comptable à Douala</p>
          </div>
          <h2 id="push-ask-title">Recevoir les notifications ?</h2>
          <p>Candidature à valider, réponse d’un recruteur, nouvelles offres : votre {isPhone ? 'téléphone' : 'ordinateur'} vous prévient, même douzCv fermé.</p>
          {error && <p className="push-ask-error" role="alert">{error}</p>}
          <div className="push-ask-actions">
            <button type="button" className="push-ask-yes" onClick={accept} disabled={busy}>
              {busy ? <Loader2 size={18} className="spin-animate" aria-hidden="true" /> : <BellRing size={18} aria-hidden="true" />} {busy ? 'Activation…' : 'Activer les notifications'}
            </button>
            <button type="button" className="push-ask-later" onClick={() => later()} disabled={busy}>Plus tard</button>
          </div>
        </>
      )}
      {step === 'done' && (
        <div role="status">
          <h2 id="push-ask-title">Notifications activées</h2>
          <p>Un premier message vient d’arriver sur votre {isPhone ? 'téléphone' : 'ordinateur'}.</p>
        </div>
      )}
      {step === 'denied' && (
        <>
          <div role="status">
            <h2 id="push-ask-title">Les notifications sont bloquées</h2>
            <p>Pour changer d’avis, ouvrez les réglages {isInstalled() && isPhone ? 'du téléphone' : 'du navigateur'}, puis Notifications, puis douzCv.</p>
          </div>
          <div className="push-ask-actions"><button type="button" className="push-ask-yes" onClick={() => later(true)}>J’ai compris</button></div>
        </>
      )}
    </section>
  )
}
