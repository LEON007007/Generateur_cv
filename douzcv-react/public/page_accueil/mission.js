// Tableau de mission : étapes cliquables, défilement automatique jusqu'au premier clic.
document.addEventListener('DOMContentLoaded', () => {
  const board = document.getElementById('mission-board');
  const chips = [...document.querySelectorAll('.m-chip')];
  const items = board ? [...board.querySelectorAll('.m-item')] : [];
  const num = document.getElementById('step-num');
  const title = document.getElementById('step-title');
  const body = document.getElementById('step-body');
  const cta = document.getElementById('step-cta');
  if (!chips.length || !items.length) return;

  const steps = [
    { title: 'Ton CV', body: 'Choisis un modèle et raconte ton parcours. L’IA t’aide à bien le dire, sans rien inventer.', cta: 'Créer mon CV', href: '/connexion' },
    { title: 'Les offres', body: 'douzCv lit 14 sites d’emploi et met en premier les offres qui vont avec ton CV.', cta: 'Voir les offres pour moi', href: '/candidatures' },
    { title: 'Ta candidature', body: 'Ton CV et ta lettre s’adaptent à l’offre choisie. Tu relis, tu corriges, tu envoies.', cta: 'Préparer ma candidature', href: '/candidatures' },
    { title: 'L’entretien', body: 'Chaque candidature reste dans ton suivi, de l’envoi jusqu’à l’entretien.', cta: 'Créer mon CV', href: '/connexion' }
  ];

  let active = 0;
  let manual = false;

  const show = (index) => {
    active = index;
    chips.forEach((chip, i) => {
      chip.classList.toggle('is-active', i === index);
      chip.setAttribute('aria-pressed', String(i === index));
    });
    items.forEach((item, i) => item.classList.toggle('is-active', i === index));
    num.textContent = `PIÈCE 0${index + 1} / 04`;
    title.textContent = steps[index].title;
    body.textContent = steps[index].body;
    cta.textContent = `${steps[index].cta} →`;
    cta.href = steps[index].href;
  };

  // Fils rouges : tracés entre les punaises réelles, quelle que soit la mise en page
  // (tableau libre sur ordinateur, zigzag sur tablette et mobile).
  const svg = board.querySelector('.m-strings');
  const paths = svg ? [...svg.querySelectorAll('path')] : [];
  const layoutStrings = () => {
    if (!svg || !paths.length) return;
    const box = board.getBoundingClientRect();
    if (!box.width || !box.height) return;
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const pins = items.map((item) => {
      const pin = item.querySelector('.m-pin')?.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      return {
        x: (pin ? pin.left + pin.width / 2 : rect.left + rect.width / 2) - box.left,
        y: (pin ? pin.top + pin.height / 2 : rect.top) - box.top,
        left: rect.left - box.left,
        right: box.right - rect.right
      };
    });
    paths.forEach((path, i) => {
      const a = pins[i];
      const b = pins[i + 1];
      if (!a || !b) return;
      const stacked = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
      let cx = (a.x + b.x) / 2;
      let cy = (a.y + b.y) / 2 + 90;
      if (stacked) {
        // Pièces empilées : le fil passe par le côté libre de la pièce du haut.
        // Le sommet d'une courbe quadratique est à mi-chemin du point de contrôle,
        // d'où ce calcul pour que le fil atteigne bien la marge visible.
        const peak = a.right > a.left ? box.width - Math.max(10, a.right * 0.35) : Math.max(10, a.left * 0.35);
        cx = 2 * peak - (a.x + b.x) / 2;
        cy = (a.y + b.y) / 2;
      }
      path.setAttribute('d', `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
    });
  };
  let stringFrame = 0;
  const requestStrings = () => {
    cancelAnimationFrame(stringFrame);
    stringFrame = requestAnimationFrame(layoutStrings);
  };
  if ('ResizeObserver' in window) new ResizeObserver(requestStrings).observe(board);
  window.addEventListener('resize', requestStrings, { passive: true });
  window.addEventListener('load', requestStrings);
  board.querySelectorAll('img').forEach((img) => img.addEventListener('load', requestStrings));
  items.forEach((item) => item.addEventListener('transitionend', requestStrings));
  document.fonts?.ready.then(requestStrings);
  requestStrings();

  const pick = (index) => { manual = true; show(index); };
  chips.forEach((chip, i) => chip.addEventListener('click', () => pick(i)));
  items.forEach((item, i) => item.addEventListener('click', () => pick(i)));

  show(0);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    window.setInterval(() => {
      if (!manual && !document.hidden) show((active + 1) % steps.length);
    }, 3200);
  }
});

// Film de présentation : un extrait muet tourne en boucle dès que la vidéo approche de l'écran ;
// le bouton lance la vidéo complète avec le son ; à la fin, l'extrait et le bouton reviennent.
document.addEventListener('DOMContentLoaded', () => {
  const video = document.getElementById('film-video');
  const play = document.getElementById('film-play');
  if (!video || !play) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  let full = false;
  const showTeaser = () => {
    if (calm || full) return;
    if (!video.src) video.src = video.dataset.teaser;
    video.play().catch(() => {});
  };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (full) return;
        if (entry.isIntersecting) showTeaser();
        else if (video.src) video.pause();
      });
    }, { rootMargin: '300px 0px' }).observe(video);
  }
  play.addEventListener('click', () => {
    full = true;
    play.hidden = true;
    video.src = video.dataset.full;
    video.loop = false;
    video.muted = false;
    video.controls = true;
    video.play().catch(() => {});
  });
  video.addEventListener('ended', () => {
    if (!full) return;
    full = false;
    video.controls = false;
    video.muted = true;
    video.loop = true;
    video.src = video.dataset.teaser;
    play.hidden = false;
    showTeaser();
  });
});
