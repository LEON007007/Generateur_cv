// Français ou anglais, pour l'accueil et l'application. Les textes restent écrits en français dans le code :
// en anglais, ce fichier les remplace à l'écran grâce à /langue/en.json (« français » : « anglais », {} = partie variable).
// Un nouveau texte s'ajoute dans en.json ; s'il manque, il reste simplement en français.
// Jamais traduit : ce que la personne écrit ou lit (CV, lettre, annonce, discussion), marqué translate="no".
(function () {
  var KEY = 'langue' // sans le préfixe « douzcv » : l'application efface les anciennes clés douzcv*
  var TABLE_KEY = 'langue-en'
  var SKIP = '[translate="no"], [contenteditable="true"], script, style, textarea, code'
  var ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt']
  var MONTHS = { janvier: 'January', février: 'February', mars: 'March', avril: 'April', mai: 'May', juin: 'June', juillet: 'July', août: 'August', septembre: 'September', octobre: 'October', novembre: 'November', décembre: 'December', 'janv.': 'Jan', 'févr.': 'Feb', 'avr.': 'Apr', 'juil.': 'Jul', 'sept.': 'Sep', 'oct.': 'Oct', 'nov.': 'Nov', 'déc.': 'Dec' }
  var DAYS = { lundi: 'Monday', mardi: 'Tuesday', mercredi: 'Wednesday', jeudi: 'Thursday', vendredi: 'Friday', samedi: 'Saturday', dimanche: 'Sunday' }
  var DATE = /^(?:(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) )?(\d{1,2}|1er) ([a-zûé]+\.?)(?: (\d{4}))?(?:(?:,| à)? (\d{1,2})(?: ?h ?|:)(\d{2})?)?$/i

  var root = document.documentElement
  var exact = null // Map : texte français → anglais
  var patterns = []
  var known = new Map() // résultats déjà calculés
  var changed = new WeakMap() // texte ou élément → ce qu'il disait en français
  var observer = null

  function read(key) { try { return localStorage.getItem(key) } catch (e) { return null } }
  function write(key, value) { try { localStorage.setItem(key, value) } catch (e) { /* mémoire pleine ou refusée : la langue ne dure que cette page */ } }
  function clean(text) { return text.replace(/[\s\u00a0\u202f]+/g, ' ').replace(/['’]/g, '’').trim() }
  var current = read(KEY) === 'en' ? 'en' : 'fr'

  function learn(table) {
    exact = new Map()
    patterns = []
    known = new Map()
    Object.keys(table).forEach(function (french) {
      var key = clean(french)
      if (key.indexOf('{}') < 0) return exact.set(key, table[french])
      patterns.push({ test: new RegExp('^' + key.split('{}').map(function (part) { return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }).join('(.*?)') + '$'), english: table[french], size: key.length })
    })
    // Le modèle le plus précis d'abord.
    patterns.sort(function (a, b) { return b.size - a.size })
  }

  function date(key) {
    var found = DATE.exec(key)
    var month = found && MONTHS[found[3].toLowerCase()]
    if (!month) return null
    return (found[1] ? DAYS[found[1].toLowerCase()] + ' ' : '') + parseInt(found[2], 10) + ' ' + month + (found[4] ? ' ' + found[4] : '') +
      (found[5] ? ', ' + found[5].padStart(2, '0') + ':' + (found[6] || '00') : '')
  }

  // Traduction d'une phrase sans ses espaces de bord, ou null si elle n'est pas connue.
  function find(key) {
    if (exact.has(key)) return exact.get(key)
    if (known.has(key)) return known.get(key)
    var result = date(key)
    for (var i = 0; result === null && i < patterns.length; i++) {
      var found = patterns[i].test.exec(key)
      if (!found) continue
      var next = 1
      result = patterns[i].english.replace(/\{(\d?)\}/g, function (all, place) {
        var part = found[place || next++]
        return find(clean(part)) || part
      })
    }
    if (known.size > 4000) known.clear()
    known.set(key, result)
    return result
  }

  function translate(text) {
    if (current !== 'en' || !exact || !text) return text
    var key = clean(text)
    if (!/[A-Za-zÀ-ÿ]/.test(key)) return text
    var english = find(key)
    // Un rapport tient sur plusieurs lignes : chacune se traduit seule.
    if (english === null) return /\S\n\s*\S/.test(text) ? text.split('\n').map(translate).join('\n') : text
    // Les guillemets anglais collent au mot ; les autres espaces de bord sont gardés.
    return (/^[”,.]/.test(english) ? '' : /^[\s\u00a0\u202f]*/.exec(text)[0]) + english + (/“$/.test(english) ? '' : /[\s\u00a0\u202f]*$/.exec(text)[0])
  }

  function swap(owner, name, get, set) {
    var memory = changed.get(owner) || {}
    var value = get()
    if (memory[name] && memory[name].english === value) {
      if (current === 'en') return
      set(memory[name].french)
      delete memory[name]
      return
    }
    var english = translate(value)
    if (english === value) return
    memory[name] = { french: value, english: english }
    changed.set(owner, memory)
    set(english)
  }

  function text(node) {
    var parent = node.parentElement
    if (!parent || parent.closest(SKIP)) return
    // Une <option> sans valeur vaut son texte : la valeur reste en français.
    if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.value)
    swap(node, 'text', function () { return node.nodeValue }, function (value) { node.nodeValue = value })
  }

  function attribute(element, name) {
    if (!element.hasAttribute(name) || element.closest('[translate="no"]')) return
    swap(element, name, function () { return element.getAttribute(name) }, function (value) { element.setAttribute(name, value) })
  }

  function walk(node) {
    if (node.nodeType === 3) return text(node)
    if (node.nodeType !== 1 || node.closest('[translate="no"]')) return
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) text(walker.currentNode)
    ATTRIBUTES.forEach(function (name) {
      attribute(node, name)
      node.querySelectorAll('[' + name + ']').forEach(function (element) { attribute(element, name) })
    })
  }

  function apply() {
    root.lang = current
    if (current === 'en' && !observer) {
      // Avant chaque affichage : le français n'a pas le temps d'apparaître.
      observer = new MutationObserver(function (changes) {
        changes.forEach(function (change) {
          if (change.type === 'childList') change.addedNodes.forEach(walk)
          else if (change.type === 'characterData') text(change.target)
          else attribute(change.target, change.attributeName)
        })
      })
      observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES })
    } else if (current === 'fr' && observer) {
      observer.disconnect()
      observer = null
    }
    walk(root)
    window.dispatchEvent(new Event('langue'))
  }

  function load() {
    return fetch('/langue/en.json').then(function (response) {
      if (!response.ok) throw new Error('Traduction introuvable')
      return response.json()
    }).then(function (table) {
      learn(table)
      write(TABLE_KEY, JSON.stringify(table))
    })
  }

  window.langue = {
    get: function () { return current },
    t: translate,
    // Promesse : refusée si la traduction n'a pas pu être chargée (la page reste alors en français).
    set: function (next) {
      return (next === 'en' && !exact ? load() : Promise.resolve()).then(function () {
        current = next
        write(KEY, next)
        apply()
      })
    }
  }

  // Bouton FR | EN : <div data-langue><button value="fr">…</button><button value="en">…</button></div>
  function paintButtons() {
    document.querySelectorAll('[data-langue] button').forEach(function (button) { button.setAttribute('aria-pressed', String(button.value === current)) })
  }
  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-langue] button')
    if (!button || button.value === current) return
    var group = button.closest('[data-langue]')
    group.setAttribute('aria-busy', 'true')
    group.removeAttribute('data-echec')
    window.langue.set(button.value).catch(function () { group.setAttribute('data-echec', 'Connexion trop faible. Réessayez.') })
      .then(function () { group.removeAttribute('aria-busy') })
  })
  window.addEventListener('langue', paintButtons)
  document.addEventListener('DOMContentLoaded', paintButtons)

  if (current === 'en') {
    // Déjà choisi : la traduction gardée sur l'appareil sert tout de suite, la dernière version arrive derrière.
    try { learn(JSON.parse(read(TABLE_KEY))) } catch (e) { exact = null }
    if (exact) apply()
    load().then(apply, function () { if (!exact) { current = 'fr'; root.lang = 'fr' } })
  }
})()
