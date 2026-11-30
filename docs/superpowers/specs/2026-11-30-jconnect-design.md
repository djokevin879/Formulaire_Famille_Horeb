# J-Connect — Document de conception

**Date :** 30 novembre 2026
**Statut :** proposé, en attente de validation
**Porteur :** Jeunesse — Famille Horeb, JADCI Béthel (Bouaké)

---

## 1. Intention et pourquoi

La Famille Horeb (groupe de jeunesse des Assemblées de Dieu, Bouaké Béthel) tient son annuaire sur fiches papier et dans des fils WhatsApp dispersés. Résultat : doublons, fiches perdues, impossible de sortir une liste propre avec photos.

**J-Connect** remplace cela par une page unique : un lien envoyé sur WhatsApp, un recensement complet rempli depuis son propre téléphone, un numéro de membre attribué automatiquement (`JADCI-001`, `JADCI-002`…), et côté responsable une liste consultable, filtrable, modifiable et exportable en Excel avec les photos intégrées.

Le formulaire n'est pas un simple annuaire : il sert à **mieux organiser les activités spirituelles, sociales et professionnelles** de la jeunesse. C'est pourquoi il collecte aussi la présence à Bouaké, le parcours spirituel, les compétences et les attentes.

**Ce que ça implique :** le site sera public (Vercel ou équivalent) et chacun remplira via le lien. Une collecte à distance suppose une base accessible à tous — Supabase. Le mode 100 % local sert d'atelier pour régler le formulaire, l'export et les parcours avant d'ouvrir le lien ; il ne remplace pas le site public.

---

## 2. Objectifs, non-objectifs, anti-objectifs

### Objectifs
1. **Lien public** : n'importe quel jeune ouvre le lien WhatsApp et remplit sa fiche depuis son téléphone, sans compte, sans installation.
2. **Recensement complet** : les 22 questions des 4 sections, photo comprise, sans que le formulaire devienne une corvée.
3. **Numérotation fiable** : identifiant séquentiel sans trou ni doublon (`JADCI-001`), attribué par la base, pas par l'interface ni le navigateur.
4. **Espace responsable** : liste, recherche instantanée, filtres, tri par numéro ou alphabétique, création / modification / suppression.
5. **Export Excel** : un `.xlsx` à deux onglets (« Par numéro », « Alphabétique »), toutes les réponses, photos dans les cellules, en-tête à l'effigie du groupe.
6. **Sauvegarde / restauration** : export et import d'un fichier `.json` complet (données + photos).
7. **Réversibilité technique** : toute la persistance passe par une interface `Store` unique, avec deux implémentations — IndexedDB (atelier) et Supabase (production).

### Non-objectifs
- Pas de compte membre, pas de modification de fiche par le membre après envoi (il passe par un responsable).
- Pas de multi-responsables, ni rôles, ni journal d'audit.
- Pas d'application native, pas de notifications, pas d'e-mail/SMS.
- Pas de serveur applicatif à maintenir : tout est statique + Supabase.
- Pas de mode kiosque : chaque fiche se remplit sur le téléphone de la personne concernée.

### Anti-objectifs (échec même si l'app « marche »)
- Une photo non compressée, ou une identité exposée publiquement.
- Un `.xlsx` qui s'ouvre corrompu, ou dont les colonnes sont illisibles.
- Une perte de données silencieuse sans avertissement ni sauvegarde.
- Un mot de passe « admin » décoratif qui laisse croire à une sécurité réelle.
- Un formulaire de 22 questions qui décourage et fait abandonner en route sans possibilité de reprendre.

---

## 3. Contraintes

- **Mise en ligne = Supabase.** Le porteur fournit le projet (URL + clé `anon`) ; le script SQL et l'adaptateur sont livrés avec l'application. Aucune clé `service_role` côté client.
- **Hébergement statique** : Vercel ou Netlify, build sans serveur, SSL gratuit.
- **Volume attendu** : 50 à 200 fiches. Photo obligatoire : 100 × 300 Ko ≈ 30 Mo. Côté atelier, `localStorage` (5 Mo) est exclu, on utilise IndexedDB ; côté production, bucket Storage privé.
- **Réseau** : chargement initial < 2 s en 3G/4G. ExcelJS (~250 Ko gzip) ne doit jamais être chargé pour un jeune qui remplit sa fiche → import dynamique à l'export.
- **Identité visuelle** : logo rond Famille Horeb, fourni et recadré (`public/logo.png`, 224 px, transparent hors du cercle), affiché en en-tête du site et de l'export ; mention « JADCI Béthel ».
- **Langue** : français, vocabulaire du groupe.
- **Cible** : Chrome/Android 9+, Safari/iOS 15+, écrans de 360 px de large minimum.

---

## 4. Approches considérées

### 4.1 Persistance
| Option | Verdict |
|---|---|
| `localStorage` | **Rejeté** : plafond ~5 Mo, inutilisable avec des photos, pas de Blob. |
| Fichier JSON sur disque | Rejeté : impose un petit serveur local, ne s'ouvre pas sur téléphone. |
| **Interface `Store` + deux adaptateurs (IndexedDB / Supabase)** | **Retenu** : atelier hors ligne immédiat, production réelle le jour de l'ouverture, même code d'interface. |
| Supabase seul, sans atelier | Rejeté : impossible de régler un formulaire de 22 questions sans dépendre du réseau dès la première minute. |

### 4.2 Socle front
| Option | Verdict |
|---|---|
| React / Next.js | Rejeté : poids et outillage inutiles pour 6 écrans, et Next.js suppose un serveur ou un export statique fragile. |
| HTML + JS inline monofichier | Rejeté : illisible à maintenir, pas de tests unitaires possibles. |
| **Vanilla JS (modules ES) + Vite + Tailwind compilé** | **Retenu** : charge utile minimale, `import()` dynamique pour ExcelJS, build statique, tests Vitest sur la logique pure. |

### 4.3 Photos dans Excel
| Option | Verdict |
|---|---|
| Générer le `.xlsx` à la main (OOXML + ZIP) | Rejeté : réimplémenter Excel, risque de fichier corrompu. |
| **ExcelJS en import dynamique + `addImage`/`addImageToCell`** | **Retenu** : bibliothèque éprouvée, images ancrées à la cellule (`editAs: 'oneCell'`), enrichissement de l'en-tête. |

### 4.4 Protection de l'espace responsable
| Option | Verdict |
|---|---|
| Mot de passe comparé en clair dans un fichier JS | Rejeté : c'est un rideau, pas une serrure. |
| Code d'accès local (PBKDF2 + WebCrypto) | **Retenu pour l'atelier uniquement** : simple verrou d'écran, les données ne sont pas chiffrées. |
| **Supabase Auth + RLS** | **Retenu pour la production** : seule protection réelle. |

---

## 5. Architecture

```
index.html                     ← coquille unique, montage du routeur
src/
  main.js                      ← démarrage, routeur, choix d'adaptateur
  config.js                    ← marque, listes de référence, clés Supabase
  styles.css                   ← Tailwind + variables de couleur issues du logo
  pages/
    inscription.js             ← parcours en 4 étapes
    confirmation.js            ← écran « numéro attribué »
    admin-login.js             ← accès responsable
    admin-liste.js             ← tableau de bord (recherche, filtres, tri)
    admin-fiche.js             ← fiche détaillée / modification
    admin-reglages.js          ← listes de référence, accès, sauvegarde
  components/
    etape.js                   ← coquille d'étape + barre de progression
    champ.js                   ← champ étiqueté + erreur + aide
    choix.js                   ← radios, cases, « Autre » avec précision
    photo.js                   ← prise de vue / import + aperçu compressé
    carte-membre.js            ← fiche en mode mobile
    modale.js, toast.js, etat-vide.js, squelette.js
  data/
    store.js                   ← interface documentée + sélection d'adaptateur
    adapters/indexeddb.js      ← atelier
    adapters/supabase.js       ← production
    modele.js                  ← normalisation, validation, formatage, libellés
    referentiels.js            ← toutes les listes du formulaire (source unique)
  lib/
    image.js                   ← redimensionnement, compression, vignettes
    excel.js                   ← export .xlsx (import dynamique d'ExcelJS)
    sauvegarde.js              ← export/import JSON
    recherche.js               ← normalisation accents + filtrage + tri
    brouillon.js               ← sauvegarde locale du formulaire en cours
    format.js                  ← dates, téléphone, numéro
supabase/
  schema.sql                   ← tables, séquence, RPC, RLS, bucket, policies
public/
  logo.png                     ← logo recadré, 224 px, transparent hors du cercle
  favicon.png                  ← 64 px
  icons/icon-192.png, icon-512.jpg
  logo-excel.png               ← 128 px, fond blanc, pour le classeur
  manifest.webmanifest
tests/                         ← Vitest (logique pure)
docs/superpowers/specs/        ← ce document
```

### 5.1 Interface `Store` (le point de bascule)
```js
// data/store.js — contrat unique, deux implémentations
{
  init(),
  listerMembres(),                    // -> Membre[] (tout, filtré en mémoire)
  obtenirMembre(id),
  creerMembre(brouillon),             // -> Membre (numero attribué par la source)
  modifierMembre(id, champs),
  supprimerMembre(id),
  compterMembres(),
  lireReglages(), ecrireReglages(patch),
  exporterTout(),                     // -> { version, exporte_le, membres[], reglages }
  importerTout(paquet, { mode })      // 'remplacer' | 'fusionner'
}
```
Règles :
- L'UI ne connaît **que** cette interface. Aucun `indexedDB` ou `supabase` importé dans une page.
- `creerMembre` est le **seul** endroit qui attribue un `numero` : en atelier, compteur lu et incrémenté dans la même transaction IndexedDB que l'insertion ; en production, fonction Postgres `SECURITY DEFINER` appelée en RPC, atomique côté base.
- Toutes les dates sont stockées en ISO 8601.
- Recherche et tri côté client (volumes faibles, réactivité immédiate), liste chargée une fois par session et rafraîchie après chaque écriture.

### 5.2 Formulaire de référence (spécification du porteur)

Ordre, libellés et options tels que fournis. Les mentions entre parenthèses précisent le comportement attendu.

**En-tête — identifiant et photo**
- `numero` — généré, affiché en lecture seule après validation (`JADCI-001`).
- `photo` — **obligatoire**, couleur, récente, compression automatique < 300 Ko.

**Section 1 — Informations personnelles et présence à Bouaké**

| # | Champ | Type | Obligatoire | Options |
|---|---|---|---|---|
| 1 | Nom et Prénoms | court | oui | — |
| 2 | Sexe | choix unique | oui | Masculin, Féminin |
| 3 | Tranche d'âge | choix unique | oui | Moins de 15 ans · 15–18 · 19–25 · 26–30 · 31–35 · Plus de 35 |
| 4 | Anniversaire (jour et mois) | jour + mois | oui | ex. 14 Mars, 05 Novembre — **l'année n'est pas demandée** |
| 5 | Numéro WhatsApp | court | oui | format `+225 07 XX XX XX XX` |
| 6 | Deuxième numéro (appel) | court | non | — |
| 7 | Quartier d'habitation à Bouaké | court + suggestions | oui | Air France, Dar-es-Salam, Belleville, Zone, Koko, Nimbo, Kennedy, Ahougnansou… |
| 8 | Présence à Bouaké | choix unique | oui | Réside à Bouaké · Absent(e) temporairement · Déménagé définitivement (+ ville/situation) |
| 9 | Raison principale de présence | choix unique | oui | Natif/grandi à Bouaké · Études ou formation · Travail/affectation/entrepreneuriat · Regroupement familial/mariage · Autre (préciser) |
| 10 | Situation matrimoniale | choix unique | oui | Célibataire, Fiancé(e), Marié(e) |

**Section 2 — Vie chrétienne et engagement**

| # | Champ | Type | Obligatoire | Options |
|---|---|---|---|---|
| 11 | Ancienneté à l'église | choix unique | oui | Moins de 6 mois · 6 mois à 2 ans · Plus de 2 ans |
| 12 | Statut spirituel | cases (multi) | oui, au moins une | Nouveau converti/sympathisant · Baptisé(e) d'eau · Baptisé(e) du Saint-Esprit |
| 13 | Département(s) d'église | cases (multi) | oui | Aucun · Chorale/Louange · Accueil et Protocole · Évangélisation et Suivi · Intercession · Média, Communication et Sonorisation · École du Dimanche (EDIM) · Entretien et Logistique |
| 14 | Poste au bureau de la Famille Horeb | oui/non + précision | oui | Non, simple membre · Oui (préciser le poste) |

**Section 3 — Études, emploi et compétences**

| # | Champ | Type | Obligatoire | Options |
|---|---|---|---|---|
| 15 | Situation socio-professionnelle | choix unique | oui | Élève · Étudiant(e) · Apprenti(e)/formation pro · Salarié(e) · Entrepreneur/indépendant/commerçant · En recherche d'emploi ou de stage |
| 16 | Niveau d'études atteint | choix unique | oui | Primaire/sans niveau · Collège · Lycée (Bac) · Bac+1/Bac+2 · Licence/Bac+3 · Master/Ingénieur/Doctorat · CAP/BT/Certificat pro |
| 17 | Filière ou spécialité | court | non | ex. Droit, Biologie, Génie civil, Coiffure… |
| 18 | Établissement / entreprise | court | non | ex. UAO Bouaké, Lycée Moderne… |
| 19 | Compétences utiles à la jeunesse | cases (multi) | non | Communication/animation · Arts et musique · Informatique et réseaux sociaux · Gestion et administration · Métiers manuels et artisanat · Sport et encadrement · Autre (préciser) |

**Section 4 — Participation et attentes**

| # | Champ | Type | Obligatoire | Options |
|---|---|---|---|---|
| 20 | Fréquence de participation | choix unique | oui | Régulièrement · De temps en temps · Rarement · Souhaite commencer |
| 21 | Activités prioritaires souhaitées | cases (multi) | non | Veillées et retraites · Études bibliques thématiques · Formations pro et entrepreneuriat · Sorties, sport et jeux · Actions sociales et entraide · Autre (préciser) |
| 22 | Suggestion ou sujet de prière | paragraphe | non | max 1 000 caractères |

**Accord de confidentialité** — case obligatoire, texte du porteur, horodaté et versionné.

### 5.3 Décisions de modélisation sur ce formulaire

Les points du formulaire qui demandaient un arbitrage, et la décision retenue.

1. **Anniversaire sans l'année.** On ne demande que le jour et le mois : c'est ce qui sert au groupe (souhaits, calendrier), et l'année de naissance n'apporte rien tout en étant la donnée la plus sensible. L'âge est approximé par la tranche déclarée (question 3), qui reste obligatoire. Le formulaire ne pose donc qu'une seule question « date » au lieu de deux.
2. **Photo obligatoire** : c'est la règle du porteur, on l'applique. Conséquence assumée : le « moins d'1 min 30 » du PRD initial n'est plus tenable — le formulaire vise **moins de 3 minutes**, comme annoncé dans son propre en-tête. Une photo refusée n'empêche pas de continuer à remplir, elle bloque seulement l'envoi final, avec un message qui explique comment reprendre.
3. **« Nom et Prénoms » en deux champs** — Nom, Prénoms — sous une seule étiquette. Le tri alphabétique se fait sur le nom de famille sans deviner l'ordre des mots, et l'affichage reste « Prénoms Nom ». Validé par le porteur.

Deux arbitrages complémentaires : les cases du statut spirituel ne s'excluent pas (un converti récent peut être baptisé d'eau et du Saint-Esprit) ; « Aucun département » est exclusif des autres choix, et les deux listes à « Autre » ouvrent un champ de précision.

### 5.4 Modèle de données

| Champ | Type | Règle |
|---|---|---|
| `id` | uuid | généré par la source |
| `numero` | entier | séquentiel, unique, jamais réutilisé |
| `code` | texte | `JADCI-` + numéro sur 3 chiffres minimum (`JADCI-007`, `JADCI-1042`) |
| `photo` | Blob / URL Storage | JPEG ≤ 300 Ko, 900 px max ; obligatoire à la validation |
| `nom`, `prenoms` | texte | requis, 2–60 caractères |
| `sexe` | `M` \| `F` | requis |
| `tranche_age` | énum | requis |
| `anniversaire_jour`, `anniversaire_mois` | 1–31, 1–12 | requis ; **aucune année stockée** |
| `whatsapp` | texte | requis, normalisé `+225XXXXXXXXXX` |
| `telephone_secondaire` | texte | facultatif |
| `quartier` | texte | requis |
| `presence_bouake` | énum | `resident` \| `absent_temporaire` \| `demenage` |
| `presence_precision` | texte | requis si `demenage` |
| `raison_presence` | énum | `natif` \| `etudes` \| `travail` \| `famille` \| `autre` |
| `raison_precision` | texte | requis si `autre` |
| `situation_matrimoniale` | énum | `celibataire` \| `fiance` \| `marie` |
| `anciennete_eglise` | énum | `<6mois` \| `6mois-2ans` \| `>2ans` |
| `statut_spirituel` | tableau d'énum | au moins un : `converti`, `baptise_eau`, `baptise_esprit` |
| `departements` | tableau d'énum | `aucun` exclusif ; au moins un |
| `poste_bureau` | booléen | — |
| `poste_bureau_precision` | texte | requis si `poste_bureau` |
| `situation_pro` | énum | 6 valeurs |
| `niveau_etudes` | énum | 7 valeurs |
| `filiere` | texte | facultatif |
| `etablissement` | texte | facultatif |
| `competences` | tableau d'énum | facultatif, `autre` + précision |
| `competence_autre` | texte | si `autre` |
| `frequence_participation` | énum | 4 valeurs |
| `activites_souhaitees` | tableau d'énum | facultatif, `autre` + précision |
| `activite_autre` | texte | si `autre` |
| `suggestion` | texte | facultatif, ≤ 1 000 caractères |
| `consentement` | booléen | obligatoire |
| `consentement_le` | datetime ISO | automatique |
| `consentement_version` | texte | version du texte accepté |
| `cree_le`, `maj_le` | datetime ISO | automatiques |

Toutes les listes d'options vivent dans `data/referentiels.js` et sont reprises à l'identique par le SQL (contraintes `CHECK` / `text[]`). Une seule source de vérité pour les libellés.

### 5.5 Numérotation
- Atelier : compteur persistant `prochain_numero` dans le store `meta` d'IndexedDB, insertion et incrément dans **une seule transaction**.
- Production : séquence Postgres + RPC `creer_membre`, la base tranche. Deux inscriptions simultanées obtiennent deux numéros distincts.
- Un numéro n'est jamais réattribué après suppression.
- Affichage : `JADCI-` + zéro-padding à 3, extensible au-delà de 999.

### 5.6 Photo
1. `<input type="file" accept="image/*" capture="user">`.
2. Décodage avec `createImageBitmap(file, { imageOrientation: 'from-image' })` pour respecter l'EXIF.
3. Redimensionnement à 900 px max, fond blanc, JPEG qualité dégressive (0,82 → 0,6) jusqu'à ≤ 300 Ko ; repli 450 px si nécessaire.
4. Aperçu immédiat + poids affiché (« 214 Ko — optimisé »), bouton « Reprendre la photo ».
5. Photo illisible → message clair, la saisie est conservée, l'envoi reste bloqué tant qu'aucune photo valide n'est fournie.
6. Production : bucket privé `photos`, chemin `membres/<id>.jpg`, jamais d'URL publique — seulement des URLs signées de courte durée.

### 5.7 Recherche, filtres et tri
- Normalisation : minuscules, accents supprimés, espaces et ponctuations du téléphone retirés.
- Recherche sur nom, prénoms, code, quartier, WhatsApp, second numéro, département, filière, établissement.
- Tri : `numero` croissant (défaut) ou `nom` puis `prenoms` (`Intl.Collator('fr', { sensitivity: 'base' })`).
- Filtres à un tap : département, présence à Bouaké, sexe, situation socio-professionnelle. Compteur de résultats, remise à zéro visible.
- Debounce 120 ms, filtrage en mémoire, aucune requête par frappe.

### 5.8 Tableau de bord responsable
- Bandeau de chiffres : total inscrits, présents à Bouaké, absents, déménagés, répartition par sexe.
- Liste : tableau sur desktop (≥ 900 px), cartes sur mobile. Photo, code, nom, quartier, département(s), présence, WhatsApp (masqué).
- Actions : voir/modifier, supprimer (confirmation nommée), « + Nouvelle fiche » (saisie papier), export Excel, sauvegarde/restauration.

### 5.9 Export Excel
- Import dynamique d'ExcelJS au clic ; photos récupérées depuis IndexedDB (atelier) ou URLs signées (production).
- Deux onglets obligatoires : **« Par numéro »** et **« Alphabétique »**, ordre du PRD respecté.
- Colonnes (25) : N°, Photo, Nom, Prénoms, Sexe, Anniversaire (JJ/MM), Tranche d'âge, WhatsApp, Tél. 2, Quartier, Présence, Raison, Situation matrimoniale, Ancienneté, Statut spirituel, Département(s), Poste bureau, Situation pro, Niveau d'études, Filière, Établissement, Compétences, Fréquence, Activités souhaitées, Suggestion. Les précisions d'« Autre » et la ville d'un déménagement sont **fusionnées dans leur cellule** (« Déménagé — Abidjan ») plutôt que d'ajouter cinq colonnes.
- Bandeau d'en-tête fusionné : logo, « JADCI Béthel — Famille Horeb », « Annuaire J-Connect », date d'export, nombre de membres.
- Photo : colonne de 110 px, ligne de 95 pt, ancrage `editAs: 'oneCell'`, ratio conservé, **vignette ré-encodée à 300 px** (une colonne de 110 px n'a pas besoin de 900 px ; le classeur reste partageable sur WhatsApp).
- Mise en forme : en-têtes vert profond, lignes alternées crème, bordures fines, `autoFilter`, ligne figée, `showGridLines = false`, orientation paysage, ligne d'en-tête répétée à l'impression.
- Progression affichée (« 34/100 photos »), bouton désactivé pendant le travail, photo illisible → on continue sans elle et on le signale.
- Nom de fichier : `Annuaire-JADCI-Bethel-2026-11-30.xlsx`.
- Troisième onglet **« Annuaire imprimable »** (retenu) : photo, nom, quartier, département, WhatsApp, calibré A4 portrait pour affichage au mur. S'ajoute aux deux onglets obligatoires, ne les remplace pas.

### 5.10 Sauvegarde / restauration
- Export `.json` : `{ version: 1, exporte_le, reglages, membres: [{ ...texte, photo: "data:image/jpeg;base64,…" }] }`. Le code d'accès et son sel n'y figurent **jamais**.
- Import : validation du schéma, aperçu (X fiches, Y photos, date), **Remplacer** ou **Fusionner**.
- Fusion par `code` : numéros existants conservés, nouveaux à la suite du compteur. Conflit arbitré par `maj_le`, nombre de conflits annoncé avant validation.
- Fichier invalide → refus net, aucune écriture partielle.

### 5.11 Accès responsable
- **Production** : Supabase Auth, compte unique créé à la main dans le tableau de bord (e-mail + mot de passe), inscription publique désactivée. RLS : `anon` peut seulement insérer, le reste est réservé au rôle authentifié. Bucket privé.
- **Atelier** : code local PBKDF2-SHA256 (150 000 itérations, sel aléatoire), session `sessionStorage` expirant après 15 min. Verrou **cosmétique**, écrit noir sur blanc : les données locales ne sont pas chiffrées.
- « Réinitialiser le verrou » en atelier **efface toutes les données** : on ne reprend pas la main en conservant les fiches.

### 5.12 Brouillon et reprise
- Le formulaire en cours est enregistré localement à chaque changement de champ (IndexedDB, clé par appareil), photo comprise.
- À la réouverture du lien, proposition « Reprendre ma saisie » ou « Recommencer ».
- Le brouillon est effacé après envoi réussi et proposé à la suppression après 30 jours.
- `beforeunload` : avertissement si le formulaire est entamé et non envoyé.

---

## 6. Parcours

**Jeune (site public — le cas normal)**
1. Lien WhatsApp → en-tête logo Horeb, texte d'introduction du porteur, bouton « Commencer ».
2. Quatre étapes, une par section, avec barre de progression (« Étape 2 sur 4 ») et enregistrement automatique. La photo ouvre la première étape.
3. « Valider mon inscription » → contrôle, envoi, écran de confirmation avec le code `JADCI-0XX` en grand et bouton « Copier mon numéro ». Retour arrière impossible sur une fiche envoyée.
4. `#/admin` est le seul autre point d'entrée, lien discret en pied de page.

**Responsable**
1. Pied de page → « Espace responsable » → connexion.
2. Tableau de bord : chiffres, recherche, filtres, tri, « + Nouvelle fiche ».
3. Fiche détaillée éditable, groupée par section, suppression avec confirmation nommée.
4. Export Excel / sauvegarde `.json` / restauration.

**Atelier** : les deux parcours tournent en local, sans réseau, pour régler le formulaire, les filtres et l'export avant d'ouvrir le lien.

**Erreurs et cas limites** : champ obligatoire manquant (erreur sous le champ, focus automatique), photo manquante à la validation (message + retour à l'étape photo), anniversaire incomplet (jour ou mois manquant), doublon probable (même WhatsApp → avertissement non bloquant), coupure réseau à l'envoi (« Réessayer », saisie conservée, pas de double envoi), stockage plein, fichier de restauration invalide, export interrompu.

---

## 7. Identité visuelle

Palette dérivée du logo (montagne, ciel couchant, rivière) :

| Rôle | Valeur |
|---|---|
| Encre (texte) | `#1C1A17` |
| Vert profond (actions, en-têtes) | `#1F5A3D` |
| Vert clair (accents, chips) | `#DCEBDF` |
| Bleu rivière (liens, focus) | `#1D7FA8` |
| Orange couchant (alertes douces, accents) | `#E8892B` |
| Crème (fond) | `#FBF7EF` |
| Blanc (surfaces) | `#FFFFFF` |

Typographie : une famille système lisible (`Inter` si disponible, sinon `system-ui`), titres 600, corps 400, échelle mobile 16/18/24/32. Cibles tactiles ≥ 44 px. Contrastes AA minimum. Aucune information portée par la couleur seule.

**Placement du logo** (fichier fourni, recadré, fond transparent) :

| Emplacement | Taille |
|---|---|
| Écran d'accueil, centré au-dessus du titre | 112 px |
| Barre du haut (étapes du formulaire, espace responsable) | 32 px, à côté du nom du groupe |
| Écran de confirmation, au-dessus du numéro attribué | 72 px |
| Pied de page | 32 px, atténué |
| Bandeau d'en-tête Excel | 128 px (`logo-excel.png`, fond blanc) |
| Favicon et icône d'écran d'accueil | 64 / 192 / 512 px |

Le logo est le seul visuel lourd de la page (≈ 83 Ko) : il est servi avec un cache long, en `width`/`height` explicites pour éviter tout décalage de mise en page. Si le poids devient gênant en 3G, une version 160 px prend sa place sans toucher au code.

---

## 8. Sécurité et confidentialité

- Consentement explicite obligatoire, texte du porteur, horodaté et versionné. Une phrase est ajoutée : « Pour les mineurs, l'autorisation d'un parent ou tuteur est requise. »
- Aucun analytics, aucun CDN tiers, polices auto-hébergées si ajoutées.
- WhatsApp et second numéro masqués dans la liste, en clair dans la fiche et l'export.
- Suppression = effacement réel de l'enregistrement et du fichier photo.
- Anti-abus sur un lien public : champ piège invisible, limites de longueur, un envoi toutes les 20 s par appareil, suppression réservée au responsable. Captcha ajouté seulement si du bruit apparaît.
- Supabase : `anon` limité à `INSERT` avec `WITH CHECK` sur les champs autorisés ; `SELECT`/`UPDATE`/`DELETE` réservés au rôle authentifié ; bucket privé ; aucune clé `service_role` dans le client.

---

## 9. Plan de vérification et KPI

| KPI | Cible | Vérification |
|---|---|---|
| Chargement de la page en 3G | < 2 s | Lighthouse mobile, throttling 3G ; JS initial < 150 Ko gzip ; ExcelJS hors du chemin critique |
| Remplissage complet | < 3 min | Test chronométré sur Android réel, 22 questions + photo |
| Taux d'abandon | à mesurer | Compteur local anonyme d'étapes franchies, affiché au responsable (aucune donnée envoyée) |
| Export 100 fiches | < 5 s | Jeu de 100 fiches avec photos, chrono de bout en bout, ouverture dans Excel et LibreOffice |

Tests Vitest : validation de chaque champ et des règles conditionnelles (anniversaire jour/mois cohérent, précision d'« Autre », « Aucun » exclusif, photo obligatoire), normalisation du téléphone, formatage `JADCI-XXX`, attribution concurrente de numéro, tri accentué, filtres combinés, construction des lignes Excel (25 colonnes), aller-retour JSON et fusion avec conflits, compression d'image. Test de fumée Playwright : recensement complet → confirmation → connexion → export.

---

## 10. Risques et parades

| Risque | Parade |
|---|---|
| Abandon au milieu des 22 questions | Quatre étapes courtes, progression visible, brouillon automatique, reprise au retour |
| Photo refusée sur téléphone bas de gamme | Compression dégressive, repli 450 px, saisie conservée, message d'aide explicite |
| Nettoyage du navigateur côté responsable | Sauvegarde JSON en un clic, rappel visible, export proposé après 20 nouvelles fiches |
| ExcelJS lourd | Import dynamique au clic uniquement, progression affichée |
| 27 colonnes illisibles à l'impression | Paysage, en-tête répété ; onglet imprimable optionnel |
| Soumissions indésirables via le lien public | Champ piège, limite de fréquence, suppression en un clic |
| Coupure réseau à l'inscription | « Réessayer » avec saisie et photo conservées, aucune duplication |
| RLS trop permissive | Script SQL fourni, test automatisé qui vérifie qu'une lecture anonyme échoue |

---

## 11. Supabase — préalable à la mise en ligne

Le porteur crée le projet et fournit `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`. Le reste est livré :

1. `supabase/schema.sql` : table `membres` (séquence, contrainte `unique` sur `numero`, colonnes `text[]` pour les choix multiples, `CHECK` reprenant les énumérations du formulaire), table `reglages`, bucket privé `photos` et policies.
2. RLS : `INSERT` pour `anon` avec `WITH CHECK` ; `SELECT`/`UPDATE`/`DELETE` pour `authenticated`.
3. RPC `creer_membre(...)` en `SECURITY DEFINER`, atomique, renvoyant le numéro attribué.
4. Compte responsable unique, inscription publique désactivée.
5. Adaptateur `supabase.js` implémentant la même interface `Store`.
6. Test automatisé : une lecture anonyme doit échouer.
7. Reprise des données d'atelier par import du `.json`.

---

## 12. Ce qui est laissé au constructeur

- Découpage exact des composants et nommage interne.
- Choix des icônes (SVG inline, pas de bibliothèque).
- Rédaction des textes d'aide et des messages d'erreur.
- Détails de mise en page responsive.
- Décision d'ajouter ou non Playwright selon le temps disponible ; Vitest est requis.

## 13. Décisions prises avec le porteur
1. Le site final sera public sur Vercel (ou équivalent) ; chacun remplit via le lien, depuis son propre téléphone.
2. Mode local d'abord pour peaufiner ; Supabase branché avant l'ouverture du lien.
3. Photo **obligatoire**.
4. Formulaire de référence en 4 sections, 22 questions, tel que fourni.
5. Objectif de durée : moins de 3 minutes.
6. **Anniversaire jour et mois seulement**, sans année ; l'âge vient de la tranche déclarée.
7. **Nom et Prénoms saisis en deux champs.**
8. Statut spirituel cumulable ; « Aucun département » exclusif des autres choix.
9. Troisième onglet **« Annuaire imprimable »** en plus des deux onglets obligatoires.

## 14. Décisions prises par le constructeur (à valider en lisant)
1. Deux adaptateurs derrière une interface unique, plutôt qu'un mode local jetable.
2. IndexedDB pour l'atelier — les photos ne rentrent pas dans 5 Mo.
3. Vanilla JS + Vite + Tailwind compilé plutôt que React.
4. Quatre étapes avec brouillon automatique plutôt qu'une page unique de 22 champs.
5. Export JSON sans le code d'accès ; fusion arbitrée par `maj_le`, conflits annoncés.
6. Vignettes 300 px dans Excel.
7. Précisions d'« Autre » fusionnées dans leur cellule plutôt qu'en colonnes séparées.
8. Pas de service worker : manifeste et icônes seulement.
9. Phrase ajoutée au consentement : « Pour les mineurs, l'autorisation d'un parent ou tuteur est requise. »
