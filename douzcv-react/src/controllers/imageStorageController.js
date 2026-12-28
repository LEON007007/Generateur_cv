/**
 * Images (photo de profil, signature) stockées dans Supabase Storage, dans des espaces privés.
 * Chemin : <identifiant Clerk>/<nom>-<horodatage>.<ext>. L'application affiche une URL signée temporaire.
 */

const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 jours
const AVATAR_MAX_SIZE_PX = 800

export const isDataUrl = (value) => typeof value === 'string' && value.startsWith('data:')

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Image illisible.'))
    image.src = src
  })
}

// Redimensionne la photo (800 px max) et la convertit en JPEG : fichier léger et format accepté. source : data URL ou blob URL.
export async function avatarToBlob(source) {
  const image = await loadImage(source)
  const scale = Math.min(1, AVATAR_MAX_SIZE_PX / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Conversion de la photo impossible.'))), 'image/jpeg', 0.85)
  })
}

async function dataUrlToBlob(dataUrl) {
  return (await fetch(dataUrl)).blob()
}

export async function getSignedImageUrl(supabase, bucket, path) {
  if (!path) return ''
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL_SECONDS)
  if (error) throw new Error(`Lecture de l’image : ${error.message}`)
  return data.signedUrl
}

// Image supprimée du Storage (ex. par un autre onglet) : on l'oublie plutôt que de bloquer tout le chargement.
// Seul « introuvable » efface le chemin : une panne réseau ne doit pas faire supprimer une vraie image.
export async function signImageOrForget(supabase, bucket, path) {
  try {
    return { url: await getSignedImageUrl(supabase, bucket, path), path }
  } catch (error) {
    if (/not found/i.test(error.message)) return { url: '', path: '' }
    throw error
  }
}

/**
 * Copie une image du Storage (photo ou signature d'un CV enregistré dans Mes CV).
 * Chemin à plat dans le dossier de l'utilisateur : `${userId}/cv-${cvId}-photo.jpg`.
 * Renvoie le nouveau chemin, ou '' s'il n'y a pas d'image.
 */
export async function copyImage(supabase, bucket, fromPath, toPath) {
  if (!fromPath) return ''
  if (fromPath === toPath) return toPath
  await supabase.storage.from(bucket).remove([toPath])
  const { error } = await supabase.storage.from(bucket).copy(fromPath, toPath)
  if (error) throw new Error(`Copie de l’image : ${error.message}`)
  return toPath
}

export const savedImagePath = (userId, cvId, kind, fromPath = '') => {
  const extension = (fromPath.match(/\.([a-z0-9]+)$/i)?.[1] || (kind === 'photo' ? 'jpg' : 'png')).toLowerCase()
  return `${userId}/cv-${cvId}-${kind}.${extension}`
}

export async function removeImageIfAny(supabase, bucket, path) {
  return removeImage(supabase, bucket, path)
}

async function removeImage(supabase, bucket, path) {
  if (!path) return
  const { error } = await supabase.storage.from(bucket).remove([path])
  if (error) throw new Error(`Suppression de l’image : ${error.message}`)
}

async function uploadImage(supabase, { bucket, userId, name, blob, extension, previousPath }) {
  const path = `${userId}/${name}-${Date.now()}.${extension}`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, upsert: false })
  if (error) throw new Error(`Envoi de l’image : ${error.message}`)
  await removeImage(supabase, bucket, previousPath)
  return { path, url: await getSignedImageUrl(supabase, bucket, path) }
}

/**
 * Envoie dans le Storage les images nouvellement ajoutées (data URL) et supprime celles retirées.
 * Renvoie les champs à mettre à jour dans le store, ou null si rien n'a changé.
 */
export async function syncImages(supabase, state, userId) {
  const patch = {}
  const { personalInfo = {}, coverLetter = {} } = state

  if (isDataUrl(personalInfo.avatar)) {
    const { path, url } = await uploadImage(supabase, {
      bucket: 'avatars', userId, name: 'photo', blob: await avatarToBlob(personalInfo.avatar), extension: 'jpg', previousPath: personalInfo.avatarPath
    })
    patch.personalInfo = { ...personalInfo, avatar: url, avatarPath: path }
  } else if (!personalInfo.avatar && personalInfo.avatarPath) {
    await removeImage(supabase, 'avatars', personalInfo.avatarPath)
    patch.personalInfo = { ...personalInfo, avatarPath: '' }
  }

  if (isDataUrl(coverLetter.signatureImage)) {
    const blob = await dataUrlToBlob(coverLetter.signatureImage)
    const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png'
    const { path, url } = await uploadImage(supabase, {
      bucket: 'signatures', userId, name: 'signature', blob, extension, previousPath: coverLetter.signatureImagePath
    })
    patch.coverLetter = { ...coverLetter, signatureImage: url, signatureImagePath: path }
  } else if (!coverLetter.signatureImage && coverLetter.signatureImagePath) {
    await removeImage(supabase, 'signatures', coverLetter.signatureImagePath)
    patch.coverLetter = { ...coverLetter, signatureImagePath: '' }
  }

  return Object.keys(patch).length ? patch : null
}
