/**
 * Toutes les listes du formulaire, en un seul endroit.
 * L'ordre des tableaux est l'ordre d'affichage.
 */

/** @param {Array<[string, string]>} paires */
const liste = (paires) => paires.map(([valeur, libelle]) => ({ valeur, libelle }))

export const SEXES = liste([
  ['M', 'Masculin'],
  ['F', 'Féminin'],
])

export const TRANCHES_AGE = liste([
  ['moins15', 'Moins de 15 ans'],
  ['15-18', '15 – 18 ans'],
  ['19-25', '19 – 25 ans'],
  ['26-30', '26 – 30 ans'],
  ['31-35', '31 – 35 ans'],
  ['plus35', 'Plus de 35 ans'],
])

export const PRESENCES = liste([
  ['resident', 'Oui, je réside à Bouaké'],
  ['absent', 'Non, je suis absent(e) temporairement'],
  ['demenage', 'Non, j’ai déménagé définitivement de Bouaké'],
])

export const RAISONS = liste([
  ['natif', 'Natif(ve) / j’ai grandi à Bouaké'],
  ['etudes', 'Études ou formation'],
  ['travail', 'Travail / affectation / entrepreneuriat'],
  ['famille', 'Regroupement familial / mariage'],
  ['autre', 'Autre'],
])

export const SITUATIONS_MATRIMONIALES = liste([
  ['celibataire', 'Célibataire'],
  ['fiance', 'Fiancé(e)'],
  ['marie', 'Marié(e)'],
])

export const ANCIENNETES = liste([
  ['moins6mois', 'Moins de 6 mois'],
  ['6mois2ans', '6 mois à 2 ans'],
  ['plus2ans', 'Plus de 2 ans'],
])

export const STATUTS_SPIRITUELS = liste([
  ['converti', 'Nouveau converti / Sympathisant'],
  ['baptise_eau', 'Baptisé(e) d’eau'],
  ['baptise_esprit', 'Baptisé(e) du Saint-Esprit'],
])

export const DEPARTEMENTS = liste([
  ['aucun', 'Aucun pour le moment'],
  ['chorale', 'Chorale / Groupe musical (Louange)'],
  ['accueil', 'Accueil et Protocole'],
  ['evangelisation', 'Évangélisation et Suivi'],
  ['intercession', 'Intercession'],
  ['media', 'Média, Communication et Sonorisation'],
  ['edim', 'École du Dimanche (EDIM)'],
  ['logistique', 'Entretien et Logistique'],
])

export const SITUATIONS_PRO = liste([
  ['eleve', 'Élève (collège / lycée)'],
  ['etudiant', 'Étudiant(e) (université / grande école)'],
  ['apprenti', 'Apprenti(e) / en formation professionnelle'],
  ['salarie', 'Travailleur salarié (public / privé)'],
  ['entrepreneur', 'Entrepreneur / indépendant / commerçant(e)'],
  ['recherche', 'En recherche d’emploi ou de stage'],
])

export const NIVEAUX_ETUDES = liste([
  ['primaire', 'Primaire / sans niveau scolaire'],
  ['college', 'Collège (6e – 3e)'],
  ['lycee', 'Lycée (2nde – Tle / Bac)'],
  ['bac2', 'Bac +1 / Bac +2 (BTS, DUT)'],
  ['licence', 'Licence / Bac +3'],
  ['master', 'Master / Ingénieur / Doctorat'],
  ['cap', 'CAP / BT / Certificat professionnel'],
])

export const COMPETENCES = liste([
  ['communication', 'Communication, prise de parole et animation'],
  ['arts', 'Arts, musique et création visuelle'],
  ['informatique', 'Informatique, numérique et réseaux sociaux'],
  ['gestion', 'Gestion, organisation et administration'],
  ['manuel', 'Métiers manuels, techniques et artisanat'],
  ['sport', 'Sport, santé et encadrement de groupe'],
  ['autre', 'Autre'],
])

export const FREQUENCES = liste([
  ['regulier', 'Régulièrement (presque chaque semaine)'],
  ['parfois', 'De temps en temps'],
  ['rarement', 'Rarement (études, travail, distance)'],
  ['debuter', 'Je souhaite commencer à participer'],
])

export const ACTIVITES = liste([
  ['veillees', 'Veillées de prière et retraites spirituelles'],
  ['etudes', 'Études bibliques et enseignements thématiques'],
  ['formations', 'Formations professionnelles et entrepreneuriat'],
  ['sorties', 'Sorties détente, sport et jeux'],
  ['social', 'Actions sociales et entraide'],
  ['autre', 'Autres'],
])

export const QUARTIERS_SUGGERES = [
  'Air France',
  'Air France 1',
  'Air France 2',
  'Air France 3',
  'Dar-es-Salam',
  'Belleville',
  'Zone',
  'Koko',
  'Nimbo',
  'Kennedy',
  'Ahougnansou',
  "N'Gattakro",
  'Broukro',
  'Commerce',
]

export const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

export const CONSENTEMENT_VERSION = '2026-12-05'

export const CONSENTEMENT_TEXTE =
  'Je certifie l’exactitude des informations fournies et j’accepte qu’elles soient ' +
  'transmises et conservées sur un serveur sécurisé de la JADCI (photo, anniversaire, ' +
  'contacts, statut spirituel, situation à Bouaké) uniquement pour la gestion et ' +
  'l’organisation des activités de la jeunesse, et accessibles aux seuls responsables ' +
  'désignés. Pour les mineurs, l’autorisation d’un parent ou tuteur est requise.'

/**
 * Libellé lisible d'une valeur, ou la valeur brute si elle est inconnue.
 * @param {Array<{valeur: string, libelle: string}>} options
 * @param {string} valeur
 */
export function libelle(options, valeur) {
  const trouve = options.find((o) => o.valeur === valeur)
  return trouve ? trouve.libelle : String(valeur ?? '')
}

/** @param {Array<{valeur: string, libelle: string}>} options */
export function valeurs(options) {
  return options.map((o) => o.valeur)
}
