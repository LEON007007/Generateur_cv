// « Ton CV se lève avant toi » : le défilement fait avancer l'heure, du milieu de la nuit au rapport du matin.
document.addEventListener('DOMContentLoaded', () => {
  const section = document.getElementById('chaque-matin');
  if (!section) return;
  const stage = section.querySelector('.am-stage');
  const clock = section.querySelector('.am-clock');
  const steps = [...section.querySelectorAll('.am-step')];
  // [avancement, minutes depuis minuit] : 4 h 12, 7 h 00, 8 h 10, 9 h 00.
  const TIMES = [[0.1, 252], [0.3, 420], [0.45, 420], [0.58, 490], [0.72, 490], [0.86, 540]];
  const SCENES = [0.24, 0.5, 0.76];
  // Animations réduites, petit téléphone ou téléphone à l'horizontale : version simple, sans scène.
  // Ordinateur portable 1366 × 768 : il ne reste que 550 à 620 px de haut dans le navigateur.
  const allowed = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 600px), (prefers-reduced-motion: no-preference) and (min-width: 861px) and (min-height: 440px)');

  const minutesAt = (p) => {
    const next = TIMES.findIndex(([at]) => p < at);
    if (next === 0) return TIMES[0][1];
    if (next < 0) return TIMES[TIMES.length - 1][1];
    const [[from, a], [to, b]] = [TIMES[next - 1], TIMES[next]];
    return Math.round(a + (b - a) * (p - from) / (to - from));
  };

  let frame = 0;
  const update = () => {
    frame = 0;
    const box = section.getBoundingClientRect();
    if (!allowed.matches || box.bottom < 0 || box.top > window.innerHeight) return;
    const p = Math.min(1, Math.max(0, -box.top / (box.height - window.innerHeight)));
    const scene = SCENES.filter((limit) => p >= limit).length;
    const minutes = minutesAt(p);
    stage.style.setProperty('--p', p.toFixed(3));
    clock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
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
    if (allowed.matches) { stage.dataset.scene = ''; update(); } else delete stage.dataset.scene;
  };
  allowed.addEventListener('change', setMode);
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request, { passive: true });
  // Au clavier, le bouton de la dernière étape doit être visible quand il est sélectionné.
  section.addEventListener('focusin', () => {
    if (allowed.matches && stage.dataset.scene !== '3') window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().bottom - window.innerHeight - 4 });
  });
  setMode();
});
