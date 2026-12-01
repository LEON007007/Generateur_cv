import DOMPurify from 'dompurify'

/**
 * Nettoie le HTML des textes riches du CV (résumé, descriptions) avant affichage.
 * Ce texte vient de l'utilisateur, d'un CV importé ou de l'IA : seules les balises de mise en
 * forme sont gardées ; scripts, gestionnaires d'événements (onerror…), iframes et liens
 * « javascript: » sont retirés.
 */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'span', 'div', 'a', 'h3', 'h4', 'blockquote']
const ALLOWED_ATTR = ['href', 'target', 'rel', 'style', 'class']

export function safeHtml(html) {
  if (!html) return ''
  return DOMPurify.sanitize(String(html), { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false })
}
