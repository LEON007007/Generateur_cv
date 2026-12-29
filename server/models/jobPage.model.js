/**
 * Lecture protégée des pages des sites d'emploi : une page piégée (énorme, ou avec des milliers de blocs emboîtés)
 * est refusée au lieu de bloquer le serveur. Toute page passe par ici, jamais par cheerio.load directement :
 * les failles connues de cheerio (domutils, css-select) n'ont pas encore de version corrigée compatible.
 */

import * as cheerio from 'cheerio'
import { DomHandler, Parser } from 'htmlparser2'
import { adapter } from 'parse5-htmlparser2-tree-adapter'

// Le triple des plus grandes vraies pages, mesurées sur 39 sites le 29/12/2026 : 1 Mo, 5 000 éléments, 29 niveaux.
const MAX_BYTES = 3_000_000
const MAX_ELEMENTS = 15_000
const MAX_DEPTH = 100

const refuse = (reason) => { throw new Error(`Page refusée : ${reason}`) }

/** Texte d'une réponse, abandonné dès qu'il devient trop gros. */
export async function readPage(response) {
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  for await (const chunk of response.body || []) {
    bytes += chunk.length
    if (bytes > MAX_BYTES) refuse('trop grosse')
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}

/** Comme cheerio.load, avec des limites comptées pendant la lecture : c'est elle qui devient très lente sur une page piégée. */
export function loadPage(text, options) {
  let elements = 0
  let depth = 0
  const count = () => { if (++elements > MAX_ELEMENTS) refuse('trop d’éléments') }
  const enter = () => { if (++depth > MAX_DEPTH) refuse('trop de blocs emboîtés') }
  const leave = () => { depth-- }

  if (options?.xmlMode) {
    const handler = new DomHandler(undefined, options)
    const { onopentag, onclosetag } = handler
    handler.onopentag = (...args) => { count(); enter(); onopentag.apply(handler, args) }
    handler.onclosetag = (...args) => { leave(); onclosetag.apply(handler, args) }
    new Parser(handler, options).end(text)
    return cheerio.load(handler.root, options)
  }
  const $ = cheerio.load(text, {
    treeAdapter: {
      ...adapter,
      createElement: (...args) => { count(); return adapter.createElement(...args) },
      onItemPush: enter,
      onItemPop: leave
    }
  })
  // Cheerio garde ces compteurs pour les petits textes ajoutés ensuite (puces, retours à la ligne) : plus rien à limiter.
  elements = depth = -Infinity
  return $
}
