/**
 * Adaptateur Node ↔ Web pour les fonctions Vercel.
 *
 * Vercel appelle un handler `(req, res)` en runtime Node, et `(Request)` en
 * runtime Edge. Ces helpers ramènent les deux formes à une seule interface
 * (Web `Request` / `Response`) utilisée par tous les handlers.
 */

/**
 * Vrai si l'objet ressemble à un `Request` Web.
 * @param {any} x
 */
export const estRequeteWeb = (x) => typeof x?.headers?.get === 'function' && typeof x?.method === 'string'

/** En-têtes Node (`IncomingHttpHeaders`) → `Headers` Web. */
function entetesWeb(entetesNode) {
  const entetes = new Headers()
  for (const [cle, valeur] of Object.entries(entetesNode ?? {})) {
    if (valeur === undefined) continue
    if (Array.isArray(valeur)) for (const v of valeur) entetes.append(cle, v)
    else entetes.set(cle, String(valeur))
  }
  return entetes
}

/**
 * Convertit `(req, res)` Node en `Request` Web.
 * @param {any} req
 * @param {string} [base]
 */
export async function requeteDepuisNode(req, base = 'http://localhost') {
  const url = new URL(req.url ?? '/', base).toString()
  const method = String(req.method ?? 'GET').toUpperCase()
  const entetes = entetesWeb(req.headers)
  let corps
  if (method !== 'GET' && method !== 'HEAD') {
    corps = await new Promise((resolve, reject) => {
      const morceaux = []
      req.on('data', (c) => morceaux.push(Buffer.from(c)))
      req.on('end', () => resolve(Buffer.concat(morceaux)))
      req.on('error', reject)
    })
  }
  return new Request(url, { method, headers: entetes, body: corps?.length ? corps : undefined })
}

/**
 * Applique une `Response` Web à `res` Node.
 * @param {any} res
 * @param {Response} reponse
 */
export async function repondreNode(res, reponse) {
  res.statusCode = reponse.status
  reponse.headers.forEach((valeur, cle) => res.setHeader(cle, valeur))
  const tampon = Buffer.from(await reponse.arrayBuffer())
  res.end(tampon)
}

/**
 * Enveloppe un handler `(Request, contexte) => Response` pour les deux runtimes.
 * @param {(requete: Request, contexte: any) => Promise<Response>} handler
 */
export function bridge(handler) {
  return async (arg1, arg2) => {
    if (estRequeteWeb(arg1)) {
      // Runtime Edge : `(Request, contexte)`.
      return handler(arg1, arg2 ?? { params: {} })
    }
    // Runtime Node : `(req, res)`.
    const req = arg1
    const res = arg2
    const url = new URL(req.url ?? '/', 'http://localhost')
    const params = {}
    const contexte = { params }
    const requete = await requeteDepuisNode(req)
    try {
      const reponse = await handler(requete, contexte)
      await repondreNode(res, reponse)
    } catch (cause) {
      console.error('[api]', cause)
      res.statusCode = 500
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ erreur: 'Erreur interne.' }))
    }
    void url
  }
}

