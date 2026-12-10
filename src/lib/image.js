/** Dimensionne une image sans déformer ni agrandir. */
export function calculerDimensions(largeur, hauteur, maxCote) {
  const large = Number(largeur) || 0
  const haut = Number(hauteur) || 0
  const plusGrand = Math.max(large, haut)
  if (plusGrand <= 0) return { largeur: 0, hauteur: 0 }
  if (plusGrand <= maxCote) return { largeur: Math.round(large), hauteur: Math.round(haut) }
  const ratio = maxCote / plusGrand
  return {
    largeur: Math.max(1, Math.round(large * ratio)),
    hauteur: Math.max(1, Math.round(haut * ratio)),
  }
}

function chargerBitmap(fichier) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(fichier, { imageOrientation: 'from-image' })
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichier)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('IMAGE_ILLISIBLE'))
    }
    image.src = url
  })
}

function versBlob(canvas, qualite) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null)
      return
    }
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', qualite)
  })
}

function dessiner(source, dimensions) {
  const canvas = document.createElement('canvas')
  canvas.width = dimensions.largeur
  canvas.height = dimensions.hauteur
  const contexte = canvas.getContext('2d')
  if (!contexte) throw new Error('IMAGE_ILLISIBLE')
  contexte.fillStyle = '#FFFFFF'
  contexte.fillRect(0, 0, canvas.width, canvas.height)
  contexte.drawImage(source, 0, 0, dimensions.largeur, dimensions.hauteur)
  return canvas
}

/**
 * Vrai si le fichier ressemble à une image affichable par le navigateur.
 * On se fie d'abord au type MIME, puis à l'extension quand il est vide
 * (certains sélecteurs Android ne renseignent pas `type`).
 * @param {File|Blob} fichier
 */
export function estImage(fichier) {
  if (!fichier) return false
  const type = String(fichier.type ?? '').toLowerCase()
  if (type.startsWith('image/')) return true
  const nom = String(/** @type {any} */ (fichier).name ?? '').toLowerCase()
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(nom)
}

/**
 * Redimensionne et compresse une photo en JPEG.
 *
 * Le traitement est IDENTIQUE pour une photo prise avec l'appareil et pour une
 * image choisie dans la galerie : la source est redécodée, redimensionnée puis
 * réencodée en JPEG. On ne transmet donc jamais l'original (HEIC, PNG lourd,
 * photo 12 Mpx…), et la taille obtenue est toujours connue en octets réels.
 *
 * @param {File|Blob} fichier
 * @param {{maxCote?: number, maxOctets?: number}} options
 * @returns {Promise<Blob>}
 */
export async function compresserImage(fichier, { maxCote = 900, maxOctets = 300_000 } = {}) {
  if (!fichier) throw new Error('IMAGE_ILLISIBLE')
  if (!estImage(fichier)) throw new Error('IMAGE_ILLISIBLE')

  let source
  try {
    source = await chargerBitmap(fichier)
  } catch (_) {
    throw new Error('IMAGE_ILLISIBLE')
  }

  try {
    if (!source.width || !source.height) throw new Error('IMAGE_ILLISIBLE')
    const dimensions = calculerDimensions(source.width, source.height, maxCote)
    const canvas = dessiner(source, dimensions)

    let dernier = null
    for (const essai of [
      { cote: maxCote, qualite: 0.82 },
      { cote: maxCote, qualite: 0.72 },
      { cote: maxCote, qualite: 0.62 },
      { cote: 700, qualite: 0.7 },
      { cote: 450, qualite: 0.72 },
      { cote: 450, qualite: 0.6 },
      { cote: 320, qualite: 0.6 },
    ]) {
      const taille = calculerDimensions(source.width, source.height, essai.cote)
      const toile = essai.cote === maxCote ? canvas : dessiner(source, taille)
      const blob = await versBlob(toile, essai.qualite)
      if (!blob) continue
      dernier = blob
      if (blob.size <= maxOctets) return blob
    }
    if (dernier) return dernier
    throw new Error('IMAGE_ILLISIBLE')
  } finally {
    source.close?.()
  }
}

/** Convertit un Blob en data URL lisible par Excel ou JSON. */
export function blobVersDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader()
    lecteur.onload = () => resolve(String(lecteur.result))
    lecteur.onerror = () => reject(lecteur.error ?? new Error('Lecture impossible.'))
    lecteur.readAsDataURL(blob)
  })
}

/** Types d'image acceptés à la restauration (pas de SVG, pas de type arbitraire). */
const TYPES_IMAGE_RESTAURABLES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
/** Plafond d'octets d'une photo restaurée. */
const PHOTO_RESTAURABLE_MAX_OCTETS = 4_000_000

/**
 * Reconstruit un Blob image sûr à partir d'une data URL (import JSON).
 * Renvoie `null` si la data URL est malformée, trop grande, ou d'un type refusé.
 * `atob` ne jette jamais.
 */
export function dataUrlVersBlob(dataUrl) {
  try {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null
    const virgule = dataUrl.indexOf(',')
    if (virgule < 0) return null
    const entete = dataUrl.slice(5, virgule)
    const type = (entete.split(';')[0] || 'image/jpeg').toLowerCase()
    if (!TYPES_IMAGE_RESTAURABLES.has(type)) return null
    const donnees = dataUrl.slice(virgule + 1)
    // `atob` ignore les espaces ; on borne grossièrement la taille d'entrée.
    if (donnees.length > Math.ceil((PHOTO_RESTAURABLE_MAX_OCTETS * 4) / 3) + 8) return null
    const binaire = atob(donnees)
    const octets = new Uint8Array(binaire.length)
    for (let i = 0; i < binaire.length; i += 1) octets[i] = binaire.charCodeAt(i)
    if (octets.length > PHOTO_RESTAURABLE_MAX_OCTETS) return null
    return new Blob([octets], { type })
  } catch (_) {
    return null
  }
}

/** Taille lisible : « 214 Ko », « 1,2 Mo ». */
export function formaterPoids(octets) {
  if (!octets) return '0 Ko'
  if (octets < 1024) return `${octets} o`
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`
  return `${(octets / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`
}

