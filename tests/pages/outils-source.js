import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Source de la page de connexion, telle qu'elle part au navigateur. */
export function lireSourceAdminLogin() {
  return readFileSync(resolve(process.cwd(), 'src/pages/admin-login.js'), 'utf8')
}
