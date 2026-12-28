// « Et si on te cherchait ? » : le défilement fait glisser un mur de CV, écrit la recherche, puis ouvre la discussion.
document.addEventListener('DOMContentLoaded', () => {
  const section = document.getElementById('recrutement');
  if (!section) return;
  const stage = section.querySelector('.rc-stage');
  const plane = section.querySelector('.rc-plane');
  const typed = section.querySelector('.rc-typed');
  const steps = [...section.querySelectorAll('.rc-step')];
  // Écrit lettre par lettre : traduit ici, pas par langue.js.
  const say = (text) => (window.langue ? window.langue.t(text) : text);
  const french = typed.textContent;
  let query = say(french);
  // Même règle que « Chaque matin » : sans animation ou sans hauteur, les étapes se lisent l'une sous l'autre.
  const allowed = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 600px), (prefers-reduced-motion: no-preference) and (min-width: 861px) and (min-height: 440px)');
  const FOUND = [20, 27, 30];

  const buildWall = () => {
    if (plane.childElementCount) return;
    for (let i = 0; i < 48; i += 1) {
      const sheet = document.createElement('i');
      const cv = (i * 5 + Math.floor(i / 8) * 2) % 12; // jamais deux fois le même modèle côte à côte
      sheet.style.backgroundPosition = `${(cv % 6) * 20}% ${Math.floor(cv / 6) * 100}%`;
      if (FOUND.includes(i)) sheet.className = 'is-found';
      plane.append(sheet);
    }
  };

  let frame = 0;
  const update = () => {
    frame = 0;
    const box = section.getBoundingClientRect();
    if (!allowed.matches || box.bottom < 0 || box.top > window.innerHeight) return;
    // Commence avant l'arrivée en haut de l'écran : le mur bouge déjà quand il apparaît.
    const p = Math.min(1, Math.max(0, -box.top / (box.height - window.innerHeight)));
    plane.style.transform = `translate(-50%, -50%) rotateX(48deg) rotateZ(-20deg) translate3d(${60 - p * 160}px, ${120 - p * 320}px, 0)`;
    typed.textContent = query.slice(0, Math.round(query.length * Math.min(1, Math.max(0, (p - 0.14) / 0.2)))) || say('Qui cherches-tu ?');
    const scene = [0.36, 0.68].filter((limit) => p >= limit).length;
    if (stage.dataset.scene === String(scene)) return;
    stage.dataset.scene = String(scene);
    steps.forEach((step, i) => {
      step.classList.toggle('is-current', i === scene);
      step.classList.toggle('is-past', i < scene);
    });
  };
  const request = () => { frame ||= requestAnimationFrame(update); };

  const setMode = () => {
    section.classList.toggle('is-live', allowed.matches);
    if (allowed.matches) { buildWall(); stage.dataset.scene = ''; update(); } else { delete stage.dataset.scene; typed.textContent = query; }
  };
  allowed.addEventListener('change', setMode);
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request, { passive: true });
  // Au clavier, les boutons de la dernière étape doivent être visibles quand ils sont sélectionnés.
  section.addEventListener('focusin', () => {
    if (allowed.matches && stage.dataset.scene !== '2') window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().bottom - window.innerHeight - 4 });
  });
  window.addEventListener('langue', () => { query = say(french); setMode(); });
  setMode();
});
