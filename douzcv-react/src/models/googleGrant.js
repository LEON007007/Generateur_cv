/**
 * Garder l'autorisation « envoyer des e-mails » d'une connexion à l'autre.
 * À chaque « Continuer avec Google », Clerk ne demande que l'adresse et le profil : Google lui remet alors un accès neuf,
 * sans l'envoi déjà accordé, et Gmail semble se déconnecter tout seul. `include_granted_scopes` garde ce qui a déjà été accepté,
 * sans rien demander de plus à la personne.
 * https://developers.google.com/identity/protocols/oauth2/web-server#incrementalAuth
 */
export function keepGoogleGrant(to, scope = '') {
  if (!String(to).startsWith('https://accounts.google.com/')) return to
  const url = new URL(to)
  url.searchParams.set('include_granted_scopes', 'true')
  if (scope) {
    const scopes = (url.searchParams.get('scope') || '').split(' ').filter(Boolean)
    url.searchParams.set('scope', [...new Set([...scopes, scope])].join(' '))
    // Sans page d'accord, Google ne donne qu'un accès d'une heure : l'envoi de 7 h échouerait.
    url.searchParams.set('prompt', 'consent')
  }
  return url
}

/** À appeler quand Clerk est prêt : ses boutons Google passent par ici avant de quitter la page. */
export function keepGoogleGrantOnSignIn(clerk) {
  const navigate = clerk?.__internal_windowNavigate
  if (navigate) clerk.__internal_windowNavigate = (to, options) => navigate(keepGoogleGrant(to), options)
}
