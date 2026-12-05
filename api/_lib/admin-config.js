/**
 * Configuration administrateur persistée en base (`admin_config`).
 *
 * Une seule ligne (id = 1) porte :
 *   - le mot de passe actif (`mdp_hash`, `mdp_sel`), PBKDF2 ;
 *   - l'éventuel code OTP de réinitialisation (`reset_hash`, `reset_sel`,
 *     `reset_expire_le`, `reset_tentatives`) ;
 *   - des métadonnées utiles (`maj_le`, `mdp_modifie_le`).
 *
 * Sans ligne en base, on retombe sur `ADMIN_HASH` / `ADMIN_SEL` des variables
 * d'environnement, qui deviennent la valeur initiale.
 */

import { definirEmpreinte, deriver, verifierEmpreinte } from './motdepasse.js'

/** Durée de vie d'un code OTP. */
export const OTP_DUREE_MS = 15 * 60 * 1000
/** Nombre d'essais autorisés sur un code OTP. */
export const OTP_MAX_TENTATIVES = 5

/**
 * @typedef {object} AdminConfig
 * @property {string} mdp_hash
 * @property {string} mdp_sel
 * @property {string|null} reset_hash
 * @property {string|null} reset_sel
 * @property {Date|null} reset_expire_le
 * @property {number} reset_tentatives
 */

/** Empreinte de secours lue dans les variables d'environnement. */
export function empreinteEnv() {
  return {
    hash: String(process.env.ADMIN_HASH ?? '').trim(),
    sel: String(process.env.ADMIN_SEL ?? '').trim(),
  }
}

/** Vrai si un mot de passe administrateur est configuré (base ou env). */
export function adminConfigure() {
  const { hash, sel } = empreinteEnv()
  return Boolean(hash && sel)
}

/**
 * Lit la ligne `admin_config`, ou `null`.
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 * @returns {Promise<AdminConfig|null>}
 */
export async function lireConfigAdmin(sql) {
  const lignes = await sql(
    `SELECT mdp_hash, mdp_sel, reset_hash, reset_sel, reset_expire_le, reset_tentatives
       FROM admin_config WHERE id = 1`,
  )
  return lignes[0] ?? null
}

/**
 * Renvoie l'empreinte active : base de données si présente, sinon env.
 * Crée la ligne à partir de l'environnement au premier appel si besoin.
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 * @returns {Promise<{hash: string, sel: string, source: 'base'|'env'}>}
 */
export async function empreinteActive(sql) {
  const config = await lireConfigAdmin(sql)
  if (config?.mdp_hash && config?.mdp_sel) {
    return { hash: config.mdp_hash, sel: config.mdp_sel, source: 'base' }
  }
  const { hash, sel } = empreinteEnv()
  if (!hash || !sel) return { hash: '', sel: '', source: 'env' }

  // Amorçage : la configuration de départ vient de l'environnement.
  await sql(
    `INSERT INTO admin_config (id, mdp_hash, mdp_sel, maj_le, mdp_modifie_le)
     VALUES (1, $1, $2, now(), now())
     ON CONFLICT (id) DO NOTHING`,
    [hash, sel],
  )
  return { hash, sel, source: 'env' }
}

/**
 * Vérifie un mot de passe contre l'empreinte active.
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 * @param {string} motDePasse
 */
export async function verifierMotDePasse(sql, motDePasse) {
  const { hash, sel } = await empreinteActive(sql)
  if (!hash || !sel) return false
  return verifierEmpreinte(motDePasse, hash, sel)
}

/**
 * Enregistre un nouveau mot de passe (et peut lever un verrou OTP).
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 * @param {string} motDePasse
 */
export async function enregistrerMotDePasse(sql, motDePasse) {
  const { hash, sel } = await definirEmpreinte(motDePasse)
  await sql(
    `INSERT INTO admin_config (id, mdp_hash, mdp_sel, reset_hash, reset_sel, reset_expire_le, reset_tentatives, maj_le, mdp_modifie_le)
     VALUES (1, $1, $2, NULL, NULL, NULL, 0, now(), now())
     ON CONFLICT (id) DO UPDATE
       SET mdp_hash = EXCLUDED.mdp_hash,
           mdp_sel = EXCLUDED.mdp_sel,
           reset_hash = NULL,
           reset_sel = NULL,
           reset_expire_le = NULL,
           reset_tentatives = 0,
           maj_le = now(),
           mdp_modifie_le = now()`,
    [hash, sel],
  )
  return { hash, sel }
}

/**
 * Crée un code OTP de 6 chiffres et stocke son empreinte.
 * Le code en clair n'est renvoyé qu'à l'appelant, pour un envoi par email.
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 * @param {Date} [maintenant]
 * @returns {Promise<{code: string, expireLe: Date}>}
 */
export async function creerCodeOtp(sql, maintenant = new Date()) {
  const octets = crypto.getRandomValues(new Uint32Array(1))
  const code = String(100000 + (octets[0] % 900000))
  const sel = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
  const hash = await deriver(code, sel)
  const expireLe = new Date(maintenant.getTime() + OTP_DUREE_MS)

  await sql(
    `INSERT INTO admin_config (id, mdp_hash, mdp_sel, reset_hash, reset_sel, reset_expire_le, reset_tentatives, maj_le, mdp_modifie_le)
     VALUES (1, '', '', $1, $2, $3, 0, now(), now())
     ON CONFLICT (id) DO UPDATE
       SET reset_hash = EXCLUDED.reset_hash,
           reset_sel = EXCLUDED.reset_sel,
           reset_expire_le = EXCLUDED.reset_expire_le,
           reset_tentatives = 0,
           maj_le = now()`,
    [hash, sel, expireLe.toISOString()],
  )
  return { code, expireLe }
}

/**
 * Vérifie un code OTP et applique la limite de tentatives.
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 * @param {string} code
 * @param {Date} [maintenant]
 * @returns {Promise<'ok'|'absent'|'expire'|'trop'|'invalide'>}
 */
export async function verifierCodeOtp(sql, code, maintenant = new Date()) {
  const config = await lireConfigAdmin(sql)
  if (!config?.reset_hash || !config?.reset_sel) return 'absent'
  if (Number(config.reset_tentatives ?? 0) >= OTP_MAX_TENTATIVES) return 'trop'
  const expire = config.reset_expire_le ? new Date(config.reset_expire_le) : null
  if (!expire || expire.getTime() <= maintenant.getTime()) return 'expire'

  const brut = String(code ?? '').replace(/\D/g, '')
  const ok = await verifierEmpreinte(brut, config.reset_hash, config.reset_sel)
  if (!ok) {
    await sql('UPDATE admin_config SET reset_tentatives = reset_tentatives + 1 WHERE id = 1')
    return 'invalide'
  }
  return 'ok'
}

/**
 * Invalide le code OTP (usage unique).
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 */
export async function invaliderOtp(sql) {
  await sql(
    `UPDATE admin_config
        SET reset_hash = NULL, reset_sel = NULL, reset_expire_le = NULL,
            reset_tentatives = 0, maj_le = now()
      WHERE id = 1`,
  )
}

/**
 * Indique si un code OTP est actif (pour l'interface).
 * @param {(texte: string, parametres?: any[]) => Promise<any[]>} sql
 */
export async function otpActif(sql) {
  const config = await lireConfigAdmin(sql)
  if (!config?.reset_hash) return false
  const expire = config.reset_expire_le ? new Date(config.reset_expire_le) : null
  return Boolean(expire && expire.getTime() > Date.now())
}
