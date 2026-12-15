/**
 * Lance toutes les tâches en parallèle et annonce l'avancement (0 → 1) à chaque tâche terminée.
 * Une tâche en échec compte comme terminée : un fichier manquant ne bloque jamais l'ouverture.
 */
export function preloadAll(tasks, onProgress = () => {}) {
  let done = 0
  return Promise.all(tasks.map((task) => Promise.resolve()
    .then(task)
    .catch(() => {})
    .then(() => { done += 1; onProgress(done / tasks.length) })
  )).then(() => {})
}
