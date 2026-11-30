/**
 * Nom des documents (CV, lettre) : le nom du compte avec lequel l'utilisateur s'est inscrit
 * (Clerk), à défaut le nom saisi dans le CV. Ex. "CV_Olivier_Atangana".
 */
export function documentName(prefix, { guestUser, personalInfo } = {}) {
  const accountName = guestUser?.name?.trim()
  const cvName = [personalInfo?.firstName, personalInfo?.lastName].filter(Boolean).join(' ').trim()
  const name = (accountName || cvName)
    .normalize('NFC')
    .replace(/[^a-zA-ZÀ-ÿ0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
  return name ? `${prefix}_${name}` : `${prefix}_douzCv`
}
