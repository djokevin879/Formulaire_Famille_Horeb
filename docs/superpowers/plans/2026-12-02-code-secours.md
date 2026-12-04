# Code de secours — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à un responsable ayant oublié son code d'accès de définir un nouveau code grâce à un code de secours, sans perdre les fiches.

**Architecture:** Un second secret généré à la création du verrou, stocké en PBKDF2 comme le code d'accès, affiché une seule fois et envoyé par EmailJS. Le panneau de confirmation est un composant autonome ; la page de connexion gère un automate `connexion → oubli → nouveau → panneau`.

**Tech Stack:** JavaScript ES modules + JSDoc, Vite, Vitest + jsdom, EmailJS (`@emailjs/browser`, import dynamique), IndexedDB.

**Spec:** `docs/superpowers/specs/2026-12-02-code-secours-design.md`

## Global Constraints

- Node 20+, pas de React, pas de CDN, pas de police tierce.
- Mode atelier : IndexedDB uniquement, aucun serveur applicatif.
- Le code de secours ne doit jamais être stocké en clair ni figurer dans le JSON exporté.
- L'application reste utilisable hors ligne : un échec d'envoi ne bloque jamais la création.
- Après chaque tâche : `npm run typecheck`, `npm run lint`, `npm test` verts.
- Textes d'interface en français, vocabulaire du groupe.

## Review Focus

- Code de secours saisi avec espaces, tirets ou minuscules : doit être accepté.
- EmailJS non configuré ou réseau coupé : le code reste affiché et téléchargeable.
- Ancien code de secours après rotation : doit être refusé.
- JSON de sauvegarde après ajout du code de secours : ne doit contenir ni `recuperation`, ni `verrou`, ni `hash`, ni `sel`.
- Cinq codes de secours erronés : l'écran doit imposer une attente au lieu d'accepter en boucle.

---

### Task 1: Génération et vérification du code de secours

**Files:**
- Modify: `src/lib/verrou.js`
- Test: `tests/lib/verrou.test.js`

**Interfaces:**
- Produces: `genererCodeSecours(): string`, `normaliserCodeSecours(saisie: string): string`, `codeSecoursValide(saisie: string): boolean`, `definirRecuperation(code: string): Promise<{hash: string, sel: string}>`, `verifierRecuperation(code: string, recuperation: {hash?: string, sel?: string}|null): Promise<boolean>`

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest'
import {
  genererCodeSecours,
  normaliserCodeSecours,
  codeSecoursValide,
  definirRecuperation,
  verifierRecuperation,
} from '../../src/lib/verrou.js'

describe('code de secours', () => {
  it('génère 12 symboles non ambigus en trois groupes', () => {
    const code = genererCodeSecours()
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(code).not.toMatch(/[IO01]/)
  })

  it('génère des codes différents', () => {
    const codes = new Set(Array.from({ length: 50 }, () => genererCodeSecours()))
    expect(codes.size).toBe(50)
  })

  it('normalise espaces, tirets et minuscules', () => {
    expect(normaliserCodeSecours(' 7k2m-9qx4 p3td ')).toBe('7K2M9QX4P3TD')
    expect(codeSecoursValide('7k2m 9qx4 p3td')).toBe(true)
    expect(codeSecoursValide('7K2M-9QX4')).toBe(false)
    expect(codeSecoursValide('7K2M-9QX4-P3T1')).toBe(false) // 1 interdit
  })

  it('vérifie un code contre son empreinte', async () => {
    const rec = await definirRecuperation('7K2M-9QX4-P3TD')
    expect(await verifierRecuperation('7k2m 9qx4 p3td', rec)).toBe(true)
    expect(await verifierRecuperation('AAAA-BBBB-CCCC', rec)).toBe(false)
    expect(await verifierRecuperation('7K2M-9QX4-P3TD', null)).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/lib/verrou.test.js`
Expected: FAIL — `genererCodeSecours` is not a function.

- [ ] **Step 3: Implement in `src/lib/verrou.js`**

Ajouter l'alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, la longueur 12, la génération par `crypto.getRandomValues(new Uint8Array(12))` avec `% 32` (256 est multiple de 32, donc pas de biais), la normalisation `toUpperCase().replace(/[\s-]/g, '')`, la validation (longueur 12 + caractères dans l'alphabet), et les deux fonctions asynchrones qui réutilisent `deriver()` sur le code normalisé.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/lib/verrou.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/verrou.js tests/lib/verrou.test.js
git commit -m "feat: génération et vérification du code de secours"
```

---

### Task 2: Activation et suivi de l'envoi

**Files:**
- Create: `src/lib/recuperation.js`
- Test: `tests/lib/recuperation.test.js`

**Interfaces:**
- Consumes: Task 1 (`genererCodeSecours`, `definirRecuperation`, `verifierRecuperation`).
- Produces: `activerRecuperation(store): Promise<{code: string, recuperation: {hash: string, sel: string}}>`, `marquerEnvoi(store, recuperation, date?): Promise<object>`, `verifierSecours(store, saisie): Promise<boolean>`.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest'
import { activerRecuperation, marquerEnvoi, verifierSecours } from '../../src/lib/recuperation.js'

const fauxStore = () => {
  const etat = { reglages: {} }
  return {
    etat,
    async lireReglages() { return etat.reglages },
    async ecrireReglages(patch) { etat.reglages = { ...etat.reglages, ...patch }; return etat.reglages },
  }
}

describe('récupération', () => {
  it('active un code, l’enregistre haché et invalide l’ancien', async () => {
    const store = fauxStore()
    expect(await verifierSecours(store, 'AAAA-BBBB-CCCC')).toBe(false)
    const premier = await activerRecuperation(store)
    expect(store.etat.reglages.recuperation.hash).toBeTruthy()
    expect(store.etat.reglages.recuperation.hash).not.toContain(premier.code.replace(/-/g, ''))
    expect(await verifierSecours(store, premier.code)).toBe(true)

    const second = await activerRecuperation(store)
    expect(await verifierSecours(store, premier.code)).toBe(false)
    expect(await verifierSecours(store, second.code)).toBe(true)
  })

  it('mémorise la date d’envoi sans perdre l’empreinte', async () => {
    const store = fauxStore()
    const { recuperation } = await activerRecuperation(store)
    const date = new Date('2026-12-02T10:00:00Z')
    const maj = await marquerEnvoi(store, recuperation, date)
    expect(maj.hash).toBe(recuperation.hash)
    expect(maj.sel).toBe(recuperation.sel)
    expect(maj.envoye_le).toBe(date.toISOString())
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/lib/recuperation.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implement `src/lib/recuperation.js`**

`activerRecuperation` génère, dérive, écrit `{ recuperation }` via le store, renvoie le code en clair. `marquerEnvoi` écrit `{ ...recuperation, envoye_le }`. `verifierSecours` lit les réglages et délègue à `verifierRecuperation`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/lib/recuperation.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/recuperation.js tests/lib/recuperation.test.js
git commit -m "feat: activation et suivi du code de secours"
```

---

### Task 3: Envoi par EmailJS

**Files:**
- Create: `src/lib/email.js`
- Create: `.env.example`
- Modify: `package.json` (dépendance `@emailjs/browser`)
- Test: `tests/lib/email.test.js`

**Interfaces:**
- Produces: `emailConfigure(): boolean`, `envoyerCodeSecours(code: string, date?: Date): Promise<{ok: true} | {ok: false, raison: 'non-configure'|'reseau'}>`.

- [ ] **Step 1: Install the dependency**

Run: `npm i @emailjs/browser`
Expected: ajout dans `dependencies`.

- [ ] **Step 2: Write the failing test**

```js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const envoyer = vi.fn()
vi.mock('@emailjs/browser', () => ({ default: { send: envoyer } }))

const { emailConfigure, envoyerCodeSecours } = await import('../../src/lib/email.js')

describe('envoi du code de secours', () => {
  beforeEach(() => { envoyer.mockReset() })
  afterEach(() => { vi.unstubAllEnvs() })

  it('signale une configuration absente sans lever d’erreur', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', '')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', '')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', '')
    expect(emailConfigure()).toBe(false)
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD')).toEqual({ ok: false, raison: 'non-configure' })
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('envoie les deux variables attendues et la clé publique', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', 'service_test')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', 'template_test')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', 'cle_test')
    envoyer.mockResolvedValue({ status: 200 })
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD', new Date('2026-12-02T10:00:00Z'))).toEqual({ ok: true })
    const [service, modele, parametres, options] = envoyer.mock.calls[0]
    expect(service).toBe('service_test')
    expect(modele).toBe('template_test')
    expect(parametres.code_secours).toBe('7K2M-9QX4-P3TD')
    expect(parametres.date_envoi).toMatch(/2026/)
    expect(options).toEqual({ publicKey: 'cle_test' })
  })

  it('traduit un échec réseau en raison lisible', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', 'service_test')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', 'template_test')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', 'cle_test')
    envoyer.mockRejectedValue(new Error('offline'))
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD')).toEqual({ ok: false, raison: 'reseau' })
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/lib/email.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 4: Implement `src/lib/email.js`**

Lire `import.meta.env` via une variable locale et une clé entre crochets (pour que `vi.stubEnv` fonctionne). `envoyerCodeSecours` : si config incomplète → `non-configure` ; sinon `const { default: emailjs } = await import('@emailjs/browser')` puis `emailjs.send(service, modele, { code_secours, date_envoi }, { publicKey })` ; erreur → `reseau`. Format de date : `toLocaleString('fr-FR')`.

Créer `.env.example` :

```
VITE_EMAILJS_SERVICE_ID=
VITE_EMAILJS_TEMPLATE_ID=
VITE_EMAILJS_PUBLIC_KEY=
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/lib/email.test.js`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/lib/email.js tests/lib/email.test.js .env.example package.json package-lock.json
git commit -m "feat: envoi du code de secours par EmailJS"
```

---

### Task 4: Panneau d'affichage du code de secours

**Files:**
- Create: `src/ui/code-secours.js`
- Modify: `src/styles.css`
- Test: `tests/ui/code-secours.test.js`

**Interfaces:**
- Consumes: `envoyerCodeSecours` (Task 3), `telecharger`/`copierTexte` (`src/ui/dom.js`).
- Produces: `panneauCodeSecours({ code, dejaEnvoye?, onEnvoye?, onTermine }): HTMLElement`.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { panneauCodeSecours } from '../../src/ui/code-secours.js'
import * as email from '../../src/lib/email.js'

describe('panneau code de secours', () => {
  beforeEach(() => { vi.restoreAllMocks() })

  it('affiche le code, envoie une fois et exige la confirmation', async () => {
    const envoi = vi.spyOn(email, 'envoyerCodeSecours').mockResolvedValue({ ok: true })
    const onTermine = vi.fn()
    const panneau = panneauCodeSecours({ code: '7K2M-9QX4-P3TD', onTermine })
    expect(panneau.textContent).toContain('7K2M-9QX4-P3TD')
    await Promise.resolve()
    expect(envoi).toHaveBeenCalledWith('7K2M-9QX4-P3TD')

    const bouton = panneau.querySelector('button[data-action="terminer"]')
    expect(bouton.disabled).toBe(true)
    panneau.querySelector('input[type="checkbox"]').checked = true
    panneau.querySelector('input[type="checkbox"]').dispatchEvent(new Event('change', { bubbles: true }))
    expect(bouton.disabled).toBe(false)
    bouton.click()
    expect(onTermine).toHaveBeenCalled()
  })

  it('n’envoie pas deux fois quand le panneau est reconstruit', () => {
    const envoi = vi.spyOn(email, 'envoyerCodeSecours').mockResolvedValue({ ok: true })
    panneauCodeSecours({ code: '7K2M-9QX4-P3TD', dejaEnvoye: true, onTermine: () => {} })
    expect(envoi).not.toHaveBeenCalled()
  })

  it('affiche un repli quand l’envoi échoue', async () => {
    vi.spyOn(email, 'envoyerCodeSecours').mockResolvedValue({ ok: false, raison: 'non-configure' })
    const panneau = panneauCodeSecours({ code: '7K2M-9QX4-P3TD', onTermine: () => {} })
    await Promise.resolve()
    expect(panneau.textContent).toMatch(/non configuré/i)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui/code-secours.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implement `src/ui/code-secours.js`**

Construire une `section.carte.code-secours` avec : titre « Ton code de secours », texte « Ce code ne sera plus jamais affiché », code dans `code.code-secours__valeur`, boutons Copier / Télécharger (`J-Connect-code-secours.txt`), paragraphe de statut `aria-live="polite"`, case à cocher et bouton `data-action="terminer"` désactivé tant que la case n'est pas cochée. Lancer `envoyerCodeSecours` au montage sauf si `dejaEnvoye`. Statuts : « Envoi en cours… », « Code envoyé par email. », « Envoi non configuré : note le code ci-dessous. », « Envoi impossible : note le code ci-dessous. ». Ajouter les styles dans `src/styles.css` avec les jetons existants.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ui/code-secours.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui/code-secours.js src/styles.css tests/ui/code-secours.test.js
git commit -m "feat: panneau d'affichage du code de secours"
```

---

### Task 5: Parcours de connexion

**Files:**
- Modify: `src/pages/admin-login.js`
- Test: `tests/pages/admin-login.test.js`

**Interfaces:**
- Consumes: Tasks 1–4 (`activerRecuperation`, `verifierSecours`, `definirCode`, `verifierCode`, `debloquerSession`, `panneauCodeSecours`).
- Produces: rien d'exporté de plus ; `monterAdminLogin({ racine, store, onSucces })` conserve sa signature.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { monterAdminLogin } from '../../src/pages/admin-login.js'

vi.mock('../../src/lib/email.js', () => ({
  emailConfigure: () => false,
  envoyerCodeSecours: async () => ({ ok: false, raison: 'non-configure' }),
}))

const fauxStore = () => {
  const etat = { reglages: {} }
  return {
    etat,
    async lireReglages() { return etat.reglages },
    async ecrireReglages(patch) { etat.reglages = { ...etat.reglages, ...patch }; return etat.reglages },
  }
}

const remplir = (racine, nom, valeur) => {
  const input = racine.querySelector(`[name="${nom}"]`)
  input.value = valeur
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const valider = (racine) => racine.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

describe('connexion responsable', () => {
  beforeEach(() => { sessionStorage.clear() })

  it('crée un code, montre le code de secours, puis ouvre la session', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    const onSucces = vi.fn()
    monterAdminLogin({ racine, store, onSucces })
    await Promise.resolve()
    remplir(racine, 'code', '1234')
    remplir(racine, 'confirmation', '1234')
    valider(racine)
    await new Promise((r) => setTimeout(r, 0))
    expect(store.etat.reglages.recuperation.hash).toBeTruthy()
    expect(racine.textContent).toMatch(/code de secours/i)
    expect(onSucces).not.toHaveBeenCalled()
    racine.querySelector('input[type="checkbox"]').checked = true
    racine.querySelector('input[type="checkbox"]').dispatchEvent(new Event('change', { bubbles: true }))
    racine.querySelector('button[data-action="terminer"]').click()
    expect(onSucces).toHaveBeenCalled()
  })

  it('refuse un code de secours erroné', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    monterAdminLogin({ racine, store, onSucces: vi.fn() })
    await Promise.resolve()
    remplir(racine, 'code', '1234')
    remplir(racine, 'confirmation', '1234')
    valider(racine)
    await new Promise((r) => setTimeout(r, 0))
    // le code en clair n'est pas accessible : on relit l'empreinte pour vérifier le refus
    const avant = store.etat.reglages.recuperation
    sessionStorage.clear()
    const racine2 = document.createElement('div')
    monterAdminLogin({ racine: racine2, store, onSucces: vi.fn() })
    await Promise.resolve()
    racine2.querySelector('a[data-action="oubli"]')?.click()
    remplir(racine2, 'secours', 'AAAA-BBBB-CCCC')
    valider(racine2)
    await new Promise((r) => setTimeout(r, 0))
    expect(racine2.textContent).toMatch(/incorrect/i)
    expect(store.etat.reglages.recuperation).toEqual(avant)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/pages/admin-login.test.js`
Expected: FAIL — le panneau et le lien « oubli » n'existent pas.

- [ ] **Step 3: Implement in `src/pages/admin-login.js`**

Automate `mode` : `creation`, `connexion`, `oubli`, `nouveau`, `panneau`. `demarrer()` lit les réglages, calcule `creation` et `aRecuperation`. `creer()` enregistre le verrou, appelle `activerRecuperation`, passe en `panneau`. `deverrouiller()` inchangé. `oubli` vérifie via `verifierSecours` ; 5 échecs → `attenteJusqua = Date.now() + 30000` et message. `nouveau` enregistre le nouveau verrou puis active une nouvelle récupération et passe en `panneau`. Le panneau appelle `onTermine` → `debloquerSession()` + `onSucces()`. Lien `a[data-action="oubli"]` visible seulement si `aRecuperation`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/pages/admin-login.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/admin-login.js tests/pages/admin-login.test.js
git commit -m "feat: récupération d'accès depuis l'écran de connexion"
```

---

### Task 6: Régénération depuis les réglages

**Files:**
- Modify: `src/pages/admin-reglages.js`
- Test: `tests/pages/admin-reglages.test.js`

**Interfaces:**
- Consumes: Task 2 (`activerRecuperation`, `marquerEnvoi`) et Task 4 (`panneauCodeSecours`).
- Produces: rien d'exporté de plus.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect, vi } from 'vitest'
import { monterAdminReglages } from '../../src/pages/admin-reglages.js'

vi.mock('../../src/lib/email.js', () => ({
  emailConfigure: () => false,
  envoyerCodeSecours: async () => ({ ok: false, raison: 'non-configure' }),
}))

const fauxStore = () => {
  const etat = { reglages: {}, membres: [] }
  return {
    etat,
    async lireReglages() { return etat.reglages },
    async ecrireReglages(patch) { etat.reglages = { ...etat.reglages, ...patch }; return etat.reglages },
    async listerMembres() { return etat.membres },
    async exporterTout() { return { membres: [], reglages: etat.reglages } },
    async importerTout() { return { total: 0, ajoutes: 0, misAJour: 0, conflits: 0 } },
    async effacerTout() { etat.reglages = {}; etat.membres = [] },
  }
}

describe('réglages', () => {
  it('propose de générer un code de secours et l’enregistre', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    monterAdminReglages({ racine, store })
    await new Promise((r) => setTimeout(r, 0))
    const bouton = [...racine.querySelectorAll('button')].find((b) => /code de secours/i.test(b.textContent))
    expect(bouton).toBeTruthy()
    bouton.click()
    await new Promise((r) => setTimeout(r, 0))
    const confirmer = [...document.querySelectorAll('.modale button')].find((b) => /générer/i.test(b.textContent))
    confirmer.click()
    await new Promise((r) => setTimeout(r, 0))
    expect(store.etat.reglages.recuperation.hash).toBeTruthy()
    expect(racine.textContent).toMatch(/code de secours/i)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/pages/admin-reglages.test.js`
Expected: FAIL — bouton absent.

- [ ] **Step 3: Implement in `src/pages/admin-reglages.js`**

Carte « Code de secours » : si `panneau`, afficher `panneauCodeSecours({ code, dejaEnvoye, onEnvoye, onTermine })` ; sinon afficher l'état (défini / absent, date `envoye_le`) et un bouton « Générer un nouveau code de secours » avec modale de confirmation. Le changement de code d'accès existant appelle aussi `activerRecuperation` et affiche le panneau. `onEnvoye` persiste `marquerEnvoi` sans re-rendre la page ; `onTermine` vide `panneau` et affiche un message de succès.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/pages/admin-reglages.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/admin-reglages.js tests/pages/admin-reglages.test.js
git commit -m "feat: régénération du code de secours dans les réglages"
```

---

### Task 7: Retirer l'empreinte de la sauvegarde

**Files:**
- Modify: `src/lib/sauvegarde.js`
- Test: `tests/lib/sauvegarde.test.js`

**Interfaces:**
- Modifie `construirePaquet` : `reglages` ne contient plus `verrou`, `hash`, `sel` ni `recuperation`.

- [ ] **Step 1: Write the failing test**

```js
it('ne laisse jamais fuiter l’empreinte du code de secours', () => {
  const paquet = construirePaquet({
    membres: [],
    reglages: { theme: 'vert', recuperation: { hash: 'h', sel: 's' }, verrou: { hash: 'h', sel: 's' } },
  })
  expect(paquet.reglages).toEqual({ theme: 'vert' })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/lib/sauvegarde.test.js`
Expected: FAIL — `recuperation` est présent.

- [ ] **Step 3: Implement**

Ajouter `recuperation: _recuperation` à la déstructuration de `construirePaquet`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/lib/sauvegarde.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/sauvegarde.js tests/lib/sauvegarde.test.js
git commit -m "fix: exclure le code de secours de la sauvegarde JSON"
```

---

### Task 8: Documentation et vérification finale

**Files:**
- Create: `docs/code-secours.md`
- Modify: `AGENTS.md` (une ligne sur la config EmailJS)

- [ ] **Step 1: Write the procedure**

Documenter en français : créer le compte EmailJS, ajouter le service Gmail, créer le modèle avec `To Email` fixe et les variables `{{code_secours}}` / `{{date_envoi}}`, copier les trois identifiants dans `.env.local`, tester avec « Test it », puis vérifier l'envoi depuis l'app. Ajouter la note de confidentialité (EmailJS voit le code en transit) et le risque résiduel (deux codes perdus = accès perdu).

- [ ] **Step 2: Run the full gate**

Run: `npm run check`
Expected: typecheck, lint, 64+ tests, knip — code 0.

Run: `npm run build`
Expected: `✓ built`.

- [ ] **Step 3: Verify in the browser**

Créer un code d'accès, vérifier le panneau, le téléchargement `.txt`, l'email reçu, la case de confirmation, puis l'oubli avec le code de secours et un nouveau code. Vérifier qu'un export JSON ne contient ni `recuperation` ni `verrou`. Vérifier l'absence d'erreur console.

- [ ] **Step 4: Commit**

```bash
git add docs/code-secours.md AGENTS.md
git commit -m "docs: procédure du code de secours"
```
