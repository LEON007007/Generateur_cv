// douzCv installable : enregistre le service worker et, sur mobile, propose d'installer
// l'application sur l'écran d'accueil (carte en haut de l'écran). Chargé par la page
// d'accueil et par l'application React.
(function () {
  if (window.__douzcvPwa) return
  window.__douzcvPwa = true

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {})
    })
  }

  // Clé sans le préfixe « douzcv » : l'application efface au démarrage les anciennes clés douzcv*.
  var DISMISS_KEY = 'pwa-install-dismissed'
  var DISMISS_DAYS = 7
  var ua = navigator.userAgent || ''
  var isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  var isIosSafari = isIos && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua)
  var deferredPrompt = null
  var card = null

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  }
  function isMobile() {
    return window.matchMedia('(max-width: 768px)').matches
  }
  function recentlyDismissed() {
    try {
      var at = Number(localStorage.getItem(DISMISS_KEY) || 0)
      return at && Date.now() - at < DISMISS_DAYS * 86400000
    } catch (e) { return false }
  }
  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch (e) {}
    hide()
  }
  function hide() {
    if (!card) return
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
      '.douzcv-install{position:fixed;left:12px;right:12px;top:calc(10px + env(safe-area-inset-top,0px));z-index:2147483000;',
      'display:flex;align-items:center;gap:12px;padding:14px 12px 14px 14px;background:#fff;color:#0B1320;',
      'border-radius:18px;box-shadow:0 12px 32px rgba(11,19,32,.22),0 0 0 1px rgba(11,19,32,.06);',
      'font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;transform:translateY(-140%);opacity:0;',
      'transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s;max-width:520px;margin:0 auto}',
      '.douzcv-install.is-visible{transform:none;opacity:1}',
      '.douzcv-install img{width:48px;height:48px;border-radius:12px;flex:0 0 48px}',
      '.douzcv-install-text{flex:1;min-width:0;line-height:1.25}',
      '.douzcv-install-title{font-size:16px;font-weight:700;margin:0}',
      '.douzcv-install-sub{font-size:13px;color:#5B6472;margin:2px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.douzcv-install-sub.is-help{white-space:normal}',
      '.douzcv-install-btn{flex:0 0 auto;height:38px;padding:0 16px;border-radius:999px;border:2px solid #0B1320;',
      'background:#FFE14D;color:#0B1320;font:800 14px/1 inherit;font-family:inherit;cursor:pointer}',
      '.douzcv-install-close{flex:0 0 auto;width:30px;height:30px;margin-left:-4px;border:0;border-radius:50%;background:transparent;',
      'color:#5B6472;font-size:20px;line-height:1;cursor:pointer}',
      '@media (prefers-reduced-motion:reduce){.douzcv-install{transition:none}}'
    ].join('')
    document.head.appendChild(style)
  }

  function show() {
    if (card || isStandalone() || !isMobile() || recentlyDismissed()) return
    if (!deferredPrompt && !isIosSafari) return
    injectStyles()
    card = document.createElement('div')
    card.className = 'douzcv-install'
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-label', "Installer l'application douzCv")
    card.innerHTML =
      '<img src="/icons/icon-192.png" alt="">' +
      '<div class="douzcv-install-text"><p class="douzcv-install-title">Installer douzCv</p>' +
      '<p class="douzcv-install-sub"></p></div>' +
      '<button type="button" class="douzcv-install-btn">Installer</button>' +
      '<button type="button" class="douzcv-install-close" aria-label="Fermer">×</button>'
    card.querySelector('.douzcv-install-sub').textContent = location.host || 'douzCv'
    card.querySelector('.douzcv-install-close').addEventListener('click', dismiss)
    var installBtn = card.querySelector('.douzcv-install-btn')
    installBtn.addEventListener('click', function onInstall() {
      if (deferredPrompt) {
        var promptEvent = deferredPrompt
        deferredPrompt = null
        promptEvent.prompt()
        promptEvent.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'dismissed') dismiss()
          else hide()
        }).catch(hide)
        return
      }
      // iPhone / iPad : Safari n'a pas de bouton d'installation, on explique le geste.
      var sub = card.querySelector('.douzcv-install-sub')
      sub.classList.add('is-help')
      sub.textContent = 'Touche le bouton Partager (carré avec une flèche), puis « Sur l’écran d’accueil ».'
      installBtn.textContent = 'OK'
      installBtn.removeEventListener('click', onInstall)
      installBtn.addEventListener('click', dismiss)
    })
    document.body.appendChild(card)
    requestAnimationFrame(function () { requestAnimationFrame(function () { card && card.classList.add('is-visible') }) })
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault()
    deferredPrompt = event
    setTimeout(show, 1500)
  })
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null
    hide()
  })
  if (isIosSafari) {
    window.addEventListener('load', function () { setTimeout(show, 2500) })
  }
})()
