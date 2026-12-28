// Le cadre de sélection reste pour le clavier (touche Tab), jamais après un clic (voir theme-mission.css).
// Importé par l'application et par l'Administration : sans lui, chaque clic laisse un cadre noir.
addEventListener('pointerdown', () => { document.documentElement.dataset.pointer = '' }, true)
addEventListener('keydown', (event) => { if (event.key === 'Tab') delete document.documentElement.dataset.pointer }, true)
