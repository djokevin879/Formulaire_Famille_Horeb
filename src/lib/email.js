/**
 * @typedef {{ok: boolean, raison?: 'non-configure'|'reseau'|'destinataire'}} ResultatEnvoi
 */

/** @returns {{service: string, modele: string, cle: string}} */
function lireConfig() {
  const env = import.meta.env ?? {}
  return {
    service: env.VITE_EMAILJS_SERVICE_ID ?? '',
    modele: env.VITE_EMAILJS_TEMPLATE_ID ?? '',
    cle: env.VITE_EMAILJS_PUBLIC_KEY ?? '',
  }
}

/** Vrai si les trois identifiants EmailJS sont présents. */
export function emailConfigure() {
  const { service, modele, cle } = lireConfig()
  return Boolean(service && modele && cle)
}

/**
 * Envoie le code de secours par EmailJS.
 * Le destinataire est fixé dans le modèle EmailJS : l'application n'envoie aucune adresse.
 * @param {string} code
 * @param {Date} [date]
 * @returns {Promise<ResultatEnvoi>}
 */
export async function envoyerCodeSecours(code, date = new Date()) {
  return envoyer({ code_secours: code, date_envoi: date.toLocaleString('fr-FR') })
}

/**
 * Rappel du secret administrateur : indice et procédure, jamais le secret.
 * @param {string} indice
 * @param {Date} [date]
 * @returns {Promise<ResultatEnvoi>}
 */
export async function envoyerRappelSecret(indice, date = new Date()) {
  return envoyer({
    code_secours: indice,
    date_envoi: date.toLocaleString('fr-FR'),
    rappel: 'oui',
  })
}

/**
 * Envoie le code de réinitialisation par EmailJS.
 * Le mail contient le code à 6 chiffres ; il n'est jamais affiché à l'écran.
 * @param {string} code
 * @param {Date} [date]
 * @returns {Promise<ResultatEnvoi>}
 */
export async function envoyerCodeReinitialisation(code, date = new Date()) {
  return envoyer({
    code_secours: code,
    date_envoi: date.toLocaleString('fr-FR'),
    reinitialisation: 'oui',
    objet: 'J-Connect — code de réinitialisation',
  })
}

/**
 * @param {Record<string, string>} parametres
 * @returns {Promise<ResultatEnvoi>}
 */
async function envoyer(parametres) {
  const { service, modele, cle } = lireConfig()
  if (!service || !modele || !cle) return { ok: false, raison: 'non-configure' }

  try {
    const { default: emailjs } = await import('@emailjs/browser')
    await emailjs.send(service, modele, parametres, { publicKey: cle })
    return { ok: true }
  } catch (erreur) {
    const detail = /** @type {{status?: number, text?: string}} */ (erreur)
    if (detail?.status === 422 && /recipient/i.test(String(detail?.text ?? ''))) {
      return { ok: false, raison: 'destinataire' }
    }
    return { ok: false, raison: 'reseau' }
  }
}
