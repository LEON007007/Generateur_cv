import { normalizeText } from './jobMatchController.js'

/**
 * Petits boulots : maison, garde, restauration, conduite, vente, chantier. Reconnus au titre de l'annonce, sans les accents.
 * Utilisé par la page des offres, par l'affiche de l'administration et par le serveur (sites de jobSourcesPetits.model.js).
 */
const SMALL = new RegExp(String.raw`\b(?:${[
  'nounous?', 'baby.?sitt\\w+', 'gardes? d.?enfants?', 'nann(?:y|ies)', 'aux? pair',
  'menageres?', '(?:femmes?|dames?|hommes?|employee?s?|agents?|aides?|valets?) de menage', 'aides? menageres?', 'aides? a domicile', 'personnel de maison', 'gouvernantes?', 'house.?(?:keeper|maid|help)s?', 'cleaners?',
  'agents? d.?entretien', 'technicien(?:ne)?s? de surface', 'agents? de (?:nettoyage|proprete)', 'nettoyeu(?:rs?|ses?)', 'laveu(?:rs?|ses?)', 'repasseu(?:rs?|ses?)', 'lessiveu(?:rs?|ses?)', 'blanchisseu(?:rs?|ses?)', 'jardiniers?',
  'gardiens?', 'gardiennage', 'vigiles?', 'agents? de (?:securite|surveillance)(?! (?:des? system|informat|aliment|sanit|au travail|social))', 'security guards?', 'watchm[ae]n',
  'serveu(?:rs?|ses?)', 'barm(?:a[ni]d?|en)s?', 'waiters?', 'waitress(?:es)?', 'commis de (?:salle|cuisine|bar)', '(?:aides?.)?cuisini(?:ers?|eres?)', 'aides? (?:en |de )?cuisine', 'plongeu(?:rs?|ses?)', 'cooks?', 'boulang(?:ers?|eres?)', 'patissi(?:ers?|eres?)', 'employee?s? (?:de |dans la )(?:restaura\\w+|cafeteria)',
  'chauffeurs?', 'livreu(?:rs?|ses?)', 'coursi(?:ers?|eres?)', 'taxi', 'moto.?taxi', 'drivers?', 'convoyeurs?',
  'caissi(?:ers?|eres?)', 'vendeu(?:rs?|ses?)', 'cashiers?', 'hotesses?', 'pompistes?', 'coiffeu(?:rs?|ses?)', 'estheticiennes?', 'prothesistes? ongulaires?', 'manucures?', 'coutur(?:iers?|ieres?)', 'tailleurs?',
  'manutention\\w*', 'man(?:oe|e)?uvres?', 'dockers?', 'macons?', 'carreleurs?', 'peintres?', 'ferrailleurs?', 'ouvri(?:ers?|eres?)', 'journaliers?', 'porteurs?', 'agents? d.?elevage', 'porchers?'
].join('|')})\b`)

// Le mot y est, mais le poste demande un diplôme ou de l'encadrement, ou l'annonce vient d'une agence qui se vante.
const NOT_SMALL = /\b(?:responsables?|direct(?:eur|rice)s?|superviseu\w+|supervisors?|managers?|ingenieu\w+|coordin\w+|formateurs?|administrat\w+|commercial\w*|consultant\w*|analystes?|developpeu\w+|stag(?:e|es|iaires?)|placement|formations?|demandes? d.?emploi)\b/

export function isSmallJob(title = '') {
  const text = normalizeText(String(title).replace(/œ/g, 'oe').replace(/['’]/g, ' '))
  return SMALL.test(text) && !NOT_SMALL.test(text)
}

/** Offres dont le poste, l'entreprise ou la ville contient tous ces mots, au singulier comme au pluriel : « serveur » trouve « serveuses ». */
export function findOffers(offers, query) {
  const stem = (word) => word.replace(/[sx]$/, '').slice(0, 6)
  const words = normalizeText(query).split(' ').filter((word) => word.length > 1).map(stem)
  if (!words.length) return []
  return offers.filter((offer) => {
    const text = normalizeText(`${offer.title} ${offer.company} ${offer.city}`).split(/[\s/.,()-]+/)
    return words.every((word) => text.some((part) => part.startsWith(word)))
  })
}
