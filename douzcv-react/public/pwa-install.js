// douzCv installable : enregistre le service worker, sait si l'application est installée (window.douzcvInstall) et la propose
// sur la page d'accueil, à chaque visite puis toutes les 3 minutes. Dans l'application React, c'est InstallBar.jsx qui la
// propose, sur chaque écran. Une fois installée, plus jamais.
//
// Comment on le sait : Chrome et ses cousins n'envoient « beforeinstallprompt » que si l'application n'est PAS installée ici.
// L'iPhone ne dit rien : quand la personne ouvre l'application installée, c'est noté dans son compte (NotificationAsk.jsx).
(function () {
  if (window.__douzcvPwa) return
  window.__douzcvPwa = true

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {})
    })
  }

  var EVERY_MS = 3 * 60 * 1000
  // Clés sans le préfixe « douzcv » : l'application efface au démarrage les anciennes clés douzcv*.
  var DONE_KEY = 'pwa-install-done' // 'ici' : installée depuis ce navigateur ; '1' : le compte le sait (sur n'importe quel appareil)
  var ua = navigator.userAgent || ''
  var isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  // Navigateurs sans bouton d'installation : on montre le geste. Impossible dans Facebook ou Instagram.
  var gesture = /FBAN|FBAV|Instagram|musical_ly|Bytedance/i.test(ua) ? ''
    : isIos ? 'Touchez Partager (le carré avec une flèche), puis « Sur l’écran d’accueil ».'
      : /android.*firefox/i.test(ua) ? 'Ouvrez le menu ⋮ du navigateur, puis touchez « Installer ».' : ''
  var deferredPrompt = null
  var card = null
  var nextAt = 0 // la carte fermée revient 3 minutes après

  function read(area, key) { try { return window[area].getItem(key) } catch (e) { return null } }
  function write(area, key, value) { try { window[area].setItem(key, value) } catch (e) {} }
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  }
  // Ne coupe ni l'ouverture animée, ni le guide, ni une fenêtre ouverte, ni la demande de notifications, ni une saisie en cours.
  function isBusy() {
    var field = document.activeElement
    return document.hidden || document.querySelector('.has-intro, [role="dialog"], [role="alertdialog"], .push-ask') ||
      (field && (/^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName) || field.isContentEditable))
  }
  function changed() { window.dispatchEvent(new Event('douzcv-install')) }
  // 'app' : on est dans l'application installée ; 'done' : installée ; 'ready' : le navigateur peut l'installer ; 'again' : pareil,
  // mais le compte l'a déjà sur un autre appareil ; 'gesture' : à faire à la main ; '' : impossible ici, ou déjà installée.
  function state() {
    if (isStandalone()) return 'app'
    var done = read('localStorage', DONE_KEY)
    if (deferredPrompt) return done ? 'again' : 'ready'
    return done ? 'done' : gesture ? 'gesture' : ''
  }
  // À appeler dans un appui. Renvoie une promesse : true si la personne a dit oui.
  function install() {
    var promptEvent = deferredPrompt
    if (!promptEvent) return Promise.resolve(false)
    deferredPrompt = null // ne sert qu'une fois ; Chrome en renvoie un autre après un refus
    promptEvent.prompt()
    return promptEvent.userChoice.then(function (choice) {
      if (choice.outcome === 'accepted') installed('ici')
      else changed()
      return choice.outcome === 'accepted'
    }, function () { changed(); return false })
  }
  function hide() {
    if (!card) return
    nextAt = Date.now() + EVERY_MS
    card.classList.remove('is-visible')
    var old = card
    card = null
    setTimeout(function () { old.remove() }, 250)
  }

  function injectStyles() {
    if (document.getElementById('douzcv-install-style')) return
    var style = document.createElement('style')
    style.id = 'douzcv-install-style'
    style.textContent = [
      '.douzcv-install{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483000;',
      'padding:18px;background:#FFFFFF;color:#0B1320;border:1px solid #E3E1DA;border-radius:22px;box-shadow:0 24px 50px -14px rgba(11,19,32,.35);',
      'font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;transform:translateY(130%);opacity:0;visibility:hidden;',
      'transition:transform .35s cubic-bezier(.2,.8,.2,1),opacity .2s,visibility .35s;max-width:440px;margin:0 auto}',
      '.douzcv-install.is-visible{transform:none;opacity:1;visibility:visible}',
      // Dans l'application, la carte se pose au-dessus de la barre d'onglets.
      '@media (max-width:900px){body:has(.mobile-tabbar) .douzcv-install{bottom:calc(84px + env(safe-area-inset-bottom,0px))}}',
      '@media (min-width:901px){.douzcv-install{left:auto;right:24px;bottom:24px;width:400px}}',
      '.douzcv-install-head{display:flex;align-items:center;gap:14px;padding-right:36px}',
      '.douzcv-install img{width:56px;height:56px;border-radius:14px;flex:0 0 56px}',
      '.douzcv-install-title{font-size:18px;font-weight:800;line-height:1.25;margin:0}',
      '.douzcv-install-sub{font-size:14.5px;line-height:1.45;color:#3B4757;margin:4px 0 0}',
      '.douzcv-install-actions{display:flex;gap:10px;margin-top:16px}',
      '.douzcv-install button{font-family:inherit;cursor:pointer}',
      '.douzcv-install-btn{flex:1;min-height:50px;padding:0 18px;border-radius:999px;border:0;background:#FFE14D;color:#0B1320;font-size:16px;font-weight:800}',
      '.douzcv-install-close{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:transparent;color:#0B1320;font-size:24px;line-height:1}',
      '.douzcv-install button:focus-visible{outline:3px solid #0B1320;outline-offset:2px}',
      '@media (prefers-reduced-motion:reduce){.douzcv-install{transition:none}}'
    ].join('')
    document.head.appendChild(style)
  }

  function installed(where) {
    deferredPrompt = null
    if (read('localStorage', DONE_KEY) !== '1') write('localStorage', DONE_KEY, where)
    hide()
    changed()
  }

  function show() {
    var now = state()
    if (now !== 'ready' && now !== 'gesture') return hide()
    if (card || isBusy() || nextAt > Date.now()) return
    injectStyles()
    card = document.createElement('section')
    card.className = 'douzcv-install'
    card.setAttribute('aria-label', 'Installer l’application douzCv')
    card.innerHTML =
      '<div class="douzcv-install-head"><img src="/icons/icon-192.png" alt=""><div>' +
      '<p class="douzcv-install-title">Installez douzCv, c’est gratuit</p>' +
      '<p class="douzcv-install-sub">Vos offres et vos candidatures en un geste, depuis votre ' + (window.innerWidth > 900 ? 'bureau' : 'écran d’accueil') + '.</p></div></div>' +
      '<div class="douzcv-install-actions"><button type="button" class="douzcv-install-btn">Installer l’application</button></div>' +
      '<button type="button" class="douzcv-install-close" aria-label="Plus tard">×</button>'
    card.querySelector('.douzcv-install-close').addEventListener('click', hide)
    var button = card.querySelector('.douzcv-install-btn')
    if (deferredPrompt) button.addEventListener('click', function () { install().then(hide) })
    else {
      card.querySelector('.douzcv-install-sub').textContent = gesture
      button.textContent = 'J’ai compris'
      button.addEventListener('click', hide)
    }
    document.body.appendChild(card)
    requestAnimationFrame(function () { requestAnimationFrame(function () { card && card.classList.add('is-visible') }) })
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault()
    deferredPrompt = event
    // Le navigateur dit qu'elle n'est pas (ou plus) là : installation ratée, ou application supprimée.
    if (read('localStorage', DONE_KEY) === 'ici') write('localStorage', DONE_KEY, '')
    changed()
  })
  window.addEventListener('appinstalled', function () { installed('ici') })
  window.douzcvInstall = { state: state, install: install, gesture: gesture, isIos: isIos, inAccount: function () { installed('1') } }
  if (isStandalone()) installed('ici')
  else if (!document.getElementById('root')) setInterval(show, 4000)
})()
