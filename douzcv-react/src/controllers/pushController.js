/** Notifications sur cet appareil : accord de la personne, enregistrement (api/push) et retrait. Réception : public/sw.js. */
import { addConsent, hasConsent, removeConsent } from '../models/pushConsent'
import { getSupabase } from '../models/supabaseClient'
import { getSessionToken } from './geminiController'

// Clés sans le préfixe « douzcv » : l'application efface au démarrage les anciennes clés douzcv*.
const LATER_KEY = 'push-later' // (session) heure de la prochaine demande
const EVERY_MS = 3 * 60 * 1000 // même rythme que la carte d'installation (pwa-install.js)
const SAVED_KEY = 'push-saved' // (session) déjà vérifié depuis l'ouverture

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Cet appareil peut-il encore être activé ? Non s'il reçoit déjà les notifications, ou si le navigateur ne les connaît pas (Safari sur iPhone, hors application installée). */
export const canEnablePush = (userId) => Boolean(userId) && pushSupported() && !(Notification.permission === 'granted' && hasConsent(userId))

/** 'on' : accord donné ; 'ask' : à demander ; 'blocked' : refusé, seuls les réglages peuvent le changer ; 'none' : navigateur sans notifications, ou carte fermée il y a moins de 3 minutes. */
export function pushState(userId) {
  if (!userId || !pushSupported()) return 'none'
  if (Notification.permission === 'granted' && hasConsent(userId)) return 'on'
  if (Number(sessionStorage.getItem(LATER_KEY)) > Date.now()) return 'none'
  return Notification.permission === 'denied' ? 'blocked' : 'ask'
}

/** Le compte reçoit déjà les notifications sur un appareil, peut-être un autre que celui-ci (voir NotificationAsk). Dans le doute, oui. */
export async function alreadyNotified(userId) {
  const { data, error } = await getSupabase().from('push_subscriptions').select('endpoint').eq('user_id', userId).limit(1)
  return Boolean(error || data.length)
}

/** La carte revient 3 minutes après, ou seulement à la prochaine visite. */
export const askPushLater = (nextVisit) => sessionStorage.setItem(LATER_KEY, String(nextVisit ? Infinity : Date.now() + EVERY_MS))

async function callPush(body, failure = 'Les notifications n’ont pas pu être activées. Réessayez dans un instant.') {
  const token = await getSessionToken()
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous.')
  const response = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body)
  }).catch(() => { throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion internet.') })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(response.status < 500 && data.error ? data.error : failure)
  return data
}

function deviceName() {
  const ua = navigator.userAgent
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'iPad'
  return ['iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'Linux'].find((name) => ua.includes(name)) || ''
}

/** Enregistre cet appareil pour le compte. Renvoie l'enregistrement du service worker. */
async function saveDevice(userId) {
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    const { key } = await callPush({ action: 'key' })
    const applicationServerKey = Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
      .catch(() => { throw new Error('Ce navigateur n’a pas pu activer les notifications. Réessayez dans un instant.') })
  }
  await callPush({ action: 'subscribe', subscription: subscription.toJSON(), device: deviceName() })
  sessionStorage.setItem(SAVED_KEY, userId)
  return registration
}

/** À appeler juste après un appui (exigé par l'iPhone). Renvoie 'granted', 'denied' ou 'default' (question fermée sans répondre). */
export async function enablePush(userId) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission
  const registration = await saveDevice(userId)
  addConsent(userId)
  registration.showNotification('Notifications activées', { body: 'Vos prochaines nouvelles arriveront ici.', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'accord' }).catch(() => {})
  return permission
}

/** À chaque ouverture : l'adresse de l'appareil peut changer, le serveur garde la bonne. */
export async function refreshPush(userId) {
  if (pushState(userId) === 'on' && sessionStorage.getItem(SAVED_KEY) !== userId) await saveDevice(userId)
}

/** Déconnexion : cet appareil ne reçoit plus rien de ce compte, jusqu'à son retour. `forget` (effacement des données) retire aussi l'accord. Ne bloque jamais plus de 3 s. */
export async function stopPush({ forget } = {}) {
  if (forget) removeConsent(forget)
  sessionStorage.removeItem(SAVED_KEY)
  const stop = async () => {
    const subscription = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
    if (!subscription) return
    await Promise.allSettled([getSupabase()?.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint), subscription.unsubscribe()])
  }
  await Promise.race([stop(), new Promise((resolve) => { window.setTimeout(resolve, 3000) })]).catch((error) => console.warn('[notifications]', error.message))
}

/** Efface un de ses propres messages dans Recrutement, pour les deux personnes. */
export const unsendMessage = (conversationId, messageId) => callPush({ action: 'unsend', conversationId, messageId }, 'Le message n’a pas pu être supprimé. Réessayez dans un instant.')

/** Un message vient de partir dans Recrutement : prévient l'autre personne, sans faire attendre ni échouer l'envoi. */
export function notifyMessage(conversationId) {
  callPush({ action: 'message', conversationId }).catch((error) => console.warn('[notifications]', error.message))
}
