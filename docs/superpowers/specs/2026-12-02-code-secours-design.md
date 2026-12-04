# J-Connect — Code de secours (récupération d'accès)

**Date :** 2 décembre 2026
**Statut :** proposé, en attente de validation
**Portée :** espace responsable (verrou local)

---

## 1. Intention et pourquoi

Aujourd'hui, un responsable qui oublie son code d'accès n'a aucune voie de retour dans
l'application : la réinitialisation est cachée derrière le verrou lui-même, et elle efface
toutes les fiches. La seule issue est de vider le stockage du navigateur, ce qui emporte
aussi l'annuaire.

Le code de secours supprime ce scénario : un second secret, généré en même temps que le
code d'accès, permet de **choisir un nouveau code sans perdre une seule fiche**.

## 2. Objectifs, non-objectifs, anti-objectifs

### Objectifs
1. À la création du code d'accès, générer un code de secours lisible, l'afficher **une
   seule fois**, le rendre téléchargeable et l'envoyer par email.
2. Depuis l'écran de connexion, un lien « Code d'accès oublié ? » permet de saisir ce code
   de secours, puis de définir un nouveau code d'accès, données intactes.
3. À chaque changement de code d'accès (Réglages), régénérer le code de secours : l'ancien
   devient invalide.
4. Ne jamais stocker le code de secours en clair, ni le faire figurer dans la sauvegarde JSON.
5. Si l'email échoue ou n'est pas configuré, l'écran affiche quand même le code : l'envoi
   est un confort, pas la seule copie.

### Non-objectifs
- Pas de récupération par question secrète, SMS, ni lien magique.
- Pas d'envoi à la demande : l'application ne connaît que l'empreinte du code, elle ne peut
  pas le renvoyer. Le mail part à la création.
- Pas de gestion multi-utilisateurs ni de vérification d'adresse.
- Pas de serveur : l'envoi passe par un service tiers appelé depuis le navigateur.
- Pas de modification du verrou existant pour les installations déjà en place (elles
  ajoutent un code de secours depuis les Réglages).

### Anti-objectifs (échec même si l'app « marche »)
- Un code de secours affiché puis perdu sans avertissement clair.
- Un code de secours stocké en clair, ou exporté dans le JSON de sauvegarde.
- Un envoi d'email qui bloque la création du code quand le réseau est absent.
- Une récupération qui laisse l'ancien code de secours utilisable.

## 3. Contraintes

- **Mode atelier** : IndexedDB seulement, aucun serveur applicatif.
- **Pas de CDN** : le client email est un paquet npm (`@emailjs/browser`), chargé
  dynamiquement au moment de l'envoi pour ne pas peser sur le formulaire public.
- **Clé publique assumée** : EmailJS fonctionne avec une clé publique côté navigateur. Le
  destinataire est **fixé dans le modèle EmailJS**, jamais passé par l'application, pour
  éviter l'usage du compte comme relais de spam.
- **Hors ligne** : l'application doit rester pleinement fonctionnelle ; l'envoi échoue
  proprement avec un message et le code reste affiché.

## 4. Approches considérées

| Approche | Pourquoi écartée / retenue |
|---|---|
| **Code de secours + EmailJS** | **Retenue.** Données préservées, pas de serveur, envoi réel dans la boîte du responsable. |
| Envoi à la demande depuis l'écran de connexion | Impossible : seul le hash est stocké. Et dangereux : quiconque déclenche l'envoi recevrait le code. |
| Lien `mailto:` prérempli | Aucun compte à créer, mais dépend d'un client mail configuré et l'envoi est manuel. Écartée au profit d'un vrai envoi. |
| Fichier `.txt` uniquement | Le plus simple, mais pas dans la boîte mail. Conservé comme **repli**, pas comme voie principale. |
| Question secrète | Réponses devinables, faux sentiment de sécurité. Écartée. |

## 5. Conception

### 5.1 Format du code

- Alphabet sans caractères ambigus : `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (32 symboles,
  ni `I`, `O`, `0`, `1`).
- 12 symboles en trois groupes : `7K2M-9QX4-P3TD` (≈ 60 bits).
- Saisie normalisée : majuscules, espaces et tirets ignorés ; les caractères hors alphabet
  sont refusés avec un message clair.

### 5.2 Stockage

`reglages.recuperation = { hash, sel, cree_le, envoye_le? }`, dérivé par la même fonction
PBKDF2-SHA256 (150 000 itérations) que le code d'accès. Le code en clair n'existe qu'en
mémoire, le temps de l'affichage.

`construirePaquet()` doit retirer `recuperation` en plus de `verrou`, `hash` et `sel` :
sinon la sauvegarde JSON exporterait l'empreinte du code de secours.

### 5.3 Parcours

**Création du code d'accès (première ouverture)**
1. Le responsable choisit son code (inchangé).
2. Après enregistrement du verrou, un écran bloquant affiche le code de secours en grand,
   avec « Copier », « Télécharger en .txt » et l'état de l'envoi email.
3. Une case « J'ai noté mon code de secours » conditionne le bouton « Entrer dans
   l'annuaire ». Tant qu'elle n'est pas cochée, l'accès n'est pas débloqué.

**Code oublié (écran de connexion)**
1. Lien « Code d'accès oublié ? » sous le formulaire.
2. Explication : le code a été envoyé par email le jour de sa création ; à défaut, utiliser
   le fichier `.txt` téléchargé.
3. Saisie du code de secours. S'il est valide : champs « Nouveau code » et « Confirmation ».
4. Enregistrement : nouveau verrou, **régénération du code de secours**, affichage + envoi,
   puis déblocage de la session.
5. Cinq échecs consécutifs imposent une attente de 30 secondes avant une nouvelle tentative.

**Réglages**
- Carte « Code de secours » : date du dernier envoi, bouton « Générer un nouveau code de
  secours » (confirmation explicite : l'ancien devient invalide), puis même écran bloquant.
- Le changement de code d'accès régénère aussi le code de secours.

### 5.4 Envoi email

- Configuration dans `.env.local` (non versionné) :
  `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`.
- `src/lib/email.js` expose `envoyerCodeSecours(code)` et renvoie
  `{ ok: true } | { ok: false, raison: 'non-configure' | 'reseau' }`. Aucun crash si la
  configuration manque.
- Paramètres du modèle : `code_secours`, `date_envoi`. Le destinataire est réglé dans
  EmailJS ; l'application ne transmet aucune adresse.
- Un `.env.example` et une procédure française (créer le compte, le service Gmail, le
  modèle, coller les trois identifiants) accompagnent la fonctionnalité.

### 5.5 Sécurité et vie privée

- Le verrou reste dissuasif, pas cryptographique : les données sont déjà lisibles dans
  IndexedDB. Le code de secours ne dégrade donc pas une protection qui n'existe pas.
- EmailJS voit le code de secours en transit. Acceptable pour un annuaire local, à écrire
  noir sur blanc dans la procédure.
- L'ancien code de secours est invalidé dès qu'il est utilisé ou qu'un nouveau est généré.

## 6. Risque résiduel accepté

Si le responsable perd **le code d'accès et le code de secours**, et n'a ni le fichier
`.txt` ni l'email, l'application reste inaccessible. Ce cas n'est pas couvert ici ; il
pourra l'être plus tard par un effacement local depuis l'écran de connexion, suivi d'une
restauration de sauvegarde JSON.

## 7. Découpage

1. `src/lib/verrou.js` : génération, normalisation, vérification, rotation du code de secours.
2. `src/lib/email.js` + configuration EmailJS + `.env.example`.
3. `src/ui/code-secours.js` : panneau bloquant partagé (affichage, copie, téléchargement,
   envoi, confirmation « J'ai noté »).
4. `src/pages/admin-login.js` : parcours « Code oublié ? » et écran de création.
5. `src/pages/admin-reglages.js` : carte de régénération.
6. `src/lib/sauvegarde.js` : retirer `recuperation` du paquet exporté.
7. Tests : verrou, email (mock), pages de connexion, sauvegarde.
8. Documentation : procédure EmailJS.

## 8. Ce qui reste à trancher par le porteur

- L'adresse email exacte et la création du compte EmailJS (action du porteur, pas du code).
- Le texte du modèle d'email (proposition fournie, modifiable dans EmailJS).
