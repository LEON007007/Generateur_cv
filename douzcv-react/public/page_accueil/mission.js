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
    { title: 'Ton parcours', body: 'Tout part de toi : tes expériences, tes compétences, tes envies. L’IA ne réinvente pas ton parcours, elle t’aide à le dire.', cta: 'Commencer mon profil' },
    { title: '12 modèles', body: 'Choisis une mise en page adaptée à ton secteur et à ton parcours, puis remplis-la à ton rythme.', cta: 'Voir les modèles' },
    { title: 'Adaptée à l’offre', body: 'L’assistant reprend les infos de ton CV et t’aide à formuler une lettre personnelle, prête à être retravaillée.', cta: 'Rédiger une lettre' },
    { title: 'L’objectif', body: 'Un CV lisible par les ATS, une lettre ciblée, un PDF propre : tout pour décrocher la convocation.', cta: 'Créer mon CV' }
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
  };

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
