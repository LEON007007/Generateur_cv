/**
 * Tout ce qui appartient à une personne et s'efface avec ses données. Le compte et le profil restent.
 * Lu par « Effacer toutes mes données » (navigateur) et par l'effacement des comptes inactifs (serveur).
 */
export const USER_BUCKETS = ['avatars', 'signatures', 'auto-cv']

// Colonne `user_id`. Les CV en dernier : ils disent qu'il reste quelque chose à effacer si une étape échoue.
export const USER_TABLES = ['push_subscriptions', 'auto_sends', 'auto_reports', 'auto_settings', 'application_emails', 'applications', 'cover_letters', 'cvs']
