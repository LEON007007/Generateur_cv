// Bruitages de la page d'accueil : un son doux à chaque transition, fabriqué par le navigateur (aucun fichier à télécharger).
// Il suit ce que les autres scripts changent dans la page (data-scene, is-visible, is-pinned) et s'accorde à la mélodie d'ouverture (do majeur).
// Il part tout seul, dès que le navigateur l'autorise : souvent au premier appui, où qu'il soit (règle de Chrome et Safari).
// Silence sur le défilement d'images du haut, pendant la vidéo, et si la personne a coupé le son ou réduit les animations.
document.addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('son');
  const hero = document.getElementById('hero-track');
  const main = document.querySelector('main');
  const film = document.getElementById('film-video');
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!button || !hero || !Audio || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const KEY = 'son-accueil'; // lue aussi par intro.js ; sans le préfixe « douzcv », que l'application efface
  const VOLUME = 1.5;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === 'off'; } catch { /* stockage indisponible */ }
  let quiet = true; // le défilement d'images du haut occupe l'écran
  let ready = false; // le navigateur autorise le son
  let context; let out; let hiss; let bus; let start; let scene; let idle;
  let last = 0;

  // ─── Trois briques : une note, un souffle, un choc. `at` : secondes après le début de l'animation ───
  const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const send = (source, end, at, length, volume, attack, pan, panTo) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    end.connect(gain);
    if (context.createStereoPanner) {
      const side = context.createStereoPanner();
      side.pan.setValueAtTime(pan, at);
      side.pan.linearRampToValueAtTime(panTo, at + length);
      gain.connect(side).connect(bus);
    } else gain.connect(bus);
    source.start(at);
    source.stop(at + length + 0.05);
  };
  const note = (at, midi, length, volume, { attack = 0.006, type = 'sine', from = midi, pan = 0 } = {}) => {
    const wave = context.createOscillator();
    wave.type = type;
    wave.frequency.setValueAtTime(hertz(from), start + at);
    wave.frequency.exponentialRampToValueAtTime(hertz(midi), start + at + 0.09);
    send(wave, wave, start + at, length, volume, attack, pan, pan);
  };
  const air = (at, length, from, to, volume, { q = 0.9, pan = 0, panTo = pan } = {}) => {
    const source = context.createBufferSource(); const filter = context.createBiquadFilter();
    source.buffer = hiss; source.loop = true;
    filter.type = 'bandpass'; filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start + at);
    filter.frequency.exponentialRampToValueAtTime(to, start + at + length);
    source.connect(filter);
    send(source, filter, start + at, length, volume, length * 0.45, pan, panTo);
  };
  const knock = (at, volume) => { note(at, 31, 0.18, volume, { from: 52, attack: 0.003 }); air(at, 0.06, 1500, 300, volume * 0.35); };
  const bell = (at, midi, volume, pan) => { note(at, midi, 1.6, volume, { pan }); note(at, midi + 12, 0.7, volume * 0.28, { pan }); note(at, midi + 19, 0.35, volume * 0.12, { pan }); };
  const pop = (at, midi, volume, pan) => { note(at, midi, 0.16, volume, { from: midi - 9, pan }); note(at + 0.05, midi, 0.8, volume * 0.55, { pan }); };

  // ─── Un son par transition, calé sur la durée des animations du CSS ───
  const SOUNDS = {
    passage() { air(0, 0.7, 350, 1500, 0.09, { pan: -0.4, panTo: 0.4 }); note(0.18, 67, 1.6, 0.05, { attack: 0.05 }); note(0.3, 76, 1.8, 0.045, { attack: 0.05 }); },
    retour() { air(0, 0.55, 1300, 320, 0.08, { pan: 0.3, panTo: -0.3 }); },
    // Le fil relie le CV aux offres, puis « Pour toi » se tamponne trois fois.
    offres() {
      air(0.2, 0.95, 500, 3200, 0.07, { pan: -0.6, panTo: 0.5 });
      [79, 84, 88].forEach((midi, i) => { knock(1.17 + i * 0.15, 0.16); bell(1.18 + i * 0.15, midi, 0.07, -0.2 + i * 0.25); });
    },
    // Chaque matin : la nuit et ses étoiles, l'aube et les offres, l'avion, le rapport.
    nuit() {
      air(0, 1.3, 900, 240, 0.06);
      [45, 52, 60].forEach((midi) => note(0, midi, 3.2, 0.055, { attack: 0.5, type: 'triangle' }));
      [88, 91, 96].forEach((midi, i) => bell(0.7 + i * 0.45, midi, 0.028, [-0.6, 0.5, -0.1][i]));
    },
    aube() {
      air(0, 1.3, 250, 2200, 0.08);
      [53, 60, 69, 76].forEach((midi, i) => note(i * 0.12, midi, 2.8, 0.055, { attack: 0.35, type: 'triangle' }));
      [79, 81, 84].forEach((midi, i) => pop(0.45 + i * 0.12, midi, 0.055, 0.2 + i * 0.2));
    },
    envol() {
      note(0.05, 50, 0.5, 0.05, { from: 62 });
      air(0.5, 1.9, 450, 2800, 0.11, { pan: -0.3, panTo: 0.9 });
      [76, 79, 84, 88].forEach((midi, i) => note(0.75 + i * 0.17, midi, 1.1, 0.045, { pan: i * 0.25 }));
    },
    rapport() {
      air(0, 0.55, 300, 1400, 0.1);
      knock(0.55, 0.2);
      [72, 76, 79, 84].forEach((midi, i) => bell(0.62 + i * 0.11, midi, 0.07, -0.3 + i * 0.2));
    },
    // Tableau de mission : le tampon rouge, puis chaque feuille punaisée, une note plus haut.
    tampon() { air(0.6, 0.36, 2400, 500, 0.06); knock(0.97, 0.2); },
    epingle(i) { air(0, 0.32, 700, 1900, 0.08); knock(0.66, 0.24); bell(0.68, [72, 76, 79, 84][i], 0.08, -0.3 + i * 0.2); },
    // Dossier : une feuille glisse sur l'autre, les trois CV s'ouvrent en éventail, la lettre se signe.
    feuille(i) { air(0, 0.45, 1500, 380, 0.11, { pan: 0.3, panTo: -0.1 }); knock(0.36, 0.12); note(0.38, [67, 72, 74, 79][i], 1.3, 0.05); },
    eventail() { [76, 79, 84].forEach((midi, i) => { air(0.08 + i * 0.13, 0.15, 1700 + i * 400, 3000, 0.08, { pan: -0.5 + i * 0.5 }); note(0.12 + i * 0.13, midi, 0.8, 0.045, { pan: -0.5 + i * 0.5 }); }); },
    signature() {
      for (let i = 0; i < 7; i += 1) air(0.5 + i * 0.23, 0.2, 1700 + (i % 2) * 900, 2500 - (i % 2) * 700, 0.05, { q: 2.5, pan: -0.3 + i * 0.1 });
      bell(2.3, 84, 0.05, 0.3);
    },
    // Recrutement : le mur de CV pose sa question, trois CV sortent du lot, la discussion s'ouvre.
    mur() { air(0, 1.1, 300, 1300, 0.09, { pan: -0.7, panTo: 0.7 }); note(0.35, 79, 0.5, 0.05); note(0.56, 84, 1.4, 0.06); },
    trouve() { [84, 88, 91].forEach((midi, i) => pop(0.1 + i * 0.16, midi, 0.07, -0.3 + i * 0.3)); },
    discussion() { air(0, 0.6, 350, 1800, 0.09); pop(0.72, 76, 0.08, -0.25); pop(1.42, 84, 0.08, 0.35); pop(2.12, 79, 0.08, -0.25); },
    touche() { air(0, 0.03, 2700, 2100, 0.07, { q: 2 }); },
    modele(i) { air(0, 0.28, 900, 2300, 0.07); note(0.1, [79, 81, 84, 88][i], 1, 0.05); },
    final() { [48, 55, 64, 72, 76, 79, 84].forEach((midi, i) => note(i * 0.09, midi, 3.2 - i * 0.2, i < 3 ? 0.06 : 0.05, { attack: 0.02, type: i < 3 ? 'triangle' : 'sine', pan: -0.3 + i * 0.1 })); },
    ouvre() { note(0, 79, 0.25, 0.06); note(0.07, 84, 0.6, 0.06); },
    // Bouton touché : le même « tac » que dans l'application (guideSounds.press), sans l'écho de la pièce.
    tac() { note(0, 80, 0.1, 0.165, { from: 86, attack: 0.002 }); air(0, 0.016, 2400, 1800, 0.088); },
  };

  const createSound = () => {
    context = new Audio();
    const rate = context.sampleRate;
    const limiter = context.createDynamicsCompressor(); // deux sons superposés ne saturent jamais
    limiter.threshold.value = -16; limiter.ratio.value = 6; limiter.connect(context.destination);
    out = context.createGain(); out.gain.value = VOLUME; out.connect(limiter);
    hiss = context.createBuffer(1, rate, rate);
    hiss.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    // La pièce : un écho court et doux, tiré au hasard, qui s'éteint en une seconde.
    const room = context.createConvolver(); const wet = context.createGain(); const tail = context.createBuffer(2, rate * 1.2, rate);
    [0, 1].forEach((side) => tail.getChannelData(side).forEach((_, i, data) => { data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.5; }));
    room.buffer = tail; wet.gain.value = 0.35;
    out.connect(room).connect(wet).connect(limiter);
  };

  const play = (name, index = 0, isScene = false) => {
    const asked = performance.now();
    if (!ready || muted || (quiet && name !== 'tac') || (film && !film.paused && !film.muted)) return;
    if (name !== 'touche' && name !== 'tac') {
      if (asked - last < 110) return; // plusieurs cartes d'un coup : un seul son
      last = asked;
    }
    // Rien à jouer pendant 6 s : la carte son se repose (batterie).
    clearTimeout(idle);
    idle = setTimeout(() => context.suspend(), 6000);
    context.resume().then(() => {
      if (performance.now() - asked > 400) return; // trop tard, l'animation est passée
      if (isScene) scene?.gain.setTargetAtTime(0, context.currentTime, 0.15); // la scène d'avant s'efface
      bus = context.createGain(); bus.connect(name === 'tac' ? context.destination : out);
      if (isScene) scene = bus;
      start = context.currentTime + 0.02;
      SOUNDS[name](index);
    }, () => {});
  };

  // ─── Départ automatique, puis au premier appui si le navigateur l'avait bloqué ───
  const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  const wake = async () => {
    if (!context) createSound();
    await context.resume();
    ready = true;
    gestures.forEach((name) => window.removeEventListener(name, unlock));
  };
  function unlock() {
    if (muted || navigator.userActivation?.isActive === false) return; // un défilement au doigt n'autorise pas le son
    wake().catch(() => {});
  }
  gestures.forEach((name) => window.addEventListener(name, unlock, { passive: true }));
  Promise.resolve(window.douzcvIntro?.done).then(() => muted || wake()).catch(() => {});
  // En bas de page : couper le son, ou le remettre.
  const show = () => { button.textContent = muted ? 'Remettre le son' : 'Couper le son'; };
  button.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch { /* stockage indisponible */ }
    if (muted) out?.gain.setTargetAtTime(0, context.currentTime, 0.04);
    else wake().then(() => { out.gain.setTargetAtTime(VOLUME, context.currentTime, 0.01); play('ouvre'); }, () => {});
    show();
  });
  button.hidden = false;
  show();

  // ─── Ce qui déclenche les sons ───
  new IntersectionObserver((entries) => {
    quiet = entries[entries.length - 1].isIntersecting;
  }, { rootMargin: '-69% 0px -30% 0px' }).observe(hero); // une ligne aux deux tiers de l'écran : l'image du haut l'a quittée

  const STAGES = { 'am-stage': ['nuit', 'aube', 'envol', 'rapport'], 'rc-stage': ['mur', 'trouve', 'discussion'] };
  const REVEALS = [['.m-match-grid', 'offres'], ['.m-mission-head', 'tampon'], ['.ds-head, .m-section-head, .faq-head', 'passage'], ['.ds-fan', 'eventail'], ['.ds-letter', 'signature'], ['.m-ev', 'modele'], ['.m-final .reveal', 'final']];
  const rank = (node, selector) => [...main.querySelectorAll(selector)].indexOf(node);
  new MutationObserver((changes) => changes.forEach(({ target, attributeName, oldValue }) => {
    if (attributeName === 'data-scene') {
      const names = STAGES[target.classList[0]];
      const now = target.dataset.scene;
      if (!names || !now || (now === '0' && !oldValue)) return; // première scène : voir plus bas
      play(oldValue && Number(now) < Number(oldValue) ? 'retour' : names[now], 0, true);
      return;
    }
    const added = (name) => target.classList.contains(name) && !oldValue?.split(' ').includes(name);
    if (added('is-pinned')) play('epingle', rank(target, '.m-item'));
    else if (added('is-visible')) {
      const [selector, name] = REVEALS.find(([item]) => target.matches(item)) || [];
      if (name) play(name, rank(target, selector));
    }
  })).observe(main, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'data-scene'] });

  // Ce qui entre dans l'écran par le bas : la nuit, le mur de CV, chaque feuille du dossier. Une fois par visite, à mi-écran.
  const entrances = new Map([[main.querySelector('.am'), ['nuit', 0, true]], [main.querySelector('.rc'), ['mur', 0, true]], ...[...main.querySelectorAll('.ds-sheet')].map((sheet, i) => [sheet, ['feuille', i]])]);
  const watcher = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    watcher.unobserve(target);
    play(...entrances.get(target));
  }), { rootMargin: '0px 0px -50% 0px' });
  entrances.forEach((_, node) => watcher.observe(node));

  // La recherche s'écrit lettre par lettre.
  const typed = main.querySelector('.rc-typed');
  let length = typed?.textContent.length;
  let typedAt = 0;
  if (typed) new MutationObserver(() => {
    const now = performance.now(); const grew = typed.textContent.length > length;
    length = typed.textContent.length;
    if (!grew || now - typedAt < 60) return;
    typedAt = now;
    play('touche');
  }).observe(typed, { childList: true, characterData: true, subtree: true });

  // Chaque bouton touché : questions fréquentes, menu, liens en forme de bouton.
  document.addEventListener('click', ({ target }) => { if (target !== button && target.closest('button, summary, .button, .m-btn, .header-cta, .header-login, .mobile-menu-cta')) play('tac'); });
});
