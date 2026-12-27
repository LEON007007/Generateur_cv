/**
 * Texte d'un rapport (écrit par server/models/matin.model.js) → éléments à dessiner :
 * les offres sont déjà des données, on ne garde du texte que les informations, sans liste ni adresse web.
 */
export function readReport({ body = '' }) {
  const parts = body.split('\n\n').map((part) => part.split('\n').filter((line) => !/^Régler ou arrêter/.test(line)).join('\n').trim())
    .filter((part) => part && !/^\d+\. |^Postuler avec douzCv/.test(part))
  const down = parts.find((part) => part.startsWith('Sites qui n'))
  const failed = down ? down.replace(/^[^:]*:\s*/, '').replace(/\.$/, '').split(', ') : []
  const notes = parts.filter((part) => part !== down)
  const read = Number(notes.join(' ').match(/(\d+) sites?\b/)?.[1] ?? 0)
  return { read, sites: read + failed.length, failed, notes }
}
