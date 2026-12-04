# Code de secours — récupération de l’accès responsable

Le code de secours est un second secret, généré en même temps que le code d’accès.
Il permet de **définir un nouveau code sans perdre les fiches**, si le code d’accès est
oublié.

## Ce que voit le responsable

1. **À la première connexion avec le secret administrateur**, aucun accès n'est créé :
   le secret partagé ouvre directement la session. Le code local et son code de secours
   peuvent ensuite être définis depuis **Réglages → Code d’accès**. Voir
   `docs/acces-responsable.md`.
2. **À la définition du code local**, un écran bloquant affiche un code du type
   `7K2M-9QX4-P3TD`. Il peut le copier, le télécharger en `.txt` et le recevoir par email.
   Le bouton « Entrer dans l’annuaire » reste désactivé tant que la case
   « J’ai noté mon code de secours » n’est pas cochée.
3. **À chaque changement de code d’accès** (Réglages), un nouveau code de secours est
   généré. L’ancien devient invalide immédiatement.
4. **En cas d’oubli**, le lien « Code d’accès oublié ? » sous le formulaire de connexion
   demande le code de secours, puis le nouveau code d’accès. Les fiches et les photos
   restent intactes.
5. **Depuis les Réglages**, la carte « Code de secours » indique si un code est actif et
   permet d’en générer un nouveau (confirmation explicite : l’ancien est invalidé).

Cinq codes de secours erronés d’affilée imposent une attente de 30 secondes.

## Stockage et sécurité

- Le code de secours n’est **jamais stocké en clair** : seule son empreinte
  PBKDF2-SHA256 (150 000 itérations) et son sel sont enregistrés, comme pour le code
  d’accès.
- Il n’apparaît **jamais** dans la sauvegarde JSON : `construirePaquet()` retire
  `recuperation` en plus de `verrou`, `hash` et `sel`.
- Le verrou reste **dissuasif, pas cryptographique** : les données locales sont lisibles
  dans IndexedDB par quiconque ouvre les outils du navigateur. Le code de secours ne
  dégrade donc pas une protection qui n’existe pas.
- EmailJS voit le code de secours en transit. Le destinataire est fixé dans le modèle
  EmailJS : l’application ne transmet aucune adresse et ne peut pas servir de relais.

## Configurer EmailJS

1. Créer un compte sur <https://www.emailjs.com/> (offre gratuite : 200 mails/mois).
2. **Email Services** → *Add New Service* → **Gmail** → *Connect with Google*.
   Noter le **Service ID** (`service_…`).
3. **Email Templates** → *Create New Template*. Noter le **Template ID**
   (`template_…`), puis régler :
   - **To Email** : l’adresse du responsable, **écrite en dur** (jamais une variable).
     Attention : `{{adresse@exemple.com}}` est lu comme une variable et EmailJS répond
     `The recipients address is empty`. Écris l’adresse sans accolades.
   - **Subject** : `J-Connect — ton code de secours`
   - **Body** :

     ```
     Bonjour,

     Voici le code de secours de l’espace responsable J-Connect (JADCI Béthel),
     créé le {{date_envoi}} :

         {{code_secours}}

     Note-le hors de l’appareil. Il permet de définir un nouveau code d’accès
     sans perdre les fiches. Ne le partage pas.
     ```

   Les noms `{{code_secours}}` et `{{date_envoi}}` doivent être exacts.
4. **Account** → *General* → copier la **Public Key**.
5. Créer `.env.local` à la racine (déjà ignoré par git) à partir de `.env.example` :

   ```
   VITE_EMAILJS_SERVICE_ID=service_…
   VITE_EMAILJS_TEMPLATE_ID=template_…
   VITE_EMAILJS_PUBLIC_KEY=…
   ```

6. Envoyer un mail de test avec le bouton **Test it** d’EmailJS avant de brancher
   l’application. Si ce test arrive, l’envoi depuis l’application fonctionnera.
7. Redémarrer le serveur de développement : Vite ne relit `.env.local` qu’au démarrage.

Sans configuration, ou hors ligne, l’application reste utilisable : le code s’affiche,
se copie et se télécharge, avec un message « Envoi non configuré » ou « Envoi impossible ».
Si EmailJS répond `The recipients address is empty`, le champ **To Email** du modèle est
vide : l’application affiche alors « le destinataire n’est pas réglé dans EmailJS ».

## Risque résiduel

Si le responsable perd **le code d’accès, le code de secours, le fichier `.txt` et
l’email**, l’application reste verrouillée. La seule issue est d’effacer le stockage du
site (IndexedDB), ce qui supprime aussi les fiches. Une sauvegarde JSON récente permet de
les restaurer ensuite.
