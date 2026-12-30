// Tableau de mission : le défilement tire le fil et accroche les feuilles ; les étapes sont cliquables.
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
    { title: 'Tu fais ton CV', body: 'Choisis un modèle et remplis les cases. Ou touche le micro et raconte ton parcours : l’IA écrit ton CV.', cta: 'Créer mon CV', href: '/connexion' },
    { title: 'Tu vois tes offres', body: 'douzCv lit plus de 50 sites d’emploi en Afrique et met celles de ton métier en premier.', cta: 'Voir mes offres', href: '/candidatures' },
    { title: 'Tu postules', body: 'Ton CV et ta lettre s’adaptent à l’offre. Tu relis, tu envoies. Ou douzCv postule pour toi chaque jour.', cta: 'Préparer ma candidature', href: '/candidatures' },
    { title: 'Tu passes l’entretien', body: 'Tu sais à qui tu as écrit, et où on t’attend.', cta: 'Créer mon CV', href: '/connexion' }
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
    num.textContent = `ÉTAPE ${index + 1} SUR 4`;
    title.textContent = steps[index].title;
    body.textContent = steps[index].body;
    cta.textContent = `${steps[index].cta} →`;
    cta.href = steps[index].href;
  };

  // Le fil : tracé entre les punaises, quelle que soit la mise en page (tableau libre sur ordinateur, zigzag
  // sur tablette et mobile). Positions calculées sans les animations, pour que le fil ne tremble jamais.
  const svg = board.querySelector('.m-strings');
  const paths = [...svg.querySelectorAll('path')];
  const needle = svg.querySelector('.m-needle');
  let pins = [];
  const layoutStrings = () => {
    const [width, height] = [board.offsetWidth, board.offsetHeight];
    if (!width || !height) return;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    pins = items.map((item) => {
      const card = item.querySelector('[style*="--rot"]');
      const turn = parseFloat(card.style.getPropertyValue('--rot')) * Math.PI / 180;
      const half = card.offsetHeight / 2;
      return {
        x: item.offsetLeft + item.offsetWidth / 2 + Math.sin(turn) * half,
        y: item.offsetTop + half - Math.cos(turn) * half,
        left: item.offsetLeft,
        right: width - item.offsetLeft - item.offsetWidth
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
        const peak = a.right > a.left ? width - Math.max(10, a.right * 0.35) : Math.max(10, a.left * 0.35);
        cx = 2 * peak - (a.x + b.x) / 2;
        cy = (a.y + b.y) / 2;
      }
      path.setAttribute('d', `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
    });
  };

  // Le défilement tire le fil : `drawn` va de 0 à 3, une unité par feuille à rejoindre.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const track = board.parentElement;
  let drawn = 0;
  let frame = 0;
  let reached = -1;
  const wanted = () => {
    if (reduceMotion) return 3;
    const top = board.getBoundingClientRect().top;
    const room = track.offsetHeight - board.offsetHeight;
    // Ordinateur : le tableau reste à l'écran pendant qu'on défile ; un petit arrêt au début et à la fin.
    if (room > 100) return Math.min(3, Math.max(0, ((top - track.getBoundingClientRect().top) / room) * 3.5 - 0.2));
    // Téléphone : le fil suit une ligne située aux deux tiers de l'écran.
    const line = window.innerHeight * 0.66 - top;
    const next = pins.findIndex((pin) => pin.y > line);
    if (next < 0) return 3;
    return next === 0 ? 0 : next - 1 + (line - pins[next - 1].y) / (pins[next].y - pins[next - 1].y);
  };
  const render = () => {
    frame = 0;
    if (!pins.length) return;
    const goal = wanted();
    drawn = reduceMotion || Math.abs(goal - drawn) < 0.002 ? goal : drawn + (goal - drawn) * 0.16;
    paths.forEach((path, i) => { path.style.strokeDashoffset = String(100 - 100 * Math.min(1, Math.max(0, drawn - i))); });
    const current = Math.min(2, Math.floor(drawn));
    const tip = paths[current].getPointAtLength(paths[current].getTotalLength() * (drawn - current));
    needle.setAttribute('transform', `translate(${tip.x.toFixed(1)} ${tip.y.toFixed(1)})`);
    needle.style.opacity = drawn > 0.02 && drawn < 2.98 ? '1' : '0';
    const last = Math.floor(drawn + 0.04);
    if (last !== reached) {
      reached = last;
      items.forEach((item, i) => item.classList.toggle('is-pinned', i <= last));
      if (!manual) show(last);
    }
    if (drawn !== goal) frame = requestAnimationFrame(render);
  };
  const requestRender = () => { if (!frame) frame = requestAnimationFrame(render); };
  const relayout = () => { layoutStrings(); requestRender(); };
  if ('ResizeObserver' in window) { const watcher = new ResizeObserver(relayout); [board, ...items].forEach((node) => watcher.observe(node)); }
  window.addEventListener('resize', relayout, { passive: true });
  window.addEventListener('scroll', requestRender, { passive: true });
  relayout();

  const pick = (index) => { manual = true; show(index); };
  chips.forEach((chip, i) => chip.addEventListener('click', () => pick(i)));
  items.forEach((item, i) => item.addEventListener('click', () => pick(i)));

  // Tout est accroché : le texte des étapes tourne jusqu'au premier clic.
  if (!reduceMotion) {
    window.setInterval(() => {
      if (!manual && !document.hidden && reached === 3) show((active + 1) % steps.length);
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
