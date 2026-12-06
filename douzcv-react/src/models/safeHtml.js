import DOMPurify from 'dompurify'

/**
 * Nettoie le HTML des textes riches du CV (résumé, descriptions) avant affichage.
 * Ce texte vient de l'utilisateur, d'un CV importé ou de l'IA : seules les balises de mise en
 * forme sont gardées ; scripts, gestionnaires d'événements (onerror…), iframes et liens
 * « javascript: » sont retirés.
 */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'span', 'div', 'a', 'h3', 'h4', 'blockquote']
const ALLOWED_ATTR = ['href', 'target', 'rel', 'style', 'class']

// L'éditeur de texte (Quill 2) enregistre chaque espace comme une espace insécable (&nbsp;) :
// une phrase entière devient alors un seul « mot » qui ne revient jamais à la ligne et sort
// de la feuille du CV. On les remet en espaces normales avant l'affichage.
const NON_BREAKING_SPACES = /&nbsp;|&#160;|&#xa0;| /gi

export function safeHtml(html) {
  if (!html) return ''
  const text = String(html).replace(NON_BREAKING_SPACES, ' ')
  return DOMPurify.sanitize(text, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false })
}
