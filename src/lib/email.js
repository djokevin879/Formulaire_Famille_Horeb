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
  const { service, modele, cle } = lireConfig()
  if (!service || !modele || !cle) return { ok: false, raison: 'non-configure' }

  try {
    const { default: emailjs } = await import('@emailjs/browser')
    await emailjs.send(
      service,
      modele,
      { code_secours: code, date_envoi: date.toLocaleString('fr-FR') },
      { publicKey: cle },
    )
    return { ok: true }
  } catch (erreur) {
    const detail = /** @type {{status?: number, text?: string}} */ (erreur)
    if (detail?.status === 422 && /recipient/i.test(String(detail?.text ?? ''))) {
      return { ok: false, raison: 'destinataire' }
    }
    return { ok: false, raison: 'reseau' }
  }
}
