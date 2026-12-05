// \0vite/modulepreload-polyfill.js
(function polyfill() {
	const relList = document.createElement("link").relList;
	if (relList && relList.supports && relList.supports("modulepreload")) return;
	for (const link of document.querySelectorAll("link[rel=\"modulepreload\"]")) processPreload(link);
	new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			if (mutation.type !== "childList") continue;
			for (const node of mutation.addedNodes) if (node.tagName === "LINK" && node.rel === "modulepreload") processPreload(node);
		}
	}).observe(document, {
		childList: true,
		subtree: true
	});
	function getFetchOpts(link) {
		const fetchOpts = {};
		if (link.integrity) fetchOpts.integrity = link.integrity;
		if (link.referrerPolicy) fetchOpts.referrerPolicy = link.referrerPolicy;
		if (link.crossOrigin === "use-credentials") fetchOpts.credentials = "include";
		else if (link.crossOrigin === "anonymous") fetchOpts.credentials = "omit";
		else fetchOpts.credentials = "same-origin";
		return fetchOpts;
	}
	function processPreload(link) {
		if (link.ep) return;
		link.ep = true;
		const fetchOpts = getFetchOpts(link);
		fetch(link.href, fetchOpts);
	}
})();
// src/lib/image.js
/** Dimensionne une image sans déformer ni agrandir. */
function calculerDimensions(largeur, hauteur, maxCote) {
	const large = Number(largeur) || 0;
	const haut = Number(hauteur) || 0;
	const plusGrand = Math.max(large, haut);
	if (plusGrand <= 0) return {
		largeur: 0,
		hauteur: 0
	};
	if (plusGrand <= maxCote) return {
		largeur: Math.round(large),
		hauteur: Math.round(haut)
	};
	const ratio = maxCote / plusGrand;
	return {
		largeur: Math.max(1, Math.round(large * ratio)),
		hauteur: Math.max(1, Math.round(haut * ratio))
	};
}
function chargerBitmap(fichier) {
	if (typeof createImageBitmap === "function") return createImageBitmap(fichier, { imageOrientation: "from-image" });
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(fichier);
		const image = new Image();
		image.onload = () => {
			URL.revokeObjectURL(url);
			resolve(image);
		};
		image.onerror = () => {
			URL.revokeObjectURL(url);
			reject(/* @__PURE__ */ new Error("IMAGE_ILLISIBLE"));
		};
		image.src = url;
	});
}
function versBlob(canvas, qualite) {
	return new Promise((resolve) => {
		if (typeof canvas.toBlob !== "function") {
			resolve(null);
			return;
		}
		canvas.toBlob((blob) => resolve(blob), "image/jpeg", qualite);
	});
}
function dessiner(source, dimensions) {
	const canvas = document.createElement("canvas");
	canvas.width = dimensions.largeur;
	canvas.height = dimensions.hauteur;
	const contexte = canvas.getContext("2d");
	if (!contexte) throw new Error("IMAGE_ILLISIBLE");
	contexte.fillStyle = "#FFFFFF";
	contexte.fillRect(0, 0, canvas.width, canvas.height);
	contexte.drawImage(source, 0, 0, dimensions.largeur, dimensions.hauteur);
	return canvas;
}
/**
* Redimensionne et compresse une photo en JPEG.
* @param {File|Blob} fichier
* @param {{maxCote?: number, maxOctets?: number}} options
* @returns {Promise<Blob>}
*/
async function compresserImage(fichier, { maxCote = 900, maxOctets = 3e5 } = {}) {
	if (!fichier) throw new Error("IMAGE_ILLISIBLE");
	let source;
	try {
		source = await chargerBitmap(fichier);
	} catch (_) {
		throw new Error("IMAGE_ILLISIBLE");
	}
	try {
		if (!source.width || !source.height) throw new Error("IMAGE_ILLISIBLE");
		const dimensions = calculerDimensions(source.width, source.height, maxCote);
		const canvas = dessiner(source, dimensions);
		let dernier = null;
		for (const essai of [
			{
				cote: maxCote,
				qualite: .82
			},
			{
				cote: maxCote,
				qualite: .72
			},
			{
				cote: maxCote,
				qualite: .62
			},
			{
				cote: 450,
				qualite: .72
			},
			{
				cote: 450,
				qualite: .6
			}
		]) {
			const taille = calculerDimensions(source.width, source.height, essai.cote);
			const blob = await versBlob(essai.cote === maxCote ? canvas : dessiner(source, taille), essai.qualite);
			if (!blob) continue;
			dernier = blob;
			if (blob.size <= maxOctets) return blob;
		}
		if (dernier) return dernier;
		throw new Error("IMAGE_ILLISIBLE");
	} finally {
		source.close?.();
	}
}
/** Convertit un Blob en data URL lisible par Excel ou JSON. */
function blobVersDataUrl(blob) {
	return new Promise((resolve, reject) => {
		const lecteur = new FileReader();
		lecteur.onload = () => resolve(String(lecteur.result));
		lecteur.onerror = () => reject(lecteur.error ?? /* @__PURE__ */ new Error("Lecture impossible."));
		lecteur.readAsDataURL(blob);
	});
}
/** Types d'image acceptés à la restauration (pas de SVG, pas de type arbitraire). */
var TYPES_IMAGE_RESTAURABLES = /* @__PURE__ */ new Set([
	"image/jpeg",
	"image/jpg",
	"image/png",
	"image/webp"
]);
/** Plafond d'octets d'une photo restaurée. */
var PHOTO_RESTAURABLE_MAX_OCTETS = 4e6;
/**
* Reconstruit un Blob image sûr à partir d'une data URL (import JSON).
* Renvoie `null` si la data URL est malformée, trop grande, ou d'un type refusé.
* `atob` ne jette jamais.
*/
function dataUrlVersBlob(dataUrl) {
	try {
		if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
		const virgule = dataUrl.indexOf(",");
		if (virgule < 0) return null;
		const type = (dataUrl.slice(5, virgule).split(";")[0] || "image/jpeg").toLowerCase();
		if (!TYPES_IMAGE_RESTAURABLES.has(type)) return null;
		const donnees = dataUrl.slice(virgule + 1);
		if (donnees.length > Math.ceil(PHOTO_RESTAURABLE_MAX_OCTETS * 4 / 3) + 8) return null;
		const binaire = atob(donnees);
		const octets = new Uint8Array(binaire.length);
		for (let i = 0; i < binaire.length; i += 1) octets[i] = binaire.charCodeAt(i);
		if (octets.length > PHOTO_RESTAURABLE_MAX_OCTETS) return null;
		return new Blob([octets], { type });
	} catch (_) {
		return null;
	}
}
/** Taille lisible : « 214 Ko », « 1,2 Mo ». */
function formaterPoids(octets) {
	if (!octets) return "0 Ko";
	if (octets < 1024) return `${octets} o`;
	if (octets < 1048576) return `${Math.round(octets / 1024)} Ko`;
	return `${(octets / 1048576).toFixed(1).replace(".", ",")} Mo`;
}
// src/data/referentiels.js
/**
* Toutes les listes du formulaire, en un seul endroit.
* L'ordre des tableaux est l'ordre d'affichage.
*/
/** @param {Array<[string, string]>} paires */
var liste = (paires) => paires.map(([valeur, libelle]) => ({
	valeur,
	libelle
}));
var SEXES = liste([["M", "Masculin"], ["F", "Féminin"]]);
var TRANCHES_AGE = liste([
	["moins15", "Moins de 15 ans"],
	["15-18", "15 – 18 ans"],
	["19-25", "19 – 25 ans"],
	["26-30", "26 – 30 ans"],
	["31-35", "31 – 35 ans"],
	["plus35", "Plus de 35 ans"]
]);
var PRESENCES = liste([
	["resident", "Oui, je réside à Bouaké"],
	["absent", "Non, je suis absent(e) temporairement"],
	["demenage", "Non, j’ai déménagé définitivement de Bouaké"]
]);
var RAISONS = liste([
	["natif", "Natif(ve) / j’ai grandi à Bouaké"],
	["etudes", "Études ou formation"],
	["travail", "Travail / affectation / entrepreneuriat"],
	["famille", "Regroupement familial / mariage"],
	["autre", "Autre"]
]);
var SITUATIONS_MATRIMONIALES = liste([
	["celibataire", "Célibataire"],
	["fiance", "Fiancé(e)"],
	["marie", "Marié(e)"]
]);
var ANCIENNETES = liste([
	["moins6mois", "Moins de 6 mois"],
	["6mois2ans", "6 mois à 2 ans"],
	["plus2ans", "Plus de 2 ans"]
]);
var STATUTS_SPIRITUELS = liste([
	["converti", "Nouveau converti / Sympathisant"],
	["baptise_eau", "Baptisé(e) d’eau"],
	["baptise_esprit", "Baptisé(e) du Saint-Esprit"]
]);
var DEPARTEMENTS = liste([
	["aucun", "Aucun pour le moment"],
	["chorale", "Chorale / Groupe musical (Louange)"],
	["accueil", "Accueil et Protocole"],
	["evangelisation", "Évangélisation et Suivi"],
	["intercession", "Intercession"],
	["media", "Média, Communication et Sonorisation"],
	["edim", "École du Dimanche (EDIM)"],
	["logistique", "Entretien et Logistique"]
]);
var SITUATIONS_PRO = liste([
	["eleve", "Élève (collège / lycée)"],
	["etudiant", "Étudiant(e) (université / grande école)"],
	["apprenti", "Apprenti(e) / en formation professionnelle"],
	["salarie", "Travailleur salarié (public / privé)"],
	["entrepreneur", "Entrepreneur / indépendant / commerçant(e)"],
	["recherche", "En recherche d’emploi ou de stage"]
]);
var NIVEAUX_ETUDES = liste([
	["primaire", "Primaire / sans niveau scolaire"],
	["college", "Collège (6e – 3e)"],
	["lycee", "Lycée (2nde – Tle / Bac)"],
	["bac2", "Bac +1 / Bac +2 (BTS, DUT)"],
	["licence", "Licence / Bac +3"],
	["master", "Master / Ingénieur / Doctorat"],
	["cap", "CAP / BT / Certificat professionnel"]
]);
var COMPETENCES = liste([
	["communication", "Communication, prise de parole et animation"],
	["arts", "Arts, musique et création visuelle"],
	["informatique", "Informatique, numérique et réseaux sociaux"],
	["gestion", "Gestion, organisation et administration"],
	["manuel", "Métiers manuels, techniques et artisanat"],
	["sport", "Sport, santé et encadrement de groupe"],
	["autre", "Autre"]
]);
var FREQUENCES = liste([
	["regulier", "Régulièrement (presque chaque semaine)"],
	["parfois", "De temps en temps"],
	["rarement", "Rarement (études, travail, distance)"],
	["debuter", "Je souhaite commencer à participer"]
]);
var ACTIVITES = liste([
	["veillees", "Veillées de prière et retraites spirituelles"],
	["etudes", "Études bibliques et enseignements thématiques"],
	["formations", "Formations professionnelles et entrepreneuriat"],
	["sorties", "Sorties détente, sport et jeux"],
	["social", "Actions sociales et entraide"],
	["autre", "Autres"]
]);
var QUARTIERS_SUGGERES = [
	"Air France",
	"Air France 1",
	"Air France 2",
	"Air France 3",
	"Dar-es-Salam",
	"Belleville",
	"Zone",
	"Koko",
	"Nimbo",
	"Kennedy",
	"Ahougnansou",
	"N'Gattakro",
	"Broukro",
	"Commerce"
];
var MOIS = [
	"janvier",
	"février",
	"mars",
	"avril",
	"mai",
	"juin",
	"juillet",
	"août",
	"septembre",
	"octobre",
	"novembre",
	"décembre"
];
var CONSENTEMENT_VERSION = "2026-12-05";
var CONSENTEMENT_TEXTE = "Je certifie l’exactitude des informations fournies et j’accepte qu’elles soient transmises et conservées sur un serveur sécurisé de la JADCI (photo, anniversaire, contacts, statut spirituel, situation à Bouaké) uniquement pour la gestion et l’organisation des activités de la jeunesse, et accessibles aux seuls responsables désignés. Pour les mineurs, l’autorisation d’un parent ou tuteur est requise.";
/**
* Libellé lisible d'une valeur, ou la valeur brute si elle est inconnue.
* @param {Array<{valeur: string, libelle: string}>} options
* @param {string} valeur
*/
function libelle(options, valeur) {
	const trouve = options.find((o) => o.valeur === valeur);
	return trouve ? trouve.libelle : String(valeur ?? "");
}
/** @param {Array<{valeur: string, libelle: string}>} options */
function valeurs(options) {
	return options.map((o) => o.valeur);
}
// src/lib/sauvegarde.js
/** Nombre maximum de fiches acceptées dans un fichier de restauration. */
var IMPORT_MAX = 1e4;
/** Longueur maximum d'un champ texte restauré. */
var CHAMP_MAX = 1e4;
/** Taille maximum (caractères base64) d'une photo restaurée. */
var PHOTO_MAX = 8e6;
/**
* Construit le paquet d'export.
* `reglages` ne contient jamais le verrou, son hash, son sel, ni le code de secours.
* @param {{membres?: Record<string, any>[], reglages?: Record<string, any>}} [paquet]
* @param {string} [dateISO]
*/
function construirePaquet({ membres = [], reglages = {} } = {}, dateISO = (/* @__PURE__ */ new Date()).toISOString()) {
	const { verrou: _verrou, hash: _hash, sel: _sel, recuperation: _recuperation, ...reglagesPropres } = reglages ?? {};
	return {
		version: 1,
		exporte_le: dateISO,
		reglages: reglagesPropres,
		membres
	};
}
/** Valide qu'un paquet a la bonne forme, sans rien écrire. */
function validerPaquet(paquet) {
	if (!paquet || typeof paquet !== "object") return {
		ok: false,
		erreurs: ["Fichier illisible."]
	};
	if (paquet.version !== 1) return {
		ok: false,
		erreurs: ["Version invalide : seule la version 1 est acceptée."]
	};
	if (!Array.isArray(paquet.membres)) return {
		ok: false,
		erreurs: ["La liste des membres est absente."]
	};
	if (paquet.membres.length > IMPORT_MAX) return {
		ok: false,
		erreurs: [`Trop de fiches : ${IMPORT_MAX} maximum.`]
	};
	const erreurs = [];
	const presencesConnues = valeurs(PRESENCES);
	paquet.membres.forEach((membre, index) => {
		if (!membre || typeof membre !== "object" || Array.isArray(membre)) {
			erreurs.push(`Fiche ${index + 1} : format invalide.`);
			return;
		}
		if (!(typeof membre.code === "string" || typeof membre.nom === "string")) erreurs.push(`Fiche ${index + 1} : ni nom ni code.`);
		if (Object.hasOwn(membre, "__proto__") || Object.hasOwn(membre, "constructor")) erreurs.push(`Fiche ${index + 1} : clé interdite.`);
		if (membre.id !== void 0 && (typeof membre.id !== "string" || membre.id.length > 200 || /[/?#%]/.test(membre.id))) erreurs.push(`Fiche ${index + 1} : id invalide.`);
		if (membre.numero !== void 0 && membre.numero !== null && !(Number.isInteger(membre.numero) && membre.numero > 0)) erreurs.push(`Fiche ${index + 1} : numero invalide.`);
		if (membre.presence_bouake !== void 0 && membre.presence_bouake !== "" && !presencesConnues.includes(membre.presence_bouake)) erreurs.push(`Fiche ${index + 1} : présence inconnue.`);
		for (const [cle, valeur] of Object.entries(membre)) {
			if (cle === "photo") continue;
			if (typeof valeur === "string" && valeur.length > CHAMP_MAX) {
				erreurs.push(`Fiche ${index + 1} : champ trop long.`);
				break;
			}
			if (Array.isArray(valeur) && valeur.length > CHAMP_MAX) {
				erreurs.push(`Fiche ${index + 1} : liste trop longue.`);
				break;
			}
		}
		if (membre.photo !== void 0 && membre.photo !== null) {
			if (typeof membre.photo !== "string" || membre.photo.length > PHOTO_MAX) erreurs.push(`Fiche ${index + 1} : photo invalide.`);
		}
	});
	if (erreurs.length > 0) return {
		ok: false,
		erreurs: erreurs.slice(0, 5)
	};
	return {
		ok: true,
		erreurs: []
	};
}
// src/data/adapters/api-client.js
/**
* Client HTTP de l'API J-Connect.
*
* Aucun accès direct à la base : tout passe par les fonctions Vercel sous
* `/api`. Le cookie de session est `HttpOnly`, donc invisible depuis le JS :
* on l'envoie simplement avec `credentials: 'same-origin'`.
*/
/** Version de l'API (préfixe des URL). */
var BASE$1 = "/api";
/**
* @typedef {{ok: boolean, statut: number, donnees: any}} Reponse
*/
/**
* Appel JSON générique.
* @param {string} chemin
* @param {{method?: string, corps?: any, signal?: AbortSignal}} [options]
* @returns {Promise<Reponse>}
*/
async function appeler(chemin, { method = "GET", corps, signal } = {}) {
	let reponse;
	try {
		reponse = await fetch(`${BASE$1}${chemin}`, {
			method,
			credentials: "same-origin",
			headers: corps === void 0 ? {} : { "content-type": "application/json" },
			body: corps === void 0 ? void 0 : JSON.stringify(corps),
			signal
		});
	} catch (_) {
		return {
			ok: false,
			statut: 0,
			donnees: { erreur: "Réseau indisponible." }
		};
	}
	let donnees = null;
	try {
		donnees = await reponse.json();
	} catch (_) {
		donnees = null;
	}
	return {
		ok: reponse.ok,
		statut: reponse.status,
		donnees
	};
}
/** Vrai si la session admin côté serveur est encore valide. */
async function sessionServeur() {
	const r = await appeler("/session");
	return Boolean(r.ok && r.donnees?.authentifie);
}
/** Ferme la session serveur (déconnexion). */
async function fermerSession() {
	await appeler("/session", { method: "DELETE" });
}
/**
* Envoie la photo en data URL (JPEG compressé par le client).
* @param {Blob} photo
* @returns {Promise<{dataUrl: string}|null>}
*/
async function photoEnDataUrl(photo) {
	if (!photo) return null;
	const dataUrl = await blobVersDataUrl(photo);
	return dataUrl ? { dataUrl } : null;
}
/**
* Crée une fiche côté serveur.
* @param {Record<string, any>} membreNormalise
* @param {Blob|null} photo
* @returns {Promise<{numero: number, code: string}>}
*/
async function creerFiche(membreNormalise, photo) {
	const photoData = await photoEnDataUrl(photo);
	if (!photoData) throw new Error("PHOTO_MANQUANTE");
	const r = await appeler("/inscription", {
		method: "POST",
		corps: {
			...membreNormalise,
			photo: photoData.dataUrl
		}
	});
	if (!r.ok) {
		const detail = Array.isArray(r.donnees?.erreurs) ? r.donnees.erreurs.join(" ") : r.donnees?.erreur;
		throw new Error(detail || "ENREGISTREMENT_ECHOUE");
	}
	return r.donnees;
}
/**
* Charge la photo d'une fiche (route binaire protégée).
* @param {string} id
* @param {AbortSignal} [signal]
* @returns {Promise<Blob|null>}
*/
async function chargerPhoto(id, signal) {
	try {
		const reponse = await fetch(`${BASE$1}/photo?id=${encodeURIComponent(id)}`, {
			credentials: "same-origin",
			signal
		});
		if (!reponse.ok) return null;
		const blob = await reponse.blob();
		return blob.size > 0 ? blob : null;
	} catch (_) {
		return null;
	}
}
/**
* Liste toutes les fiches, photos comprises.
* Les photos arrivent en parallèle, sans bloquer l'affichage de la liste.
* @returns {Promise<Record<string, any>[]>}
*/
async function listerFiches() {
	const r = await appeler("/membres");
	if (!r.ok) throw new Error(r.donnees?.erreur || "LECTURE_IMPOSSIBLE");
	const fiches = Array.isArray(r.donnees?.membres) ? r.donnees.membres : [];
	return Promise.all(fiches.map(async (fiche) => ({
		...fiche,
		consentement_le: fiche.consentement_le ?? "",
		poste_bureau: Boolean(fiche.poste_bureau),
		statut_spirituel: Array.isArray(fiche.statut_spirituel) ? fiche.statut_spirituel : [],
		departements: Array.isArray(fiche.departements) ? fiche.departements : [],
		competences: Array.isArray(fiche.competences) ? fiche.competences : [],
		activites: Array.isArray(fiche.activites) ? fiche.activites : [],
		photo: fiche.a_photo ? await chargerPhoto(fiche.id) : null
	})));
}
/**
* Charge une fiche complète avec sa photo.
* @param {string} id
* @returns {Promise<Record<string, any>|null>}
*/
async function lireFiche(id) {
	const r = await appeler(`/membres?id=${encodeURIComponent(id)}`);
	if (r.statut === 404) return null;
	if (!r.ok) throw new Error(r.donnees?.erreur || "LECTURE_IMPOSSIBLE");
	const fiche = r.donnees;
	return {
		...fiche,
		statut_spirituel: Array.isArray(fiche.statut_spirituel) ? fiche.statut_spirituel : [],
		departements: Array.isArray(fiche.departements) ? fiche.departements : [],
		competences: Array.isArray(fiche.competences) ? fiche.competences : [],
		activites: Array.isArray(fiche.activites) ? fiche.activites : [],
		photo: fiche.a_photo ? await chargerPhoto(fiche.id) : null
	};
}
/**
* Met à jour les champs d'une fiche (photo conservée).
* @param {string} id
* @param {Record<string, any>} champs
* @returns {Promise<Record<string, any>>}
*/
async function modifierFiche(id, champs) {
	const r = await appeler(`/membres?id=${encodeURIComponent(id)}`, {
		method: "PATCH",
		corps: champs
	});
	if (!r.ok) {
		const detail = Array.isArray(r.donnees?.erreurs) ? r.donnees.erreurs.join(" ") : r.donnees?.erreur;
		throw new Error(detail || "MODIFICATION_ECHOUEE");
	}
	return r.donnees;
}
/**
* Supprime une fiche.
* @param {string} id
*/
async function supprimerFiche(id) {
	const r = await appeler(`/membres?id=${encodeURIComponent(id)}`, { method: "DELETE" });
	if (!r.ok && r.statut !== 404) throw new Error(r.donnees?.erreur || "SUPPRESSION_ECHOUEE");
	return true;
}
/** Clé localStorage : fiches déjà migrées vers le serveur. */
var MIGRATION_CLE = "jconnect.migration.faite";
// src/format.js
/**
* `JADCI-` + numéro zéro-paddé sur 3 chiffres minimum.
* @param {number} numero
* @returns {string}
*/
function formaterCode(numero) {
	return `JADCI-${String(numero).padStart(3, "0")}`;
}
/**
* Normalise une saisie téléphonique ivoirienne vers `+225XXXXXXXXXX`.
* Renvoie une chaîne vide si la saisie n'est pas exploitable.
* @param {string} saisie
* @returns {string}
*/
function normaliserTelephone(saisie) {
	let chiffres = String(saisie ?? "").replace(/\D/g, "");
	if (chiffres.startsWith("00")) chiffres = chiffres.slice(2);
	if (chiffres.startsWith("225")) chiffres = chiffres.slice(3);
	if (chiffres.length !== 8 && chiffres.length !== 10) return "";
	return `+225${chiffres}`;
}
/**
* Groupe le numéro national par paires : `+225 07 07 07 07 07`.
* @param {string} tel
* @returns {string}
*/
function formaterTelephone(tel) {
	const normalise = normaliserTelephone(tel);
	if (!normalise) return "";
	return `+225 ${(normalise.slice(4).match(/.{2}/g) ?? []).join(" ")}`;
}
/**
* Masque le milieu du numéro : `+225 07 •• •• •• 07`.
* @param {string} tel
* @returns {string}
*/
function masquerTelephone(tel) {
	const normalise = normaliserTelephone(tel);
	if (!normalise) return "";
	const paires = normalise.slice(4).match(/.{2}/g) ?? [];
	if (paires.length < 3) return formaterTelephone(tel);
	const milieu = paires.slice(1, -1).map(() => "••");
	return `+225 ${[
		paires[0],
		...milieu,
		paires[paires.length - 1]
	].join(" ")}`;
}
/**
* `14 mars`, `5 novembre`.
* @param {number} jour
* @param {number} mois
* @returns {string}
*/
function formaterAnniversaire(jour, mois) {
	const nomMois = MOIS[Number(mois) - 1];
	if (nomMois === void 0) return "";
	return `${Number(jour)} ${nomMois}`;
}
// src/data/modele.js
var SUGGESTION_MAX = 1e3;
/**
* @typedef {object} Membre
* @property {string} id
* @property {number|null} numero
* @property {string} code
* @property {Blob|null} photo
* @property {string} nom
* @property {string} prenoms
* @property {string} sexe
* @property {string} tranche_age
* @property {number|null} anniversaire_jour
* @property {number|null} anniversaire_mois
* @property {string} whatsapp
* @property {string} telephone_secondaire
* @property {string} quartier
* @property {string} presence_bouake
* @property {string} presence_precision
* @property {string} raison_presence
* @property {string} raison_precision
* @property {string} situation_matrimoniale
* @property {string} anciennete
* @property {string[]} statut_spirituel
* @property {string[]} departements
* @property {boolean} poste_bureau
* @property {string} poste_bureau_precision
* @property {string} situation_pro
* @property {string} niveau_etudes
* @property {string} filiere
* @property {string} etablissement
* @property {string[]} competences
* @property {string} competence_autre
* @property {string} suggestion
* @property {string} frequence
* @property {string[]} activites
* @property {string} activite_autre
* @property {boolean} consentement
* @property {string} consentement_le
* @property {string} consentement_version
* @property {string} cree_le
* @property {string} maj_le
* @property {boolean} [a_photo]
*/
/** Fiche vierge : toutes les clés existent, aucune valeur utile. */
function brouillonVide() {
	return {
		id: "",
		numero: null,
		code: "",
		photo: null,
		nom: "",
		prenoms: "",
		sexe: "",
		tranche_age: "",
		anniversaire_jour: null,
		anniversaire_mois: null,
		whatsapp: "",
		telephone_secondaire: "",
		quartier: "",
		presence_bouake: "",
		presence_precision: "",
		raison_presence: "",
		raison_precision: "",
		situation_matrimoniale: "",
		anciennete: "",
		statut_spirituel: [],
		departements: [],
		poste_bureau: false,
		poste_bureau_precision: "",
		situation_pro: "",
		niveau_etudes: "",
		filiere: "",
		etablissement: "",
		competences: [],
		competence_autre: "",
		frequence: "",
		activites: [],
		activite_autre: "",
		suggestion: "",
		consentement: false,
		consentement_le: "",
		consentement_version: "",
		cree_le: "",
		maj_le: ""
	};
}
var CHAMPS_TEXTE = [
	"nom",
	"prenoms",
	"quartier",
	"presence_precision",
	"raison_precision",
	"poste_bureau_precision",
	"filiere",
	"etablissement",
	"competence_autre",
	"activite_autre"
];
/** Réduit les espaces multiples et retire les bords. */
var propre = (valeur) => String(valeur ?? "").replace(/\s+/g, " ").trim();
var entierOuNull = (valeur) => {
	if (valeur === null || valeur === void 0 || valeur === "") return null;
	const n = Number(valeur);
	return Number.isInteger(n) ? n : null;
};
/** Identifiant sûr : chaîne non vide, sans caractères de routage, longueur bornée. */
function idSeur(valeur) {
	const s = String(valeur ?? "").trim();
	if (!s || s.length > 200) return "";
	if (/[/?#%]/.test(s)) return "";
	return s;
}
/** Clés connues d'un membre (les autres sont ignorées ; pas de clés héritées). */
var CLES_MEMBRE = Object.keys(brouillonVide());
/** Nettoie une fiche saisie, sans la valider. */
function normaliser(brouillon) {
	const base = { ...brouillonVide() };
	if (brouillon && typeof brouillon === "object") {
		for (const cle of CLES_MEMBRE) if (Object.hasOwn(brouillon, cle)) base[cle] = brouillon[cle];
	}
	const propre_ = { ...base };
	for (const champ of CHAMPS_TEXTE) propre_[champ] = propre(base[champ]);
	propre_.suggestion = String(base.suggestion ?? "").trim();
	propre_.anniversaire_jour = entierOuNull(base.anniversaire_jour);
	propre_.anniversaire_mois = entierOuNull(base.anniversaire_mois);
	propre_.whatsapp = normaliserTelephone(base.whatsapp);
	propre_.telephone_secondaire = normaliserTelephone(base.telephone_secondaire);
	propre_.poste_bureau = base.poste_bureau === true;
	propre_.consentement = base.consentement === true;
	propre_.id = idSeur(base.id);
	const presences = valeurs(PRESENCES);
	const presence = String(base.presence_bouake ?? "");
	propre_.presence_bouake = presences.includes(presence) ? presence : "";
	for (const champ of [
		"statut_spirituel",
		"departements",
		"competences",
		"activites"
	]) propre_[champ] = [...new Set(Array.isArray(base[champ]) ? base[champ] : [])];
	return propre_;
}
/** Identifiant unique, avec repli si `crypto.randomUUID` n'existe pas. */
function identifiantAleatoire() {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
	return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
/**
* Construit l'enregistrement complet d'un membre prêt à être stocké.
* Le numéro est attribué par la source de données (jamais par l'interface) :
* cette fonction ne fait que le mettre en forme.
* @param {object} brouillon
* @param {{ numero: number, now?: string }} options
*/
function construireMembre(brouillon, { numero, now = (/* @__PURE__ */ new Date()).toISOString() }) {
	const propre = normaliser(brouillon);
	return {
		...propre,
		id: propre.id || identifiantAleatoire(),
		numero,
		code: formaterCode(numero),
		consentement_le: propre.consentement_le || now,
		consentement_version: CONSENTEMENT_VERSION,
		cree_le: propre.cree_le || now,
		maj_le: now
	};
}
var dans = (options, valeur) => valeurs(options).includes(valeur);
/**
* Contrôle une fiche normalisée. Renvoie un message par champ fautif.
* @param {object} membre
*/
function valider(membre) {
	const m = normaliser(membre);
	const erreurs = {};
	const choix = (champ, options, message = "Choisis une option.") => {
		if (!dans(options, m[champ])) erreurs[champ] = message;
	};
	if (m.nom.length < 2 || m.nom.length > 60) erreurs.nom = "Indique ton nom (2 à 60 lettres).";
	if (m.prenoms.length < 2 || m.prenoms.length > 60) erreurs.prenoms = "Indique tes prénoms (2 à 60 lettres).";
	choix("sexe", SEXES);
	choix("tranche_age", TRANCHES_AGE, "Choisis ta tranche d’âge.");
	if (!Number.isInteger(m.anniversaire_jour) || m.anniversaire_jour < 1 || m.anniversaire_jour > 31) erreurs.anniversaire_jour = "Jour entre 1 et 31.";
	if (!Number.isInteger(m.anniversaire_mois) || m.anniversaire_mois < 1 || m.anniversaire_mois > 12) erreurs.anniversaire_mois = "Mois entre 1 et 12.";
	if (!m.whatsapp) erreurs.whatsapp = "Numéro WhatsApp invalide (ex. 07 07 07 07 07).";
	if (m.telephone_secondaire && !normaliserTelephone(m.telephone_secondaire)) erreurs.telephone_secondaire = "Numéro invalide.";
	if (m.quartier.length < 2 || m.quartier.length > 80) erreurs.quartier = "Indique ton quartier.";
	choix("presence_bouake", PRESENCES, "Choisis une option.");
	if (m.presence_bouake === "demenage" && m.presence_precision.length < 2) erreurs.presence_precision = "Précise ta ville ou ta situation.";
	choix("raison_presence", RAISONS, "Choisis une raison.");
	if (m.raison_presence === "autre" && m.raison_precision.length < 2) erreurs.raison_precision = "Précise ta situation.";
	choix("situation_matrimoniale", SITUATIONS_MATRIMONIALES);
	choix("anciennete", ANCIENNETES, "Choisis une option.");
	if (m.statut_spirituel.length === 0 || !m.statut_spirituel.every((v) => dans(STATUTS_SPIRITUELS, v))) erreurs.statut_spirituel = "Coche au moins une case.";
	if (m.departements.length === 0) erreurs.departements = "Coche au moins un département.";
	else if (m.departements.includes("aucun") && m.departements.length > 1) erreurs.departements = "Choisis « Aucun » seul, ou des départements.";
	else if (!m.departements.every((v) => dans(DEPARTEMENTS, v))) erreurs.departements = "Département inconnu.";
	if (m.poste_bureau && m.poste_bureau_precision.length < 2) erreurs.poste_bureau_precision = "Précise ton poste.";
	choix("situation_pro", SITUATIONS_PRO);
	choix("niveau_etudes", NIVEAUX_ETUDES);
	if (m.filiere.length > 80) erreurs.filiere = "80 caractères maximum.";
	if (m.etablissement.length > 80) erreurs.etablissement = "80 caractères maximum.";
	if (m.competences.some((v) => !dans(COMPETENCES, v))) erreurs.competences = "Compétence inconnue.";
	else if (m.competences.includes("autre") && m.competence_autre.length < 2) erreurs.competence_autre = "Précise ta compétence.";
	choix("frequence", FREQUENCES, "Choisis une option.");
	if (m.activites.some((v) => !dans(ACTIVITES, v))) erreurs.activites = "Activité inconnue.";
	else if (m.activites.includes("autre") && m.activite_autre.length < 2) erreurs.activite_autre = "Précise ton activité.";
	if (m.suggestion.length > 1e3) erreurs.suggestion = `${SUGGESTION_MAX} caractères maximum.`;
	if (!m.photo) erreurs.photo = "Ajoute une photo.";
	if (!m.consentement) erreurs.consentement = "Tu dois accepter pour envoyer.";
	return {
		valide: Object.keys(erreurs).length === 0,
		erreurs
	};
}
// src/data/adapters/indexeddb.js
var MAGASINS = {
	membres: { keyPath: "id" },
	meta: { keyPath: "cle" },
	brouillon: { keyPath: "id" }
};
var promesse = (requete) => new Promise((resolve, reject) => {
	requete.onsuccess = () => resolve(requete.result);
	requete.onerror = () => reject(requete.error);
});
/**
* Adaptateur IndexedDB (mode atelier).
* Aucune dépendance de test : `fake-indexeddb/auto` doit être importé par le
* fichier de test, jamais par ce module de production.
*/
function creerStoreIndexedDB({ nomBase = "jconnect", fabrique = globalThis.indexedDB } = {}) {
	let db = null;
	async function init() {
		if (db) return db;
		db = await new Promise((resolve, reject) => {
			const requete = fabrique.open(nomBase, 1);
			requete.onupgradeneeded = () => {
				const base = requete.result;
				if (!base.objectStoreNames.contains("membres")) base.createObjectStore("membres", MAGASINS.membres).createIndex("numero", "numero", { unique: true });
				if (!base.objectStoreNames.contains("meta")) base.createObjectStore("meta", MAGASINS.meta);
				if (!base.objectStoreNames.contains("brouillon")) base.createObjectStore("brouillon", MAGASINS.brouillon);
			};
			requete.onsuccess = () => resolve(requete.result);
			requete.onerror = () => reject(requete.error);
			requete.onblocked = () => reject(/* @__PURE__ */ new Error("IndexedDB est bloquée par un autre onglet."));
		});
		return db;
	}
	function lire(magasin, cle) {
		return db.transaction(magasin, "readonly").objectStore(magasin).get(cle);
	}
	return {
		async init() {
			return init();
		},
		async listerMembres() {
			await init();
			return (await promesse(db.transaction("membres", "readonly").objectStore("membres").getAll())).sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
		},
		async compterMembres() {
			await init();
			return promesse(db.transaction("membres", "readonly").objectStore("membres").count());
		},
		async obtenirMembre(id) {
			await init();
			return await promesse(lire("membres", id)) ?? null;
		},
		/**
		* Attribue le numéro et insère la fiche dans une seule transaction
		* `readwrite` couvrant `membres` et `meta` : deux créations simultanées
		* obtiennent deux numéros distincts.
		*/
		async creerMembre(brouillon) {
			await init();
			return new Promise((resolve, reject) => {
				const tx = db.transaction(["membres", "meta"], "readwrite");
				const membres = tx.objectStore("membres");
				const meta = tx.objectStore("meta");
				let cree = null;
				meta.get("prochain_numero").onsuccess = (evenement) => {
					const enregistrement = evenement.target.result;
					const numero = enregistrement ? Number(enregistrement.valeur) : 1;
					cree = construireMembre(brouillon, { numero });
					membres.add(cree);
					meta.put({
						cle: "prochain_numero",
						valeur: numero + 1
					});
				};
				tx.oncomplete = () => resolve(cree);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Écriture impossible."));
				tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Écriture annulée."));
			});
		},
		async modifierMembre(id, champs) {
			await init();
			return new Promise((resolve, reject) => {
				const tx = db.transaction("membres", "readwrite");
				const magasin = tx.objectStore("membres");
				let resultat = null;
				magasin.get(id).onsuccess = (evenement) => {
					const actuel = evenement.target.result;
					if (!actuel) return;
					resultat = {
						...normaliser({
							...actuel,
							...champs,
							id: actuel.id,
							numero: actuel.numero,
							code: actuel.code,
							cree_le: actuel.cree_le
						}),
						maj_le: (/* @__PURE__ */ new Date()).toISOString()
					};
					magasin.put(resultat);
				};
				tx.oncomplete = () => resolve(resultat);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Modification impossible."));
				tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Modification annulée."));
			});
		},
		async supprimerMembre(id) {
			await init();
			return new Promise((resolve, reject) => {
				const tx = db.transaction("membres", "readwrite");
				tx.objectStore("membres").delete(id);
				tx.oncomplete = () => resolve(void 0);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Suppression impossible."));
				tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Suppression annulée."));
			});
		},
		async lireReglages() {
			await init();
			return (await promesse(lire("meta", "reglages")))?.valeur ?? {};
		},
		async ecrireReglages(patch) {
			await init();
			const valeur = {
				...await this.lireReglages(),
				...patch
			};
			return new Promise((resolve, reject) => {
				const tx = db.transaction("meta", "readwrite");
				tx.objectStore("meta").put({
					cle: "reglages",
					valeur
				});
				tx.oncomplete = () => resolve(valeur);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Réglages non enregistrés."));
			});
		},
		async exporterTout() {
			const membres = await this.listerMembres();
			const reglages = await this.lireReglages();
			return {
				version: 1,
				exporte_le: (/* @__PURE__ */ new Date()).toISOString(),
				reglages,
				membres
			};
		},
		/**
		* Importe un paquet validé.
		* - `remplacer` : repart du fichier, renumérote les doublons.
		* - `fusionner` : arbitre par `maj_le` sur le code, renumérote les collisions.
		*/
		async importerTout(paquet, { mode = "remplacer" } = {}) {
			await init();
			const importes = Array.isArray(paquet?.membres) ? paquet.membres : [];
			const locaux = await this.listerMembres();
			const maintenant = (/* @__PURE__ */ new Date()).toISOString();
			let liste;
			let conflits = 0;
			let ajoutes = 0;
			let misAJour = 0;
			const cleDe = (m) => m.code ?? (m.numero != null ? `N-${m.numero}` : m.id);
			if (mode === "fusionner") {
				const parCle = /* @__PURE__ */ new Map();
				for (const local of locaux) parCle.set(cleDe(local), local);
				for (const brut of importes) {
					const importe = normaliser({
						...brut,
						id: idSeur(brut.id) || identifiantAleatoire()
					});
					const cle = cleDe(importe);
					const existant = parCle.get(cle);
					if (!existant) {
						parCle.set(cle, importe);
						ajoutes += 1;
					} else {
						conflits += 1;
						if (String(importe.maj_le ?? "") > String(existant.maj_le ?? "")) {
							parCle.set(cle, importe);
							misAJour += 1;
						}
					}
				}
				liste = Array.from(parCle.values());
			} else {
				liste = importes.map((brut) => normaliser({
					...brut,
					id: idSeur(brut.id) || identifiantAleatoire()
				}));
				ajoutes = liste.length;
			}
			const utilises = /* @__PURE__ */ new Set();
			let prochain = 1;
			for (const membre of liste) if (Number.isInteger(membre.numero) && membre.numero > 0) prochain = Math.max(prochain, membre.numero + 1);
			const final = liste.map((membre) => {
				let numero = membre.numero;
				if (!Number.isInteger(numero) || numero < 1 || utilises.has(numero)) {
					while (utilises.has(prochain)) prochain += 1;
					numero = prochain;
					prochain += 1;
				}
				utilises.add(numero);
				return {
					...membre,
					numero,
					code: formaterCode(numero),
					cree_le: membre.cree_le || maintenant,
					maj_le: membre.maj_le || maintenant
				};
			});
			await new Promise((resolve, reject) => {
				const tx = db.transaction(["membres", "meta"], "readwrite");
				const membres = tx.objectStore("membres");
				membres.clear();
				for (const membre of final) membres.put(membre);
				const max = final.reduce((valeur, membre) => Math.max(valeur, membre.numero), 0);
				tx.objectStore("meta").put({
					cle: "prochain_numero",
					valeur: max + 1
				});
				tx.oncomplete = () => resolve(void 0);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Import impossible."));
				tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Import annulé."));
			});
			return {
				mode,
				total: final.length,
				ajoutes,
				misAJour,
				conflits
			};
		},
		async sauverBrouillon(brouillon) {
			await init();
			return new Promise((resolve, reject) => {
				const tx = db.transaction("brouillon", "readwrite");
				tx.objectStore("brouillon").put({
					...brouillon,
					id: "courant"
				});
				tx.oncomplete = () => resolve(void 0);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Brouillon non enregistré."));
			});
		},
		async chargerBrouillon() {
			await init();
			const enregistrement = await promesse(lire("brouillon", "courant"));
			if (!enregistrement) return null;
			const { id: _id, ...reste } = enregistrement;
			return reste;
		},
		async effacerBrouillon() {
			await init();
			return new Promise((resolve, reject) => {
				const tx = db.transaction("brouillon", "readwrite");
				tx.objectStore("brouillon").delete("courant");
				tx.oncomplete = () => resolve(void 0);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Brouillon non effacé."));
			});
		},
		/** Efface toutes les données (utilisé par « Réinitialiser le verrou »). */
		async effacerTout() {
			await init();
			return new Promise((resolve, reject) => {
				const tx = db.transaction([
					"membres",
					"meta",
					"brouillon"
				], "readwrite");
				tx.objectStore("membres").clear();
				tx.objectStore("meta").clear();
				tx.objectStore("brouillon").clear();
				tx.oncomplete = () => resolve(void 0);
				tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Effacement impossible."));
			});
		},
		async _prochainNumero() {
			await init();
			const enregistrement = await promesse(lire("meta", "prochain_numero"));
			return enregistrement ? Number(enregistrement.valeur) : 1;
		}
	};
}
// src/data/adapters/api.js
/**
* Adaptateur serveur (Neon via `/api`).
*
* Les fiches vivent désormais dans PostgreSQL, pas dans le navigateur : tous
* les jeunes d'appareils différents apparaissent dans un seul annuaire.
*
* Les réglages (verrou local, code de secours) et le brouillon du formulaire
* restent dans IndexedDB — ils sont propres à l'appareil.
*/
/**
* @param {{local?: ReturnType<typeof creerStoreIndexedDB>, fetchImpl?: typeof fetch}} [options]
*/
function creerStoreApi({ local = creerStoreIndexedDB() } = {}) {
	let migrationTentee = false;
	/** Envoie une fiche locale vers le serveur, si elle possède une photo. */
	async function migrerFiche(fiche) {
		if (!fiche.photo) return false;
		const dataUrl = await blobVersDataUrl(fiche.photo);
		if (!dataUrl) return false;
		const { photo: _photo, ...reste } = fiche;
		return (await fetch("/api/inscription", {
			method: "POST",
			credentials: "same-origin",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				...reste,
				photo: dataUrl
			})
		})).ok;
	}
	/**
	* Migration unique : les fiches déjà saisies dans ce navigateur partent vers
	* le serveur au premier accès administrateur.
	*
	* Les fiches locales sont CONSERVÉES : si l'envoi réseau échoue en cours de
	* route, rien n'est perdu et la migration repart au rechargement suivant.
	*/
	async function migrerLocales() {
		if (migrationTentee) return { migrees: 0 };
		migrationTentee = true;
		try {
			const locaux = await local.listerMembres();
			const dejaMigrees = new Set(JSON.parse(localStorage.getItem("jconnect.migration.faite") ?? "[]"));
			let migrees = 0;
			const faites = new Set(dejaMigrees);
			for (const fiche of locaux) {
				const cle = fiche.id || fiche.code;
				if (!cle || dejaMigrees.has(cle)) continue;
				try {
					if (await migrerFiche(fiche)) {
						faites.add(cle);
						migrees += 1;
					}
				} catch (_) {}
			}
			try {
				localStorage.setItem(MIGRATION_CLE, JSON.stringify([...faites]));
			} catch (_) {}
			return { migrees };
		} catch (_) {
			return { migrees: 0 };
		}
	}
	const mapper = (fiche) => fiche ? {
		...fiche,
		numero: Number(fiche.numero) || 0,
		consentement_le: fiche.consentement_le ?? "",
		poste_bureau: Boolean(fiche.poste_bureau),
		statut_spirituel: Array.isArray(fiche.statut_spirituel) ? fiche.statut_spirituel : [],
		departements: Array.isArray(fiche.departements) ? fiche.departements : [],
		competences: Array.isArray(fiche.competences) ? fiche.competences : [],
		activites: Array.isArray(fiche.activites) ? fiche.activites : []
	} : null;
	async function avecPhoto(fiche) {
		const normalisee = mapper(fiche);
		if (!normalisee) return null;
		return {
			...normalisee,
			photo: normalisee.a_photo ? await chargerPhoto(normalisee.id) : null
		};
	}
	return {
		async init() {
			return local.init();
		},
		async listerMembres() {
			await migrerLocales();
			const fiches = await listerFiches();
			return Promise.all(fiches.map(avecPhoto));
		},
		async compterMembres() {
			return (await listerFiches()).length;
		},
		async obtenirMembre(id) {
			return lireFiche(id);
		},
		/**
		* Enregistre une nouvelle fiche côté serveur.
		* @param {Record<string, any>} brouillonNormalise
		*/
		async creerMembre(brouillonNormalise) {
			const { numero, code } = await creerFiche(brouillonNormalise, brouillonNormalise.photo ?? null);
			return {
				...brouillonNormalise,
				numero,
				code
			};
		},
		async modifierMembre(id, champs) {
			const { photo: _photo, ...reste } = champs ?? {};
			return avecPhoto(await modifierFiche(id, reste));
		},
		async supprimerMembre(id) {
			return supprimerFiche(id);
		},
		/** Réglages locaux : verrou, code de secours. */
		async lireReglages() {
			return local.lireReglages();
		},
		async ecrireReglages(patch) {
			return local.ecrireReglages(patch);
		},
		/** Export complet (fiches serveur + photos en data URL). */
		async exporterTout() {
			const brutes = await listerFiches();
			return construirePaquet({
				membres: await Promise.all(brutes.map(async (fiche) => ({
					...fiche,
					photo: fiche.photo ? await blobVersDataUrl(fiche.photo) : null
				}))),
				reglages: await local.lireReglages()
			});
		},
		/**
		* Restauration : chaque fiche du fichier est renvoyée au serveur.
		* Aucun écrasement de masse : les doublons de code sont conservés tels quels.
		* @param {{membres?: Record<string, any>[]}} paquet
		*/
		async importerTout(paquet) {
			const controle = validerPaquet(paquet);
			if (!controle.ok) throw new Error(controle.erreurs.join(" "));
			/** @type {Array<{code: string, [cle: string]: any}>} */
			const importes = await Promise.all((paquet.membres ?? []).map(async (fiche) => ({
				...fiche,
				code: String(fiche.code ?? ""),
				photo: fiche.photo ? await blobVersDataUrl(fiche.photo) : null
			})));
			let ajoutes = 0;
			let echecs = 0;
			const existants = new Set((await listerFiches()).map((fiche) => String(fiche.code ?? "")));
			for (const fiche of importes) {
				if (fiche.code && existants.has(fiche.code)) continue;
				try {
					const { photo, ...reste } = fiche;
					if ((await fetch("/api/inscription", {
						method: "POST",
						credentials: "same-origin",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							...reste,
							photo
						})
					})).ok) ajoutes += 1;
					else echecs += 1;
				} catch (_) {
					echecs += 1;
				}
			}
			return {
				mode: "fusionner",
				total: importes.length,
				ajoutes,
				misAJour: 0,
				conflits: echecs
			};
		},
		/** Brouillon local. */
		async sauverBrouillon(brouillon) {
			return local.sauverBrouillon(brouillon);
		},
		async chargerBrouillon() {
			return local.chargerBrouillon();
		},
		async effacerBrouillon() {
			return local.effacerBrouillon();
		},
		/**
		* Efface uniquement les données de CE navigateur (verrou, brouillon,
		* fiches locales migrées). Les fiches du serveur ne sont jamais touchées.
		*/
		async effacerTout() {
			return local.effacerTout();
		}
	};
}
// src/data/store.js
/**
* Point d'accès unique au stockage.
*
* Contrat (voir docs/superpowers/specs) :
*   init(), listerMembres(), obtenirMembre(id), creerMembre(brouillon),
*   modifierMembre(id, champs), supprimerMembre(id), compterMembres(),
*   lireReglages(), ecrireReglages(patch), exporterTout(),
*   importerTout(paquet, { mode }), sauverBrouillon(b), chargerBrouillon(),
*   effacerBrouillon()
*
* Aucune page n'importe IndexedDB ou Supabase directement : `main.js` crée
* l'adaptateur et l'injecte dans les pages.
*/
/**
* Sceau d'initialisation : renvoie le magasin tel quel.
* @template T
* @param {T} store
* @returns {T}
*/
function setStore(store) {
	return store;
}
// src/lib/verrou.js
/**
* Verrou d'accès responsable (mode atelier).
*
* C'est un verrou d'écran, pas un chiffrement : les données locales restent
* lisibles dans IndexedDB par quiconque ouvre les outils du navigateur.
* Le code n'est jamais stocké en clair : PBKDF2-SHA256, 150 000 itérations.
*/
var ITERATIONS = 15e4;
var LONGUEUR_CLE = 256;
var CLE_SESSION = "jconnect.acces";
var DUREE_SESSION = 9e5;
var versBase64 = (octets) => {
	const tableau = new Uint8Array(octets);
	let binaire = "";
	for (let i = 0; i < tableau.length; i += 32768) binaire += String.fromCharCode(...tableau.subarray(i, i + 32768));
	return btoa(binaire);
};
var depuisBase64 = (texte) => Uint8Array.from(atob(texte), (c) => c.charCodeAt(0));
/** Comparaison à temps constant (évite les fuites par timing). */
function egalConstant(a, b) {
	if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}
async function deriver(code, selBase64) {
	const matiere = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(code)), "PBKDF2", false, ["deriveBits"]);
	return versBase64(await crypto.subtle.deriveBits({
		name: "PBKDF2",
		salt: depuisBase64(selBase64),
		iterations: ITERATIONS,
		hash: "SHA-256"
	}, matiere, LONGUEUR_CLE));
}
/** Renvoie `{ hash, sel }` pour un nouveau code. */
async function definirCode(code) {
	const sel = versBase64(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)));
	return {
		hash: await deriver(code, sel),
		sel
	};
}
/** Vérifie un code contre un couple `{ hash, sel }`. */
async function verifierCode(code, hash, sel) {
	if (!hash || !sel) return false;
	try {
		return egalConstant(await deriver(code, sel), hash);
	} catch (_) {
		return false;
	}
}
/** Alphabet sans caractères ambigus : ni I, ni O, ni 0, ni 1. */
var ALPHABET_SECOURS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var LONGUEUR_SECOURS = 12;
/**
* Génère un code de secours du type `7K2M-9QX4-P3TD`.
* 256 est un multiple de 32 : le modulo ne crée aucun biais.
* @returns {string}
*/
function genererCodeSecours() {
	const octets = crypto.getRandomValues(new Uint8Array(LONGUEUR_SECOURS));
	let brut = "";
	for (const octet of octets) brut += ALPHABET_SECOURS[octet % 32];
	return `${brut.slice(0, 4)}-${brut.slice(4, 8)}-${brut.slice(8)}`;
}
/**
* Retire espaces et tirets, passe en majuscules.
* @param {string} saisie
* @returns {string}
*/
function normaliserCodeSecours(saisie) {
	return String(saisie ?? "").toUpperCase().replace(/[\s-]/g, "");
}
/**
* Vrai si la saisie correspond à un code de secours complet.
* @param {string} saisie
* @returns {boolean}
*/
function codeSecoursValide(saisie) {
	const normalise = normaliserCodeSecours(saisie);
	if (normalise.length !== LONGUEUR_SECOURS) return false;
	for (const caractere of normalise) if (!ALPHABET_SECOURS.includes(caractere)) return false;
	return true;
}
/**
* Renvoie `{ hash, sel }` pour un nouveau code de secours.
* @param {string} code
* @returns {Promise<{hash: string, sel: string}>}
*/
async function definirRecuperation(code) {
	const sel = versBase64(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)));
	return {
		hash: await deriver(normaliserCodeSecours(code), sel),
		sel
	};
}
/**
* Vérifie un code de secours contre son empreinte.
* @param {string} code
* @param {{hash?: string, sel?: string}|null|undefined} recuperation
* @returns {Promise<boolean>}
*/
async function verifierRecuperation(code, recuperation) {
	if (!recuperation?.hash || !recuperation?.sel) return false;
	if (!codeSecoursValide(code)) return false;
	try {
		return egalConstant(await deriver(normaliserCodeSecours(code), recuperation.sel), recuperation.hash);
	} catch (_) {
		return false;
	}
}
function debloquerSession() {
	try {
		sessionStorage.setItem(CLE_SESSION, String(Date.now()));
	} catch (_) {}
}
function toucherSession() {
	if (estDebloque()) debloquerSession();
}
function estDebloque() {
	try {
		const debut = Number(sessionStorage.getItem(CLE_SESSION));
		return Number.isFinite(debut) && debut > 0 && Date.now() - debut < DUREE_SESSION;
	} catch (_) {
		return false;
	}
}
function verrouillerSession() {
	try {
		sessionStorage.removeItem(CLE_SESSION);
	} catch (_) {}
}
// src/router.js
/**
* Routeur par ancre, sans dépendance.
* Routes exactes (`/admin`) ou paramétrées (`/admin/fiche/:id`).
*/
/** `decodeURIComponent` ne jette jamais. */
function decodeSur(valeur) {
	try {
		return decodeURIComponent(valeur);
	} catch (_) {
		return valeur;
	}
}
function demarrerRouteur({ racine, routes, nonTrouve = () => {}, avantChaqueRoute = null }) {
	const resoudre = () => {
		const chemin = ((location.hash.slice(1) || "/").split("?")[0] || "/").replace(/\/+$/, "") || "/";
		if (Object.hasOwn(routes, chemin) && typeof routes[chemin] === "function") return {
			route: routes[chemin],
			parametres: {}
		};
		const morceaux = chemin.split("/").filter(Boolean);
		for (const [motif, route] of Object.entries(routes)) {
			if (!motif.includes(":") || typeof route !== "function") continue;
			const parties = motif.split("/").filter(Boolean);
			if (parties.length !== morceaux.length) continue;
			const parametres = Object.create(null);
			if (parties.every((partie, index) => {
				if (partie.startsWith(":")) {
					parametres[partie.slice(1)] = decodeSur(morceaux[index]);
					return true;
				}
				return partie === morceaux[index];
			})) return {
				route,
				parametres
			};
		}
		return {
			route: nonTrouve,
			parametres: Object.create(null)
		};
	};
	const routeur = () => {
		const { route, parametres } = resoudre();
		avantChaqueRoute?.();
		racine.innerHTML = "";
		route({
			parametres,
			chemin: location.hash.slice(1) || "/"
		});
		window.scrollTo?.({
			top: 0,
			behavior: "smooth"
		});
	};
	routeur();
	window.addEventListener("hashchange", routeur);
	return function arreter() {
		window.removeEventListener("hashchange", routeur);
	};
}
function naviguer(chemin) {
	const cible = chemin.startsWith("/") ? chemin : `/${chemin}`;
	if (location.hash.slice(1) === cible) {
		window.dispatchEvent(new Event("hashchange"));
		return;
	}
	location.hash = cible;
}
/** Chemin sûr pour un segment d'URL (ex. id de fiche). */
function cheminSegment(valeur) {
	return encodeURIComponent(String(valeur ?? ""));
}
// src/ui/dom.js
/** Petits utilitaires DOM, sans framework. */
/** `href`/`src` sûr : pas de `javascript:`, `vbscript:`, `data:` non-image. */
function urlSure(valeur) {
	const v = valeur.trim().toLowerCase();
	if (v.startsWith("javascript:") || v.startsWith("vbscript:")) return false;
	if (v.startsWith("data:") && !/^data:image\/(png|jpe?g|webp|gif);/.test(v)) return false;
	return true;
}
/**
* @typedef {object} OptionsEl
* @property {string} [classe] Classes CSS appliquées à l'élément.
* @property {string|number} [texte] Contenu texte (échappé).
* @property {Record<string, any>} [attrs] Attributs et écouteurs `on*`.
* @property {(Node|string|number|null|undefined|false)[]} [enfants] Enfants.
*/
/**
* Crée un élément DOM à partir d'options déclaratives.
* @param {string} tag
* @param {OptionsEl} [options]
* @returns {HTMLElement & Record<string, any>}
*/
function el(tag, { classe, texte, attrs, enfants } = {}) {
	const noeud = document.createElement(tag);
	if (classe) noeud.className = classe;
	if (texte !== void 0 && texte !== null) noeud.textContent = String(texte);
	if (attrs) for (const [cle, valeur] of Object.entries(attrs)) {
		if (valeur === void 0 || valeur === null || valeur === false) continue;
		if (cle === "value") {
			noeud.value = valeur;
			continue;
		}
		if (cle.startsWith("on")) {
			if (typeof valeur === "function") noeud.addEventListener(cle.slice(2).toLowerCase(), valeur);
			continue;
		}
		const valeurChaine = valeur === true ? "" : String(valeur);
		if ((cle === "href" || cle === "src") && !urlSure(valeurChaine)) continue;
		noeud.setAttribute(cle, valeurChaine);
		if (cle === "target" && valeurChaine === "_blank") noeud.setAttribute("rel", "noopener noreferrer");
	}
	for (const enfant of enfants ?? []) {
		if (enfant === null || enfant === void 0 || enfant === false) continue;
		noeud.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)));
	}
	return noeud;
}
function vider(racine) {
	while (racine.firstChild) racine.removeChild(racine.firstChild);
}
function icone(nom, taille = 18) {
	const traits = {
		plus: "M12 5v14M5 12h14",
		fleche: "M5 12h14M13 6l6 6-6 6",
		retour: "M19 12H5M11 18l-6-6 6-6",
		recherche: "M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z",
		copier: "M9 9h10v10H9zM5 15V5h10",
		poubelle: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14",
		cadenas: "M6 11h12v9H6zM8 11V7a4 4 0 018 0v4",
		excel: "M4 4h16v16H4zM8 8l8 8M16 8l-8 8",
		telecharger: "M12 3v12M7 10l5 5 5-5M4 21h16",
		photo: "M4 5h16v14H4zM8 11a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM4 17l5-5 4 4 3-3 4 4",
		check: "M4 12l5 5L20 6",
		fermer: "M6 6l12 12M18 6L6 18"
	};
	const chemin = traits[nom] ?? traits.check;
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("width", String(taille));
	svg.setAttribute("height", String(taille));
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");
	const trait = document.createElementNS("http://www.w3.org/2000/svg", "path");
	trait.setAttribute("d", chemin);
	svg.append(trait);
	return svg;
}
function telecharger(donnees, nomFichier, type = "application/octet-stream") {
	const blob = donnees instanceof Blob ? donnees : new Blob([donnees], { type });
	const url = URL.createObjectURL(blob);
	const lien = document.createElement("a");
	lien.href = url;
	lien.download = nomFichier;
	document.body.append(lien);
	lien.click();
	lien.remove();
	setTimeout(() => URL.revokeObjectURL(url), 2e3);
}
async function copierTexte(texte) {
	try {
		await navigator.clipboard.writeText(texte);
		return true;
	} catch (_) {
		try {
			const zone = document.createElement("textarea");
			zone.value = texte;
			zone.setAttribute("readonly", "");
			zone.style.position = "fixed";
			zone.style.opacity = "0";
			document.body.append(zone);
			zone.select();
			const ok = document.execCommand("copy");
			zone.remove();
			return ok;
		} catch (_) {
			return false;
		}
	}
}
/**
* @typedef {object} OptionsModale
* @property {string} titre
* @property {string} [description]
* @property {Node} [corps]
* @property {(fermer: () => void) => Node[]} [actions]
*/
/**
* Ouvre une modale centrée. `actions` reçoit une fonction `fermer`.
* @param {OptionsModale} options
* @returns {() => void} fermeture
*/
function ouvrirModale({ titre, description, corps, actions }) {
	const contenu = el("div", {
		classe: "modale",
		attrs: {
			role: "dialog",
			"aria-modal": "true"
		}
	});
	const fermer = () => voile.remove();
	contenu.append(el("h3", { texte: titre }), description ? el("p", { texte: description }) : null);
	if (corps) contenu.append(corps);
	const barre = el("div", { classe: "modale__actions" });
	for (const action of actions?.(fermer) ?? []) barre.append(action);
	contenu.append(barre);
	const voile = el("div", {
		classe: "voile",
		attrs: {
			onclick: (evenement) => {
				if (evenement.target === voile) fermer();
			},
			onkeydown: (evenement) => {
				if (evenement.key === "Escape") fermer();
			}
		},
		enfants: [contenu]
	});
	document.body.append(voile);
	contenu.querySelector("input, button, select, textarea")?.focus();
	return fermer;
}
function alerte(niveau, texte) {
	const classes = {
		info: "alerte alerte--info",
		succes: "alerte alerte--succes",
		erreur: "alerte alerte--erreur",
		attention: "alerte alerte--attention"
	};
	return el("div", {
		classe: classes[niveau] ?? classes.info,
		attrs: { role: niveau === "erreur" ? "alert" : "status" },
		texte
	});
}
// src/ui/champ.js
/**
* @typedef {object} OptionsChamp
* @property {string} label
* @property {string} nom
* @property {string} [type] text, tel, number, password, date, select, textarea.
* @property {string|number|null} [valeur]
* @property {boolean} [requis]
* @property {string} [aide]
* @property {string} [erreur]
* @property {string} [placeholder]
* @property {(string|{valeur: string, libelle: string})[]} [options]
* @property {number} [rows]
* @property {(valeur: string) => void} [onInput]
* @property {(valeur: string) => void} [onChange]
* @property {string} [autocomplete]
* @property {string} [inputmode]
* @property {string|number} [min]
* @property {string|number} [max]
* @property {string[]} [suggestions]
* @property {string} [id]
*/
/**
* Champ étiqueté avec aide et message d'erreur.
* @param {OptionsChamp} options
* @returns {HTMLElement & Record<string, any>}
*/
function champ({ label, nom, type = "text", valeur = "", requis = false, aide, erreur, placeholder, options, rows, onInput, onChange, autocomplete, inputmode, min, max, suggestions, id }) {
	const idChamp = id ?? `champ-${nom}`;
	const idErreur = `${idChamp}-erreur`;
	const idAide = `${idChamp}-aide`;
	let controle;
	if (type === "select") {
		controle = el("select", { attrs: {
			id: idChamp,
			name: nom,
			"aria-invalid": erreur ? "true" : null,
			"aria-describedby": erreur ? idErreur : aide ? idAide : null
		} });
		controle.append(el("option", {
			texte: "— Choisir —",
			attrs: { value: "" }
		}));
		for (const option of options ?? []) {
			const valeurOption = typeof option === "string" ? option : option.valeur;
			const libelleOption = typeof option === "string" ? option : option.libelle;
			controle.append(el("option", {
				texte: libelleOption,
				attrs: { value: valeurOption }
			}));
		}
		controle.value = valeur ?? "";
		controle.addEventListener("change", () => onChange?.(controle.value));
	} else if (type === "textarea") {
		controle = el("textarea", { attrs: {
			id: idChamp,
			name: nom,
			rows: rows ?? 4,
			placeholder,
			autocomplete,
			"aria-invalid": erreur ? "true" : null,
			"aria-describedby": erreur ? idErreur : aide ? idAide : null
		} });
		controle.value = valeur ?? "";
		controle.addEventListener("input", () => onInput?.(controle.value));
	} else {
		controle = el("input", { attrs: {
			id: idChamp,
			name: nom,
			type,
			placeholder,
			autocomplete,
			inputmode,
			min,
			max,
			value: valeur ?? "",
			"aria-invalid": erreur ? "true" : null,
			"aria-describedby": erreur ? idErreur : aide ? idAide : null,
			list: suggestions ? `${idChamp}-liste` : null
		} });
		controle.value = valeur ?? "";
		controle.addEventListener("input", () => onInput?.(controle.value));
		controle.addEventListener("change", () => onChange?.(controle.value));
	}
	const enfants = [el("label", {
		classe: "champ__label",
		attrs: { for: idChamp },
		enfants: [label, requis ? el("span", {
			classe: "champ__requis",
			texte: "*",
			attrs: { "aria-hidden": "true" }
		}) : null]
	}), controle];
	if (aide) enfants.push(el("p", {
		classe: "champ__aide",
		texte: aide,
		attrs: { id: idAide }
	}));
	if (erreur) enfants.push(el("p", {
		classe: "champ__erreur",
		texte: erreur,
		attrs: { id: idErreur }
	}));
	const enveloppe = el("div", {
		classe: `champ${erreur ? " champ--erreur" : ""}`,
		enfants
	});
	if (suggestions?.length) {
		const liste = el("datalist", { attrs: { id: `${idChamp}-liste` } });
		for (const suggestion of suggestions) liste.append(el("option", { attrs: { value: suggestion } }));
		enveloppe.append(liste);
	}
	enveloppe.controle = controle;
	return enveloppe;
}
// src/ui/choix.js
/**
* @typedef {object} OptionsGroupeChoix
* @property {string} label
* @property {string} nom
* @property {{valeur: string, libelle: string, aide?: string}[]} [options]
* @property {boolean} [multiple]
* @property {string|string[]} [valeur]
* @property {string} [erreur]
* @property {string|null} [exclusive]
* @property {boolean} [deuxColonnes]
* @property {boolean} [requis]
* @property {(valeur: string|string[]) => void} [onChange]
*/
/**
* Groupe de radios ou de cases à cocher.
* `valeur` : chaîne pour un choix unique, tableau pour un choix multiple.
* `exclusive` : valeur qui exclut toutes les autres (ex. « aucun »).
* @param {OptionsGroupeChoix} options
* @returns {HTMLElement}
*/
function groupeChoix({ label, nom, options = [], multiple = false, valeur, erreur, exclusive = null, deuxColonnes = false, requis = true, onChange }) {
	const idErreur = `groupe-${nom}-erreur`;
	const estCoche = (v) => multiple ? Array.isArray(valeur) ? valeur.includes(v) : false : valeur === v;
	const conteneur = el("div", { classe: `groupe__options${deuxColonnes ? " groupe__options--deux" : ""}` });
	const entrees = [];
	for (const option of options) {
		const idOption = `choix-${nom}-${option.valeur}`;
		const entree = el("input", { attrs: {
			id: idOption,
			type: multiple ? "checkbox" : "radio",
			name: nom,
			value: option.valeur,
			checked: estCoche(option.valeur)
		} });
		entree.checked = estCoche(option.valeur);
		entrees.push(entree);
		const bloc = el("label", {
			classe: `option${estCoche(option.valeur) ? " option--coche" : ""}`,
			attrs: { for: idOption },
			enfants: [entree, el("span", {
				classe: "option__texte",
				enfants: [el("span", { texte: option.libelle }), option.aide ? el("small", { texte: option.aide }) : null]
			})]
		});
		entree.addEventListener("change", () => {
			if (!multiple) {
				onChange?.(option.valeur);
				return;
			}
			if (exclusive) {
				if (option.valeur === exclusive && entree.checked) {
					for (const autre of entrees) if (autre !== entree) autre.checked = false;
				} else if (entree.checked) {
					const entreeExclusive = entrees.find((autre) => autre.value === exclusive);
					if (entreeExclusive) entreeExclusive.checked = false;
				}
			}
			for (const autre of entrees) autre.closest(".option")?.classList.toggle("option--coche", autre.checked);
			onChange?.(entrees.filter((autre) => autre.checked).map((autre) => autre.value));
		});
		conteneur.append(bloc);
	}
	return el("fieldset", {
		classe: "groupe",
		attrs: {
			"aria-invalid": erreur ? "true" : null,
			"aria-describedby": erreur ? idErreur : null
		},
		enfants: [
			el("legend", {
				classe: "groupe__legende",
				enfants: [label, requis ? el("span", {
					classe: "champ__requis",
					texte: "*",
					attrs: { "aria-hidden": "true" }
				}) : null]
			}),
			conteneur,
			erreur ? el("p", {
				classe: "champ__erreur",
				texte: erreur,
				attrs: { id: idErreur }
			}) : null
		]
	});
}
// src/ui/coquille.js
function entete({ actions = [] } = {}) {
	return el("header", {
		classe: "app-entete",
		enfants: [el("div", {
			classe: "app-entete__inner",
			enfants: [el("a", {
				classe: "app-marque",
				attrs: { href: "#/" },
				enfants: [el("img", { attrs: {
					src: "/logo.png",
					alt: "",
					width: "36",
					height: "36"
				} }), el("span", { enfants: [el("strong", { texte: "J-Connect" }), el("span", { texte: "JADCI Béthel · Famille Horeb" })] })]
			}), el("div", {
				classe: "app-entete__actions",
				enfants: actions
			})]
		})]
	});
}
function pied() {
	return el("footer", {
		classe: "pied",
		enfants: [el("p", { enfants: ["J-Connect — recensement de la jeunesse de la Famille Horeb. ", el("a", {
			texte: "Espace responsable",
			attrs: { href: "#/admin" }
		})] })]
	});
}
function monterCoquille({ racine, actions = [], enfants = [], etroit = false }) {
	const principal = el("main", {
		classe: `conteneur${etroit ? " conteneur--etroit" : ""}`,
		enfants
	});
	racine.append(entete({ actions }), principal, pied());
	return principal;
}
/**
* @param {{surVerrouiller?: () => void}} [options]
* @returns {HTMLElement[]}
*/
function actionsAdmin({ surVerrouiller } = {}) {
	return [
		el("a", {
			classe: "btn btn--fantome btn--petit",
			attrs: { href: "#/admin" },
			enfants: [icone("retour", 15), "Annuaire"]
		}),
		el("a", {
			classe: "btn btn--fantome btn--petit",
			attrs: { href: "#/admin/reglages" },
			texte: "Réglages"
		}),
		el("button", {
			classe: "btn btn--secondaire btn--petit",
			attrs: {
				type: "button",
				onclick: async () => {
					await fermerSession().catch(() => {});
					verrouillerSession();
					surVerrouiller?.();
					naviguer("/admin");
				}
			},
			enfants: [icone("cadenas", 15), "Verrouiller"]
		})
	];
}
// src/pages/admin-fiche.js
var dateLisible = (iso) => {
	if (!iso) return "—";
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("fr-FR", {
		dateStyle: "medium",
		timeStyle: "short"
	});
};
function donnee(label, valeur) {
	return el("div", {
		classe: "donnee",
		enfants: [el("dt", { texte: label }), el("dd", { texte: valeur || "—" })]
	});
}
var PRESENCE_BADGE = {
	resident: ["badge badge--vert", "Réside à Bouaké"],
	absent: ["badge badge--orange", "Absent temporairement"],
	demenage: ["badge badge--bleu", "Déménagé"]
};
function badgePresence(membre) {
	const cle = typeof membre.presence_bouake === "string" ? membre.presence_bouake : "";
	const [classe, texte] = Object.hasOwn(PRESENCE_BADGE, cle) ? PRESENCE_BADGE[cle] : ["badge badge--bleu", "—"];
	return el("span", {
		classe,
		texte
	});
}
function monterAdminFiche({ racine, store, id }) {
	let membre = null;
	let chargement = true;
	let erreur = null;
	let edition = null;
	let message = null;
	async function charger() {
		chargement = true;
		rendre();
		try {
			membre = await store.obtenirMembre(id);
			if (!membre) erreur = "Cette fiche n’existe plus.";
		} catch (_) {
			erreur = "Impossible de lire cette fiche.";
		}
		chargement = false;
		rendre();
	}
	function enteteFiche() {
		const nomComplet = `${membre.prenoms ?? ""} ${membre.nom ?? ""}`.trim() || "Fiche sans nom";
		let photo;
		if (membre.photo) {
			const url = URL.createObjectURL(membre.photo);
			photo = el("img", {
				classe: "fiche-entete__photo",
				attrs: {
					src: url,
					alt: ""
				}
			});
			photo.addEventListener("load", () => URL.revokeObjectURL(url));
		} else photo = el("div", {
			classe: "fiche-entete__photo",
			attrs: { style: "display:grid;place-items:center;font-size:1.6rem;font-weight:700;color:var(--color-vert)" },
			texte: nomComplet.slice(0, 1).toUpperCase()
		});
		return el("div", {
			classe: "fiche-entete",
			enfants: [
				photo,
				el("div", {
					attrs: { style: "flex:1 1 12rem" },
					enfants: [el("h1", {
						attrs: { style: "font-size:1.5rem;margin:0" },
						texte: nomComplet
					}), el("div", {
						classe: "ligne",
						attrs: { style: "margin-top:0.35rem" },
						enfants: [el("span", {
							classe: "fiche-code",
							texte: membre.code ?? "—"
						}), badgePresence(membre)]
					})]
				}),
				el("div", {
					classe: "ligne",
					enfants: [
						el("button", {
							classe: "btn btn--secondaire btn--petit",
							attrs: {
								type: "button",
								onclick: () => naviguer("/admin")
							},
							enfants: [icone("retour", 15), "Annuaire"]
						}),
						el("button", {
							classe: "btn btn--petit",
							attrs: {
								type: "button",
								onclick: () => {
									edition = { ...membre };
									rendre();
								}
							},
							texte: "Modifier"
						}),
						el("button", {
							classe: "btn btn--danger btn--petit",
							attrs: {
								type: "button",
								onclick: demanderSuppression
							},
							enfants: [icone("poubelle", 15), "Supprimer"]
						})
					]
				})
			]
		});
	}
	function vueLecture() {
		const statut = (membre.statut_spirituel ?? []).map((v) => libelle(STATUTS_SPIRITUELS, v)).join(", ");
		const departements = (membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)).join(", ");
		const competences = (membre.competences ?? []).map((v) => libelle(COMPETENCES, v)).join(", ");
		const activites = (membre.activites ?? []).map((v) => libelle(ACTIVITES, v)).join(", ");
		const anniversaire = membre.anniversaire_jour && membre.anniversaire_mois ? formaterAnniversaire(membre.anniversaire_jour, membre.anniversaire_mois) : "—";
		return [
			el("section", {
				classe: "carte",
				enfants: [el("h2", {
					classe: "section-titre",
					texte: "Identité"
				}), el("dl", {
					classe: "donnees",
					enfants: [
						donnee("Nom", membre.nom),
						donnee("Prénoms", membre.prenoms),
						donnee("Sexe", libelle(SEXES, membre.sexe)),
						donnee("Tranche d’âge", libelle(TRANCHES_AGE, membre.tranche_age)),
						donnee("Anniversaire", anniversaire),
						donnee("Quartier", membre.quartier),
						donnee("WhatsApp", formaterTelephone(membre.whatsapp)),
						donnee("Deuxième numéro", formaterTelephone(membre.telephone_secondaire))
					]
				})]
			}),
			el("section", {
				classe: "carte",
				enfants: [el("h2", {
					classe: "section-titre",
					texte: "Présence à Bouaké"
				}), el("dl", {
					classe: "donnees",
					enfants: [
						donnee("Présence", libelle(PRESENCES, membre.presence_bouake)),
						donnee("Précision", membre.presence_precision),
						donnee("Raison", libelle(RAISONS, membre.raison_presence)),
						donnee("Précision", membre.raison_precision),
						donnee("Situation matrimoniale", libelle(SITUATIONS_MATRIMONIALES, membre.situation_matrimoniale))
					]
				})]
			}),
			el("section", {
				classe: "carte",
				enfants: [el("h2", {
					classe: "section-titre",
					texte: "Vie chrétienne"
				}), el("dl", {
					classe: "donnees",
					enfants: [
						donnee("Ancienneté", libelle(ANCIENNETES, membre.anciennete)),
						donnee("Statut spirituel", statut),
						donnee("Département(s)", departements),
						donnee("Poste au bureau", membre.poste_bureau ? membre.poste_bureau_precision || "Oui" : "Non")
					]
				})]
			}),
			el("section", {
				classe: "carte",
				enfants: [el("h2", {
					classe: "section-titre",
					texte: "Études et compétences"
				}), el("dl", {
					classe: "donnees",
					enfants: [
						donnee("Situation professionnelle", libelle(SITUATIONS_PRO, membre.situation_pro)),
						donnee("Niveau d’études", libelle(NIVEAUX_ETUDES, membre.niveau_etudes)),
						donnee("Filière", membre.filiere),
						donnee("Établissement", membre.etablissement),
						donnee("Compétences", competences),
						donnee("Précision", membre.competence_autre)
					]
				})]
			}),
			el("section", {
				classe: "carte",
				enfants: [
					el("h2", {
						classe: "section-titre",
						texte: "Participation"
					}),
					el("dl", {
						classe: "donnees",
						enfants: [
							donnee("Fréquence", libelle(FREQUENCES, membre.frequence)),
							donnee("Activités souhaitées", activites),
							donnee("Précision", membre.activite_autre)
						]
					}),
					el("div", {
						attrs: { style: "margin-top:1rem" },
						enfants: [el("p", {
							classe: "muet petit",
							texte: "Suggestion ou sujet de prière"
						}), el("p", {
							attrs: { style: "white-space:pre-wrap;margin-top:0.25rem" },
							texte: membre.suggestion || "—"
						})]
					})
				]
			}),
			el("section", {
				classe: "carte",
				enfants: [el("h2", {
					classe: "section-titre",
					texte: "Traçabilité"
				}), el("dl", {
					classe: "donnees",
					enfants: [
						donnee("Consentement", membre.consentement ? `Oui — ${dateLisible(membre.consentement_le)}` : "Non"),
						donnee("Version du texte", membre.consentement_version),
						donnee("Créée le", dateLisible(membre.cree_le)),
						donnee("Modifiée le", dateLisible(membre.maj_le))
					]
				})]
			})
		];
	}
	function vueEdition() {
		const bloc = (nom, valeur) => {
			edition[nom] = valeur;
		};
		return [el("section", {
			classe: "carte",
			enfants: [
				el("h2", {
					classe: "section-titre",
					texte: "Modifier la fiche"
				}),
				el("div", {
					classe: "grille grille--2",
					enfants: [
						champ({
							label: "Nom",
							nom: "nom",
							valeur: edition.nom,
							requis: true,
							onInput: (v) => bloc("nom", v)
						}),
						champ({
							label: "Prénoms",
							nom: "prenoms",
							valeur: edition.prenoms,
							requis: true,
							onInput: (v) => bloc("prenoms", v)
						}),
						champ({
							label: "Sexe",
							nom: "sexe",
							type: "select",
							options: SEXES,
							valeur: edition.sexe,
							onChange: (v) => bloc("sexe", v)
						}),
						champ({
							label: "Tranche d’âge",
							nom: "tranche_age",
							type: "select",
							options: TRANCHES_AGE,
							valeur: edition.tranche_age,
							onChange: (v) => bloc("tranche_age", v)
						}),
						champ({
							label: "Quartier",
							nom: "quartier",
							valeur: edition.quartier,
							suggestions: QUARTIERS_SUGGERES,
							onInput: (v) => bloc("quartier", v)
						}),
						champ({
							label: "WhatsApp",
							nom: "whatsapp",
							type: "tel",
							valeur: edition.whatsapp,
							onInput: (v) => bloc("whatsapp", v)
						}),
						champ({
							label: "Deuxième numéro",
							nom: "telephone_secondaire",
							type: "tel",
							valeur: edition.telephone_secondaire,
							onInput: (v) => bloc("telephone_secondaire", v)
						}),
						champ({
							label: "Anniversaire (jour)",
							nom: "anniversaire_jour",
							type: "number",
							min: "1",
							max: "31",
							valeur: edition.anniversaire_jour ?? "",
							onInput: (v) => bloc("anniversaire_jour", v)
						}),
						champ({
							label: "Anniversaire (mois)",
							nom: "anniversaire_mois",
							type: "number",
							min: "1",
							max: "12",
							valeur: edition.anniversaire_mois ?? "",
							onInput: (v) => bloc("anniversaire_mois", v)
						}),
						champ({
							label: "Présence à Bouaké",
							nom: "presence_bouake",
							type: "select",
							options: PRESENCES,
							valeur: edition.presence_bouake,
							onChange: (v) => bloc("presence_bouake", v)
						}),
						champ({
							label: "Précision présence",
							nom: "presence_precision",
							valeur: edition.presence_precision,
							onInput: (v) => bloc("presence_precision", v)
						}),
						champ({
							label: "Raison de présence",
							nom: "raison_presence",
							type: "select",
							options: RAISONS,
							valeur: edition.raison_presence,
							onChange: (v) => bloc("raison_presence", v)
						}),
						champ({
							label: "Précision raison",
							nom: "raison_precision",
							valeur: edition.raison_precision,
							onInput: (v) => bloc("raison_precision", v)
						}),
						champ({
							label: "Situation matrimoniale",
							nom: "situation_matrimoniale",
							type: "select",
							options: SITUATIONS_MATRIMONIALES,
							valeur: edition.situation_matrimoniale,
							onChange: (v) => bloc("situation_matrimoniale", v)
						}),
						champ({
							label: "Ancienneté",
							nom: "anciennete",
							type: "select",
							options: ANCIENNETES,
							valeur: edition.anciennete,
							onChange: (v) => bloc("anciennete", v)
						}),
						champ({
							label: "Situation professionnelle",
							nom: "situation_pro",
							type: "select",
							options: SITUATIONS_PRO,
							valeur: edition.situation_pro,
							onChange: (v) => bloc("situation_pro", v)
						}),
						champ({
							label: "Niveau d’études",
							nom: "niveau_etudes",
							type: "select",
							options: NIVEAUX_ETUDES,
							valeur: edition.niveau_etudes,
							onChange: (v) => bloc("niveau_etudes", v)
						}),
						champ({
							label: "Filière",
							nom: "filiere",
							valeur: edition.filiere,
							onInput: (v) => bloc("filiere", v)
						}),
						champ({
							label: "Établissement",
							nom: "etablissement",
							valeur: edition.etablissement,
							onInput: (v) => bloc("etablissement", v)
						}),
						champ({
							label: "Fréquence",
							nom: "frequence",
							type: "select",
							options: FREQUENCES,
							valeur: edition.frequence,
							onChange: (v) => bloc("frequence", v)
						})
					]
				}),
				el("div", {
					attrs: { style: "margin-top:1rem" },
					enfants: [
						groupeChoix({
							label: "Statut spirituel",
							nom: "statut_spirituel",
							options: STATUTS_SPIRITUELS,
							multiple: true,
							valeur: edition.statut_spirituel,
							onChange: (v) => bloc("statut_spirituel", v)
						}),
						groupeChoix({
							label: "Département(s)",
							nom: "departements",
							options: DEPARTEMENTS,
							multiple: true,
							exclusive: "aucun",
							valeur: edition.departements,
							onChange: (v) => bloc("departements", v)
						}),
						groupeChoix({
							label: "Poste au bureau",
							nom: "poste_bureau",
							options: [{
								valeur: "non",
								libelle: "Non"
							}, {
								valeur: "oui",
								libelle: "Oui"
							}],
							valeur: edition.poste_bureau ? "oui" : "non",
							onChange: (v) => bloc("poste_bureau", v === "oui")
						}),
						champ({
							label: "Précision du poste",
							nom: "poste_bureau_precision",
							valeur: edition.poste_bureau_precision,
							onInput: (v) => bloc("poste_bureau_precision", v)
						}),
						groupeChoix({
							label: "Compétences",
							nom: "competences",
							options: COMPETENCES,
							multiple: true,
							requis: false,
							valeur: edition.competences,
							onChange: (v) => bloc("competences", v)
						}),
						champ({
							label: "Précision compétence",
							nom: "competence_autre",
							valeur: edition.competence_autre,
							onInput: (v) => bloc("competence_autre", v)
						}),
						groupeChoix({
							label: "Activités souhaitées",
							nom: "activites",
							options: ACTIVITES,
							multiple: true,
							requis: false,
							valeur: edition.activites,
							onChange: (v) => bloc("activites", v)
						}),
						champ({
							label: "Précision activité",
							nom: "activite_autre",
							valeur: edition.activite_autre,
							onInput: (v) => bloc("activite_autre", v)
						}),
						champ({
							label: "Suggestion ou sujet de prière",
							nom: "suggestion",
							type: "textarea",
							valeur: edition.suggestion,
							onInput: (v) => bloc("suggestion", v)
						})
					]
				}),
				el("div", {
					classe: "ligne ligne--droite",
					attrs: { style: "margin-top:1.2rem" },
					enfants: [el("button", {
						classe: "btn btn--secondaire",
						attrs: {
							type: "button",
							onclick: () => {
								edition = null;
								message = null;
								rendre();
							}
						},
						texte: "Annuler"
					}), el("button", {
						classe: "btn",
						attrs: {
							type: "button",
							onclick: enregistrer
						},
						texte: "Enregistrer"
					})]
				})
			]
		})];
	}
	async function enregistrer() {
		try {
			const resultat = valider(edition);
			if (!resultat.valide) {
				message = {
					niveau: "erreur",
					texte: Object.values(resultat.erreurs).slice(0, 3).join(" ")
				};
				rendre();
				return;
			}
			await store.modifierMembre(membre.id, normaliser(edition));
			membre = await store.obtenirMembre(membre.id);
			edition = null;
			message = {
				niveau: "succes",
				texte: "Fiche enregistrée."
			};
			rendre();
		} catch (_) {
			message = {
				niveau: "erreur",
				texte: "Enregistrement impossible. Réessaie."
			};
			rendre();
		}
	}
	function demanderSuppression() {
		let saisie = "";
		const bloc = champ({
			label: `Tape ${membre.code} pour confirmer`,
			nom: "confirmation-suppression",
			valeur: "",
			placeholder: membre.code,
			onInput: (valeur) => {
				saisie = valeur.trim();
				confirmer.disabled = saisie !== membre.code;
			}
		});
		const annuler = el("button", {
			classe: "btn btn--secondaire",
			texte: "Annuler",
			attrs: {
				type: "button",
				onclick: () => fermer()
			}
		});
		const confirmer = el("button", {
			classe: "btn btn--danger",
			texte: "Supprimer définitivement",
			attrs: {
				type: "button",
				disabled: true,
				onclick: async () => {
					try {
						await store.supprimerMembre(membre.id);
						fermer();
						naviguer("/admin");
					} catch (_) {
						fermer();
						message = {
							niveau: "erreur",
							texte: "Suppression impossible. Réessaie."
						};
						rendre();
					}
				}
			}
		});
		let fermer = () => {};
		fermer = ouvrirModale({
			titre: "Supprimer cette fiche ?",
			description: "Cette action efface la fiche et sa photo. Elle est irréversible.",
			corps: bloc,
			actions: () => [annuler, confirmer]
		});
	}
	function rendre() {
		vider(racine);
		if (chargement) {
			monterCoquille({
				racine,
				enfants: [el("p", {
					classe: "muet",
					texte: "Chargement de la fiche…"
				})]
			});
			return;
		}
		if (erreur || !membre) {
			monterCoquille({
				racine,
				etroit: true,
				enfants: [el("div", {
					classe: "carte etat-vide",
					enfants: [el("strong", { texte: erreur ?? "Fiche introuvable" }), el("a", {
						classe: "btn",
						texte: "Retour à l’annuaire",
						attrs: { href: "#/admin" }
					})]
				})]
			});
			return;
		}
		const corps = [
			message ? el("div", {
				classe: `alerte alerte--${message.niveau}`,
				texte: message.texte
			}) : null,
			enteteFiche(),
			...edition ? vueEdition() : vueLecture()
		];
		monterCoquille({
			racine,
			actions: actionsAdmin({ surVerrouiller: () => naviguer("/admin") }),
			enfants: corps.filter(Boolean)
		});
	}
	charger();
}
// src/lib/recherche.js
var COLLATEUR = new Intl.Collator("fr", {
	sensitivity: "base",
	numeric: true
});
/**
* Minuscules, sans accent, sans ponctuation, espaces réduits.
* @param {string} texte
*/
function normaliserTexte(texte) {
	return String(texte ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
}
/** Le texte cherché apparaît-il dans l'un des champs interrogeables ? */
/** @param {Record<string, any>} membre @param {string} requete */
function correspond(membre, requete) {
	if (!requete) return true;
	return [
		membre.nom,
		membre.prenoms,
		membre.code,
		membre.quartier,
		membre.filiere,
		membre.etablissement,
		membre.whatsapp,
		membre.telephone_secondaire,
		...(membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)),
		...membre.departements ?? []
	].some((champ) => normaliserTexte(champ).includes(requete));
}
/**
* Filtre la liste. Chaque critère absent (null / '') n'est pas appliqué.
* @param {Record<string, any>[]} membres
* @param {{recherche?: string, departement?: string|null, presence?: string|null, sexe?: string|null, situationPro?: string|null}} criteres
*/
function filtrer(membres, criteres = {}) {
	const recherche = normaliserTexte(criteres.recherche ?? "");
	const { departement = null, presence = null, sexe = null, situationPro = null } = criteres;
	return membres.filter((membre) => {
		if (!correspond(membre, recherche)) return false;
		if (departement && !(membre.departements ?? []).includes(departement)) return false;
		if (presence && membre.presence_bouake !== presence) return false;
		if (sexe && membre.sexe !== sexe) return false;
		if (situationPro && membre.situation_pro !== situationPro) return false;
		return true;
	});
}
/**
* Renvoie une copie triée : par numéro, ou alphabétiquement par nom puis prénom.
* @param {Record<string, any>[]} membres
* @param {string} [tri]
*/
function trier(membres, tri = "numero") {
	const copie = [...membres];
	if (tri === "alpha") return copie.sort((a, b) => COLLATEUR.compare(a.nom ?? "", b.nom ?? "") || COLLATEUR.compare(a.prenoms ?? "", b.prenoms ?? ""));
	return copie.sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
}
// \0vite/preload-helper.js
var scriptRel = "modulepreload";
var assetsURL = function(dep) {
	return "/" + dep;
};
var seen = {};
var failedCssLinks = {};
var isCssPreloadUrl = function isCssPreloadUrl(url) {
	return url.pathname.endsWith(".css");
};
var preloadOnce = function preloadOnce(seen, href, preload) {
	if (href in seen) return seen[href];
	const promise = preload();
	if (!promise) {
		seen[href] = void 0;
		return;
	}
	const preloadPromise = promise.then(() => {
		seen[href] = void 0;
	}, (err) => {
		delete seen[href];
		throw err;
	});
	seen[href] = preloadPromise;
	return preloadPromise;
};
var __vitePreload = function preload(baseModule, deps, importerUrl) {
	let promise = Promise.resolve();
	if (deps && deps.length > 0) {
		let preloadedHrefs;
		const cspNonceMeta = document.querySelector("meta[property=csp-nonce]");
		const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
		function allSettled(promises) {
			return Promise.all(promises.map((p) => Promise.resolve(p).then((value) => ({
				status: "fulfilled",
				value
			}), (reason) => ({
				status: "rejected",
				reason
			}))));
		}
		function importMetaResolve(specifier) {
			if (import.meta.resolve) return new URL(import.meta.resolve(specifier));
			return new URL(
				specifier,
				/** #__KEEP__ */
				import.meta.url
			);
		}
		promise = allSettled(deps.map((depString) => {
			depString = assetsURL(depString, importerUrl);
			const dep = importMetaResolve(depString);
			const isCss = isCssPreloadUrl(dep);
			return preloadOnce(seen, dep.href, () => {
				if (preloadedHrefs === void 0) {
					preloadedHrefs = {
						all: /* @__PURE__ */ new Set(),
						styles: /* @__PURE__ */ new Set()
					};
					const links = document.getElementsByTagName("link");
					for (let i = links.length - 1; i >= 0; i--) {
						const link = links[i];
						preloadedHrefs.all.add(link.href);
						if (link.rel === "stylesheet") preloadedHrefs.styles.add(link.href);
					}
				}
				const preloadedHrefSet = isCss ? preloadedHrefs.styles : preloadedHrefs.all;
				const failedCssLink = isCss ? failedCssLinks[dep.href] : void 0;
				if (!failedCssLink && preloadedHrefSet.has(dep.href)) return;
				const link = document.createElement("link");
				link.rel = isCss ? "stylesheet" : scriptRel;
				if (!isCss) link.as = "script";
				link.crossOrigin = "";
				link.href = dep.href;
				if (cspNonce) link.setAttribute("nonce", cspNonce);
				if (failedCssLink) delete failedCssLinks[dep.href];
				if (failedCssLink?.isConnected) failedCssLink.replaceWith(link);
				else document.head.appendChild(link);
				if (isCss) return new Promise((res, rej) => {
					const handleSettle = (e) => {
						link.removeEventListener("load", handleSettle);
						link.removeEventListener("error", handleSettle);
						if (e.type === "error") {
							failedCssLinks[dep.href] = link;
							rej(/* @__PURE__ */ new Error(`Unable to preload CSS for ${dep}`));
						} else res(e);
					};
					link.addEventListener("load", handleSettle);
					link.addEventListener("error", handleSettle);
				});
			});
		}).filter((p) => p !== void 0));
	}
	function handlePreloadError(err) {
		const e = new Event("vite:preloadError", { cancelable: true });
		e.payload = err;
		window.dispatchEvent(e);
		if (!e.defaultPrevented) throw err;
	}
	return promise.then((res) => {
		for (const item of res || []) {
			if (item.status !== "rejected") continue;
			handlePreloadError(item.reason);
		}
		return baseModule().catch(handlePreloadError);
	});
};
// src/pages/admin-liste.js
var etat = {
	recherche: "",
	tri: "numero",
	departement: "",
	presence: "",
	sexe: "",
	situationPro: ""
};
var ETIQUETTES_PRESENCE = {
	resident: "Réside",
	absent: "Absent",
	demenage: "Déménagé"
};
var etiquettePresence = (m) => Object.hasOwn(ETIQUETTES_PRESENCE, typeof m.presence_bouake === "string" ? m.presence_bouake : "") ? ETIQUETTES_PRESENCE[m.presence_bouake] : null;
function initiales(membre) {
	return `${membre.prenoms?.[0] ?? ""}${membre.nom?.[0] ?? ""}`.toUpperCase() || "?";
}
function vignette(membre, classe = "avatar") {
	if (!membre.photo) return el("div", {
		classe,
		attrs: { style: "display:grid;place-items:center;font-size:0.72rem;font-weight:700;color:var(--color-vert)" },
		texte: initiales(membre)
	});
	const url = URL.createObjectURL(membre.photo);
	const image = el("img", {
		classe,
		attrs: {
			src: url,
			alt: ""
		}
	});
	image.addEventListener("load", () => URL.revokeObjectURL(url));
	return image;
}
function compter(liste, predicat) {
	return liste.filter(predicat).length;
}
function monterAdminListe({ racine, store }) {
	let membres = [];
	let chargement = true;
	let erreur = null;
	let statutExport = "";
	let minuteur = null;
	const zoneStats = el("div", { classe: "grille grille--stats" });
	const zoneResultats = el("div");
	const zoneCompteur = el("p", {
		classe: "muet petit",
		attrs: { "aria-live": "polite" }
	});
	function criteres() {
		return {
			recherche: etat.recherche,
			departement: etat.departement || null,
			presence: etat.presence || null,
			sexe: etat.sexe || null,
			situationPro: etat.situationPro || null
		};
	}
	function rendreStats() {
		vider(zoneStats);
		const cartes = [
			{
				valeur: membres.length,
				libelle: "Inscrits"
			},
			{
				valeur: compter(membres, (m) => m.presence_bouake === "resident"),
				libelle: "Résidents"
			},
			{
				valeur: compter(membres, (m) => m.presence_bouake === "absent"),
				libelle: "Absents"
			},
			{
				valeur: compter(membres, (m) => m.presence_bouake === "demenage"),
				libelle: "Déménagés"
			},
			{
				valeur: compter(membres, (m) => m.sexe === "F"),
				libelle: "Femmes"
			}
		];
		for (const carte of cartes) zoneStats.append(el("div", {
			classe: "stat",
			enfants: [el("span", {
				classe: "stat__valeur nombre",
				texte: String(carte.valeur)
			}), el("span", {
				classe: "stat__libelle",
				texte: carte.libelle
			})]
		}));
	}
	function ligneTableau(membre) {
		const presence = etiquettePresence(membre) ?? "—";
		const classeBadge = membre.presence_bouake === "resident" ? "badge badge--vert" : membre.presence_bouake === "absent" ? "badge badge--orange" : "badge badge--bleu";
		return el("tr", {
			attrs: {
				tabindex: "0",
				onclick: () => naviguer(`/admin/fiche/${cheminSegment(membre.id)}`),
				onkeydown: (evenement) => {
					if (evenement.key === "Enter") naviguer(`/admin/fiche/${cheminSegment(membre.id)}`);
				}
			},
			enfants: [
				el("td", { enfants: [el("div", {
					classe: "ligne",
					attrs: { style: "gap:0.5rem;flex-wrap:nowrap" },
					enfants: [vignette(membre), el("div", { enfants: [el("div", {
						attrs: { style: "font-weight:600" },
						texte: `${membre.prenoms ?? ""} ${membre.nom ?? ""}`.trim()
					}), el("div", {
						classe: "muet petit",
						texte: membre.code ?? ""
					})] })]
				})] }),
				el("td", { texte: membre.quartier ?? "—" }),
				el("td", { texte: (membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)).join(", ") || "—" }),
				el("td", { enfants: [el("span", {
					classe: classeBadge,
					texte: presence
				})] }),
				el("td", {
					classe: "nombre",
					texte: masquerTelephone(membre.whatsapp) || "—"
				}),
				el("td", { enfants: [el("button", {
					classe: "btn btn--secondaire btn--petit",
					texte: "Voir",
					attrs: {
						type: "button",
						onclick: (evenement) => {
							evenement.stopPropagation();
							naviguer(`/admin/fiche/${cheminSegment(membre.id)}`);
						}
					}
				})] })
			]
		});
	}
	function carteMembre(membre) {
		return el("button", {
			classe: "carte-membre",
			attrs: {
				type: "button",
				onclick: () => naviguer(`/admin/fiche/${cheminSegment(membre.id)}`)
			},
			enfants: [vignette(membre, "carte-membre__photo"), el("div", { enfants: [el("div", {
				classe: "carte-membre__nom",
				texte: `${membre.prenoms ?? ""} ${membre.nom ?? ""}`.trim()
			}), el("div", {
				classe: "carte-membre__meta",
				texte: [
					membre.code,
					membre.quartier,
					etiquettePresence(membre)
				].filter(Boolean).join(" · ")
			})] })]
		});
	}
	function rendreResultats() {
		vider(zoneResultats);
		const liste = trier(filtrer(membres, criteres()), etat.tri);
		zoneCompteur.textContent = liste.length === membres.length ? `${membres.length} fiche${membres.length > 1 ? "s" : ""}` : `${liste.length} résultat${liste.length > 1 ? "s" : ""} sur ${membres.length}`;
		if (membres.length === 0) {
			zoneResultats.append(el("div", {
				classe: "etat-vide",
				enfants: [
					el("strong", { texte: "Aucune fiche pour le moment" }),
					el("p", { texte: "Les inscriptions envoyées depuis le formulaire apparaîtront ici." }),
					el("a", {
						classe: "btn",
						texte: "Ouvrir le formulaire",
						attrs: { href: "#/" }
					})
				]
			}));
			return;
		}
		if (liste.length === 0) {
			zoneResultats.append(el("div", {
				classe: "etat-vide",
				enfants: [
					el("strong", { texte: "Aucun résultat" }),
					el("p", { texte: "Essaie un autre mot ou retire les filtres." }),
					el("button", {
						classe: "btn btn--secondaire btn--petit",
						texte: "Réinitialiser les filtres",
						attrs: {
							type: "button",
							onclick: () => {
								etat.recherche = "";
								etat.departement = "";
								etat.presence = "";
								etat.sexe = "";
								etat.situationPro = "";
								rendre();
							}
						}
					})
				]
			}));
			return;
		}
		const tableau = el("table", {
			classe: "tableau",
			enfants: [el("thead", { enfants: [el("tr", { enfants: [
				"Membre",
				"Quartier",
				"Département(s)",
				"Présence",
				"WhatsApp",
				""
			].map((titre) => el("th", { texte: titre })) })] }), el("tbody", { enfants: liste.map(ligneTableau) })]
		});
		zoneResultats.append(el("div", {
			classe: "tableau-enveloppe",
			enfants: [tableau]
		}), el("div", {
			classe: "liste-cartes",
			enfants: liste.map(carteMembre)
		}));
	}
	async function charger() {
		chargement = true;
		rendre();
		try {
			membres = await store.listerMembres();
			erreur = null;
		} catch (_) {
			erreur = "Impossible de lire les fiches depuis le serveur. Vérifie ta connexion et reconnecte-toi.";
		}
		chargement = false;
		rendre();
	}
	function rendre() {
		vider(racine);
		const boutonExcel = el("button", {
			classe: "btn btn--secondaire btn--petit",
			attrs: {
				type: "button",
				onclick: exporterExcel
			},
			enfants: [icone("excel", 15), statutExport || "Exporter en Excel"]
		});
		const recherche = champ({
			label: "Rechercher",
			nom: "recherche-admin",
			valeur: etat.recherche,
			placeholder: "Nom, code, quartier, numéro…",
			onInput: (valeur) => {
				etat.recherche = valeur;
				clearTimeout(minuteur);
				minuteur = setTimeout(rendreResultats, 120);
			}
		});
		recherche.classList.add("champ--recherche");
		const filtre = (nom, label, options, cle) => champ({
			label,
			nom,
			type: "select",
			valeur: etat[cle],
			options,
			onChange: (valeur) => {
				etat[cle] = valeur;
				rendreResultats();
			}
		});
		const barre = el("div", {
			classe: "barre-outils",
			enfants: [
				recherche,
				filtre("departement", "Département", DEPARTEMENTS, "departement"),
				filtre("presence", "Présence", PRESENCES, "presence"),
				filtre("sexe", "Sexe", SEXES, "sexe"),
				filtre("situationPro", "Situation pro", SITUATIONS_PRO, "situationPro")
			]
		});
		const enfants = [
			el("div", {
				classe: "entre",
				attrs: { style: "margin-bottom:1rem" },
				enfants: [el("div", { enfants: [el("h1", {
					classe: "section-titre",
					attrs: { style: "margin:0" },
					texte: "Annuaire des membres"
				}), el("p", {
					classe: "muet petit",
					texte: "Clique sur une fiche pour la consulter ou la modifier."
				})] }), el("div", {
					classe: "ligne",
					enfants: [el("button", {
						classe: "btn btn--petit",
						attrs: {
							type: "button",
							onclick: () => naviguer("/")
						},
						enfants: [icone("plus", 15), "Nouvelle fiche"]
					}), boutonExcel]
				})]
			}),
			zoneStats,
			erreur ? el("div", {
				classe: "alerte alerte--erreur",
				texte: erreur
			}) : null,
			el("div", {
				classe: "carte",
				enfants: [
					barre,
					zoneCompteur,
					zoneResultats
				]
			}),
			chargement ? el("p", {
				classe: "muet petit",
				texte: "Chargement des fiches…"
			}) : null,
			el("div", {
				classe: "ligne",
				attrs: { style: "margin-top:1rem" },
				enfants: [el("button", {
					classe: "btn btn--fantome btn--petit",
					attrs: {
						type: "button",
						onclick: () => {
							etat.tri = etat.tri === "numero" ? "alpha" : "numero";
							rendre();
						}
					},
					texte: etat.tri === "numero" ? "Tri : numéro (cliquer pour A→Z)" : "Tri : alphabétique (cliquer pour n°)"
				})]
			})
		];
		monterCoquille({
			racine,
			actions: actionsAdmin({ surVerrouiller: () => naviguer("/admin") }),
			enfants: enfants.filter(Boolean)
		});
		async function exporterExcel() {
			if (statutExport) return;
			statutExport = "Préparation…";
			boutonExcel.replaceChildren(icone("excel", 15), document.createTextNode(" Préparation…"));
			boutonExcel.disabled = true;
			try {
				const { genererClasseur } = await __vitePreload(async () => {
					const { genererClasseur } = await import("./excel-h5SVXnGb.js");
					return { genererClasseur };
				}, []);
				const tampon = await genererClasseur(membres, { onProgression: (fait, total) => {
					statutExport = `Photos ${fait}/${total}`;
					boutonExcel.replaceChildren(icone("excel", 15), document.createTextNode(` Photos ${fait}/${total}`));
				} });
				const date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
				telecharger(new Blob([tampon], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Annuaire-JADCI-Bethel-${date}.xlsx`);
				statutExport = "";
				boutonExcel.replaceChildren(icone("excel", 15), document.createTextNode("Exporter en Excel"));
			} catch (_) {
				statutExport = "";
				boutonExcel.replaceChildren(icone("excel", 15), document.createTextNode("Réessayer l’export"));
				boutonExcel.disabled = false;
				return;
			}
			boutonExcel.disabled = false;
		}
		rendreStats();
		rendreResultats();
		return {
			recherche,
			boutonExcel
		};
	}
	charger();
}
// src/data/adapters/compte-admin.js
/**
* Appels d'API liés au compte administrateur.
*
* Le cookie de session reste `HttpOnly` : ces fonctions ne le lisent jamais,
* elles s'appuient sur `credentials: 'same-origin'`.
*/
var BASE = "/api";
/**
* @typedef {{ok: boolean, statut: number, donnees: any}} Reponse
*/
/**
* @param {string} chemin
* @param {Record<string, any>} [corps]
* @returns {Promise<Reponse>}
*/
async function poster(chemin, corps = {}) {
	let reponse;
	try {
		reponse = await fetch(`${BASE}${chemin}`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(corps)
		});
	} catch (_) {
		return {
			ok: false,
			statut: 0,
			donnees: { erreur: "Connexion au serveur impossible." }
		};
	}
	let donnees = null;
	try {
		donnees = await reponse.json();
	} catch (_) {
		donnees = null;
	}
	return {
		ok: reponse.ok,
		statut: reponse.status,
		donnees
	};
}
/**
* Ouvre la session avec un mot de passe.
* `refus: true` uniquement quand le serveur dit explicitement « incorrect » (401) :
* une panne réseau ne doit pas consommer une tentative.
* @param {string} motDePasse
* @returns {Promise<{ok: boolean, refus?: boolean, message?: string}>}
*/
async function connecter(motDePasse) {
	const r = await poster("/session", { secret: motDePasse });
	if (r.ok) return { ok: true };
	if (r.statut === 401) return {
		ok: false,
		refus: true,
		message: r.donnees?.erreur ?? "Mot de passe incorrect."
	};
	return {
		ok: false,
		refus: false,
		message: r.donnees?.erreur ?? "Connexion au serveur impossible."
	};
}
/**
* Demande un code de réinitialisation.
* @returns {Promise<{ok: boolean, code?: string, message?: string}>}
*/
async function demanderCodeReinitialisation() {
	const r = await poster("/mot-de-passe-oublie");
	if (!r.ok) return {
		ok: false,
		message: r.donnees?.erreur ?? "Demande impossible."
	};
	return {
		ok: true,
		code: String(r.donnees?.code ?? "")
	};
}
/**
* Termine la réinitialisation et ouvre la session.
* @param {{code: string, motDePasse: string, confirmation: string}} o
* @returns {Promise<{ok: boolean, message?: string}>}
*/
async function reinitialiserMotDePasse({ code, motDePasse, confirmation }) {
	const r = await poster("/reinitialiser-mot-de-passe", {
		code,
		motDePasse,
		confirmation
	});
	if (r.ok) return { ok: true };
	return {
		ok: false,
		message: r.donnees?.erreur ?? "Réinitialisation impossible."
	};
}
/**
* Change le mot de passe depuis les réglages (session requise).
* @param {{actuel: string, nouveau: string, confirmation: string}} o
* @returns {Promise<{ok: boolean, message?: string}>}
*/
async function changerMotDePasse({ actuel, nouveau, confirmation }) {
	const r = await poster("/changer-mot-de-passe", {
		actuel,
		nouveau,
		confirmation
	});
	if (r.ok) return { ok: true };
	return {
		ok: false,
		message: r.donnees?.erreur ?? "Changement impossible."
	};
}
// src/lib/admin-secret.js
/**
* Configuration minimale côté navigateur.
*
* ⚠️ Correction de conception : le mot de passe administrateur n'est **plus**
* vérifié ici. Il vit dans la table `admin_config` (Neon) et seul
* `POST /api/session` fait foi. `VITE_ADMIN_HASH` est figé au build : s'en
* servir pour authentifier rend l'ancien mot de passe obligatoire à jamais.
*
* Il ne reste ici qu'un drapeau d'affichage : savoir si l'installation a été
* configurée, pour éviter d'afficher un formulaire inutilisable.
*/
/** @param {string} nom */
var lire = (nom) => String({
	"BASE_URL": "/",
	"DEV": false,
	"MODE": "production",
	"PROD": true,
	"SSR": false,
	"VITE_ADMIN_HASH": "6a9MtkXhXbspOKehFjH0azMuaxgqRsUwHZInZk6R4uE=",
	"VITE_ADMIN_SEL": "wiPcbs3qWhIcg2q3oJddsA==",
	"VITE_EMAILJS_PUBLIC_KEY": "dHLABYyV8HiIkvRc2",
	"VITE_EMAILJS_SERVICE_ID": "service_r7fozxc",
	"VITE_EMAILJS_TEMPLATE_ID": "template_m3bwu5g"
}[nom] ?? "").trim();
/** Vrai si l'installation annonce une configuration admin (affichage seul). */
function secretAdminConfigure() {
	return Boolean(lire("VITE_ADMIN_HASH") && lire("VITE_ADMIN_SEL"));
}
// src/lib/email.js
/**
* @typedef {{ok: boolean, raison?: 'non-configure'|'reseau'|'destinataire'}} ResultatEnvoi
*/
/** @returns {{service: string, modele: string, cle: string}} */
function lireConfig() {
	const env = {
		"BASE_URL": "/",
		"DEV": false,
		"MODE": "production",
		"PROD": true,
		"SSR": false,
		"VITE_ADMIN_HASH": "6a9MtkXhXbspOKehFjH0azMuaxgqRsUwHZInZk6R4uE=",
		"VITE_ADMIN_SEL": "wiPcbs3qWhIcg2q3oJddsA==",
		"VITE_EMAILJS_PUBLIC_KEY": "dHLABYyV8HiIkvRc2",
		"VITE_EMAILJS_SERVICE_ID": "service_r7fozxc",
		"VITE_EMAILJS_TEMPLATE_ID": "template_m3bwu5g"
	};
	return {
		service: env.VITE_EMAILJS_SERVICE_ID ?? "",
		modele: env.VITE_EMAILJS_TEMPLATE_ID ?? "",
		cle: env.VITE_EMAILJS_PUBLIC_KEY ?? ""
	};
}
/**
* Envoie le code de secours par EmailJS.
* Le destinataire est fixé dans le modèle EmailJS : l'application n'envoie aucune adresse.
* @param {string} code
* @param {Date} [date]
* @returns {Promise<ResultatEnvoi>}
*/
async function envoyerCodeSecours(code, date = /* @__PURE__ */ new Date()) {
	return envoyer({
		code_secours: code,
		date_envoi: date.toLocaleString("fr-FR")
	});
}
/**
* Envoie le code de réinitialisation par EmailJS.
* Le mail contient le code à 6 chiffres ; il n'est jamais affiché à l'écran.
* @param {string} code
* @param {Date} [date]
* @returns {Promise<ResultatEnvoi>}
*/
async function envoyerCodeReinitialisation(code, date = /* @__PURE__ */ new Date()) {
	return envoyer({
		code_secours: code,
		date_envoi: date.toLocaleString("fr-FR"),
		reinitialisation: "oui",
		objet: "J-Connect — code de réinitialisation"
	});
}
/**
* @param {Record<string, string>} parametres
* @returns {Promise<ResultatEnvoi>}
*/
async function envoyer(parametres) {
	const { service, modele, cle } = lireConfig();
	if (!service || !modele || !cle) return {
		ok: false,
		raison: "non-configure"
	};
	try {
		const { default: emailjs } = await __vitePreload(async () => {
			const { default: emailjs } = await import("./esm-D4Zm1opG.js");
			return { default: emailjs };
		}, []);
		await emailjs.send(service, modele, parametres, { publicKey: cle });
		return { ok: true };
	} catch (erreur) {
		const detail = erreur;
		if (detail?.status === 422 && /recipient/i.test(String(detail?.text ?? ""))) return {
			ok: false,
			raison: "destinataire"
		};
		return {
			ok: false,
			raison: "reseau"
		};
	}
}
// src/lib/recuperation.js
/**
* @typedef {object} StoreReglages
* @property {() => Promise<Record<string, any>>} lireReglages
* @property {(patch: Record<string, any>) => Promise<Record<string, any>>} ecrireReglages
*/
/**
* @typedef {{hash: string, sel: string, envoye_le?: string}} Recuperation
*/
/**
* Génère un code de secours, l'enregistre haché et renvoie le code en clair.
* L'éventuel code précédent devient invalide.
* @param {StoreReglages} store
* @returns {Promise<{code: string, recuperation: Recuperation}>}
*/
async function activerRecuperation(store) {
	const code = genererCodeSecours();
	const recuperation = await definirRecuperation(code);
	await store.ecrireReglages({ recuperation });
	return {
		code,
		recuperation
	};
}
/**
* Note la date du dernier envoi sans toucher à l'empreinte.
* @param {StoreReglages} store
* @param {Recuperation} recuperation
* @param {Date} [date]
* @returns {Promise<Recuperation>}
*/
async function marquerEnvoi(store, recuperation, date = /* @__PURE__ */ new Date()) {
	const maj = {
		...recuperation,
		envoye_le: date.toISOString()
	};
	await store.ecrireReglages({ recuperation: maj });
	return maj;
}
/**
* Vrai si la saisie correspond au code de secours actif.
* @param {StoreReglages} store
* @param {string} saisie
* @returns {Promise<boolean>}
*/
async function verifierSecours(store, saisie) {
	return verifierRecuperation(saisie, (await store.lireReglages().catch(() => ({})))?.recuperation);
}
// src/ui/code-secours.js
/**
* @typedef {object} OptionsCodeSecours
* @property {string} code
* @property {boolean} [dejaEnvoye]
* @property {(resultat: {ok: boolean}) => void} [onEnvoye]
* @property {() => void} [onTermine]
*/
/** Codes déjà tentés, pour ne pas renvoyer à chaque reconstruction du panneau. */
var tentatives = /* @__PURE__ */ new Set();
/**
* Panneau bloquant d'affichage du code de secours.
* Le bouton de sortie reste désactivé tant que la case « J'ai noté » n'est pas cochée.
* @param {OptionsCodeSecours} options
* @returns {HTMLElement}
*/
function panneauCodeSecours({ code, dejaEnvoye = false, onEnvoye, onTermine }) {
	const statut = el("p", {
		classe: "muet petit code-secours__statut",
		attrs: { "aria-live": "polite" },
		texte: dejaEnvoye ? "Code déjà envoyé par email." : "Envoi en cours…"
	});
	const boutonTerminer = el("button", {
		classe: "btn btn--large",
		attrs: {
			type: "button",
			"data-action": "terminer",
			disabled: true
		},
		texte: "Entrer dans l’annuaire"
	});
	const caseACocher = el("input", { attrs: { type: "checkbox" } });
	caseACocher.addEventListener("change", () => {
		boutonTerminer.disabled = !caseACocher.checked;
	});
	boutonTerminer.addEventListener("click", () => {
		if (caseACocher.checked) onTermine?.();
	});
	if (!dejaEnvoye && !tentatives.has(code)) {
		tentatives.add(code);
		envoyerCodeSecours(code).then((resultat) => {
			if (resultat.ok) {
				statut.textContent = "Code envoyé par email.";
				onEnvoye?.(resultat);
				return;
			}
			statut.textContent = resultat.raison === "non-configure" ? "Envoi non configuré : note le code ci-dessous." : resultat.raison === "destinataire" ? "Envoi impossible : le destinataire n’est pas réglé dans EmailJS. Note le code ci-dessous." : "Envoi impossible : note le code ci-dessous.";
			onEnvoye?.(resultat);
		}).catch(() => {
			statut.textContent = "Envoi impossible : note le code ci-dessous.";
			onEnvoye?.({ ok: false });
		});
	}
	return el("section", {
		classe: "carte code-secours apparait",
		enfants: [
			el("h2", {
				classe: "section-titre",
				texte: "Ton code de secours"
			}),
			el("p", {
				classe: "muet petit",
				texte: "Ce code ne sera plus jamais affiché. Note-le hors de l’appareil : il permet de définir un nouveau code d’accès sans perdre les fiches."
			}),
			el("p", {
				classe: "code-secours__valeur",
				enfants: [el("code", { texte: code })]
			}),
			el("div", {
				classe: "ligne code-secours__actions",
				enfants: [el("button", {
					classe: "btn btn--secondaire btn--petit",
					attrs: {
						type: "button",
						onclick: async () => {
							const ok = await copierTexte(code);
							statut.textContent = ok ? "Code copié." : "Copie impossible : note le code ci-dessous.";
						}
					},
					texte: "Copier"
				}), el("button", {
					classe: "btn btn--secondaire btn--petit",
					attrs: {
						type: "button",
						onclick: () => {
							telecharger([
								"J-Connect — JADCI Béthel",
								"",
								"Code de secours de l’espace responsable :",
								code,
								"",
								"Il permet de définir un nouveau code d’accès sans perdre les fiches.",
								"Ne le partage pas."
							].join("\n"), "J-Connect-code-secours.txt", "text/plain;charset=utf-8");
						}
					},
					texte: "Télécharger en .txt"
				})]
			}),
			statut,
			el("label", {
				classe: "champ code-secours__confirmation",
				enfants: [caseACocher, el("span", { texte: "J’ai noté mon code de secours." })]
			}),
			boutonTerminer
		]
	});
}
// src/pages/ecran-rappel.js
/**
* Écran « Mot de passe oublié », en deux temps :
*   1. demander le code (il part par email via EmailJS) ;
*   2. saisir le code reçu, le nouveau mot de passe et sa confirmation.
*
* Sécurité : le code n'est JAMAIS affiché à l'écran. Il n'existe que dans
* l'email envoyé au responsable.
*
* @param {object} o
* @param {{niveau: 'info'|'succes'|'erreur', texte: string}|null} o.retour
* @param {boolean} o.codeDemande
* @param {string} o.codeOtp
* @param {string} o.nouveau
* @param {string} o.confirmation
* @param {() => void} o.demander
* @param {(valeur: string) => void} o.surCode
* @param {(valeur: string) => void} o.surNouveau
* @param {(valeur: string) => void} o.surConfirmation
* @param {Node[]} o.liens
* @returns {HTMLElement}
*/
function ecranRappel({ retour, codeDemande, codeOtp, nouveau, confirmation, demander, surCode, surNouveau, surConfirmation, liens }) {
	const corps = el("div", { classe: "pile--serre" });
	if (retour) corps.append(el("div", {
		classe: `alerte alerte--${retour.niveau}`,
		texte: retour.texte
	}));
	if (!codeDemande) corps.append(el("p", {
		classe: "muet petit",
		texte: "Un code à 6 chiffres sera envoyé sur l’adresse email du responsable."
	}), el("button", {
		classe: "btn btn--large",
		attrs: {
			type: "button",
			style: "margin-top:0.5rem",
			onclick: demander
		},
		texte: "Recevoir le code par email"
	}));
	else corps.append(champ({
		label: "Code reçu par email",
		nom: "code-otp",
		inputmode: "numeric",
		valeur: codeOtp,
		requis: true,
		autocomplete: "one-time-code",
		placeholder: "123456",
		aide: "Six chiffres, valables 15 minutes.",
		onInput: surCode
	}), champ({
		label: "Nouveau mot de passe",
		nom: "nouveau-mdp",
		type: "password",
		valeur: nouveau,
		requis: true,
		autocomplete: "new-password",
		aide: "8 caractères minimum.",
		onInput: surNouveau
	}), champ({
		label: "Confirme le nouveau mot de passe",
		nom: "nouveau-mdp-confirmation",
		type: "password",
		valeur: confirmation,
		requis: true,
		autocomplete: "new-password",
		onInput: surConfirmation
	}), el("button", {
		classe: "btn btn--large",
		attrs: {
			type: "submit",
			style: "margin-top:1rem"
		},
		texte: "Définir le mot de passe et entrer"
	}));
	corps.append(el("div", {
		classe: "alerte alerte--attention",
		attrs: { style: "margin-top:1rem" },
		texte: "Le code expire après 15 minutes, ne sert qu’une fois, et accepte 5 essais maximum."
	}), ...liens);
	return el("div", {
		classe: "pile--serre",
		enfants: [corps]
	});
}
// src/pages/admin-login.js
var MAX_ECHECS = 5;
var ATTENTE_MS = 3e4;
var CLE_ECHECS_CODE = "jconnect.echecsCode";
var CLE_ATTENTE_CODE = "jconnect.attenteCode";
var CLE_ECHECS_SECRET = "jconnect.echecsSecret";
var CLE_ATTENTE_SECRET = "jconnect.attenteSecret";
var lireSession = (cle) => {
	try {
		return Number(sessionStorage.getItem(cle)) || 0;
	} catch (_) {
		return 0;
	}
};
var ecrireSession = (cle, valeur) => {
	try {
		sessionStorage.setItem(cle, String(valeur));
	} catch (_) {}
};
var effacerSession = (cle) => {
	try {
		sessionStorage.removeItem(cle);
	} catch (_) {}
};
/** Verrou nommé (`navigator.locks`) si disponible, sinon exécution directe. */
async function avecVerrouNavigateur(nom, tache) {
	if (typeof navigator !== "undefined" && navigator.locks?.request) return navigator.locks.request(nom, tache);
	return tache();
}
function monterAdminLogin({ racine, store, onSucces }) {
	/** @type {'secret'|'connexion'|'oubli'|'nouveau'|'panneau'|'nonConfigure'|'rappel'} */
	let mode = "secret";
	let aRecuperation = false;
	/** @type {string|null} */
	let erreur = null;
	let enCours = false;
	let echecs = 0;
	let attenteJusqua = 0;
	let echecsCode = lireSession(CLE_ECHECS_CODE);
	let attenteCodeJusqua = lireSession(CLE_ATTENTE_CODE);
	let echecsSecret = lireSession(CLE_ECHECS_SECRET);
	let attenteSecretJusqua = lireSession(CLE_ATTENTE_SECRET);
	/** @type {ReturnType<typeof setTimeout>|null} */
	let minuteur = null;
	let saisie = {
		secret: "",
		code: "",
		secours: "",
		nouveau: "",
		nouveauConfirmation: "",
		codeOtp: ""
	};
	let codeSecours = "";
	/** @type {{niveau: 'info'|'succes'|'erreur', texte: string}|null} */
	let retourRappel = null;
	/** @type {{codeDemande: boolean, envoi: {ok: boolean, raison?: string}|null}} */
	let recuperation = {
		codeDemande: false,
		envoi: null
	};
	const secondesRestantes = () => Math.max(0, Math.ceil((attenteJusqua - Date.now()) / 1e3));
	async function demarrer() {
		vider(racine);
		let reglages = {};
		try {
			reglages = await store.lireReglages() ?? {};
		} catch (_) {}
		aRecuperation = Boolean(reglages.recuperation?.hash);
		if (!secretAdminConfigure()) mode = "nonConfigure";
		else mode = reglages.verrou?.hash ? "connexion" : "secret";
		rendre();
	}
	/**
	* Connexion : le serveur fait foi.
	*
	* `POST /api/session` vérifie le mot de passe contre `admin_config` en base
	* (repli `ADMIN_HASH`/`ADMIN_SEL` uniquement tant qu'aucune ligne n'existe).
	* Aucune comparaison locale n'est faite ici : `VITE_ADMIN_HASH` est figé au
	* build, donc obsolète dès le premier changement de mot de passe.
	* @param {string} secret
	* @returns {Promise<string|null>}
	*/
	async function verifierSecret(secret) {
		if (Date.now() < attenteSecretJusqua) return `Trop de tentatives. Réessaie dans ${Math.max(0, Math.ceil((attenteSecretJusqua - Date.now()) / 1e3))} s.`;
		const session = await avecVerrouNavigateur("jconnect-deverrouiller", () => connecter(secret));
		if (!session.ok) {
			if (session.refus) {
				echecsSecret += 1;
				if (echecsSecret >= MAX_ECHECS) {
					attenteSecretJusqua = Date.now() + ATTENTE_MS;
					echecsSecret = 0;
					ecrireSession(CLE_ATTENTE_SECRET, attenteSecretJusqua);
					ecrireSession(CLE_ECHECS_SECRET, 0);
					return `Trop de tentatives. Réessaie dans ${Math.ceil(ATTENTE_MS / 1e3)} s.`;
				}
				ecrireSession(CLE_ECHECS_SECRET, echecsSecret);
				return session.message ?? "Mot de passe incorrect.";
			}
			return session.message ?? "Connexion au serveur impossible. Réessaie dans un instant.";
		}
		echecsSecret = 0;
		attenteSecretJusqua = 0;
		effacerSession(CLE_ECHECS_SECRET);
		effacerSession(CLE_ATTENTE_SECRET);
		debloquerSession();
		onSucces?.();
		return null;
	}
	/**
	* @param {string} code
	* @returns {Promise<string|null>}
	*/
	async function deverrouiller(code) {
		if (Date.now() < attenteCodeJusqua) return `Trop de tentatives. Réessaie dans ${Math.max(0, Math.ceil((attenteCodeJusqua - Date.now()) / 1e3))} s.`;
		const verrou = (await store.lireReglages().catch(() => ({})))?.verrou;
		if (!verrou) return "Aucun code enregistré.";
		if (!await avecVerrouNavigateur("jconnect-deverrouiller", () => verifierCode(code, verrou.hash, verrou.sel))) {
			echecsCode += 1;
			if (echecsCode >= MAX_ECHECS) {
				attenteCodeJusqua = Date.now() + ATTENTE_MS;
				echecsCode = 0;
				ecrireSession(CLE_ATTENTE_CODE, attenteCodeJusqua);
				ecrireSession(CLE_ECHECS_CODE, 0);
				return `Trop de tentatives. Réessaie dans ${Math.ceil(ATTENTE_MS / 1e3)} s.`;
			}
			ecrireSession(CLE_ECHECS_CODE, echecsCode);
			return "Code incorrect.";
		}
		echecsCode = 0;
		attenteCodeJusqua = 0;
		effacerSession(CLE_ECHECS_CODE);
		effacerSession(CLE_ATTENTE_CODE);
		debloquerSession();
		onSucces?.();
		return null;
	}
	/**
	* Vérifie le code de secours et bascule vers la saisie du nouveau code.
	* @param {string} secours
	* @returns {Promise<string|null>}
	*/
	async function verifierOubli(secours) {
		if (Date.now() < attenteJusqua) return `Trop de tentatives. Réessaie dans ${secondesRestantes()} s.`;
		if (!String(secours).trim()) return "Saisis le code de secours reçu par email.";
		if (!await verifierSecours(store, secours)) {
			echecs += 1;
			if (echecs >= MAX_ECHECS) {
				attenteJusqua = Date.now() + ATTENTE_MS;
				echecs = 0;
				return `Trop de tentatives. Réessaie dans ${secondesRestantes()} s.`;
			}
			return "Code de secours incorrect.";
		}
		echecs = 0;
		mode = "nouveau";
		return null;
	}
	/**
	* Enregistre un nouveau code d'accès et régénère le code de secours.
	* @param {string} code
	* @param {string} confirmation
	* @returns {Promise<string|null>}
	*/
	async function definirNouveauCode(code, confirmation) {
		if (code.length < 4) return "Choisis un code d’au moins 4 caractères.";
		if (code !== confirmation) return "Les deux codes ne correspondent pas.";
		try {
			const verrou = await definirCode(code);
			const secours = genererCodeSecours();
			const recuperation = await definirRecuperation(secours);
			await store.ecrireReglages({
				verrou,
				recuperation
			});
			codeSecours = secours;
			mode = "panneau";
			return null;
		} catch (_) {
			return "Impossible d’enregistrer le nouveau code sur ce navigateur.";
		}
	}
	/** @param {Event} evenement */
	async function soumettre(evenement) {
		evenement.preventDefault();
		if (enCours) return;
		enCours = true;
		erreur = null;
		const modeAvant = mode;
		rendre();
		let resultat = null;
		if (modeAvant === "secret") resultat = await verifierSecret(saisie.secret);
		else if (modeAvant === "connexion") resultat = await deverrouiller(saisie.code);
		else if (modeAvant === "oubli") resultat = await verifierOubli(saisie.secours);
		else if (modeAvant === "nouveau") resultat = await definirNouveauCode(saisie.nouveau, saisie.nouveauConfirmation);
		else if (modeAvant === "rappel") resultat = await validerReinitialisation();
		enCours = false;
		if (resultat) {
			erreur = resultat;
			saisie = modeAvant === "nouveau" ? {
				...saisie,
				nouveau: "",
				nouveauConfirmation: ""
			} : {
				...saisie,
				secret: "",
				code: "",
				secours: ""
			};
			rendre();
			return;
		}
		if (mode !== modeAvant && mode !== "connexion") rendre();
	}
	/**
	* Demande un code de réinitialisation côté serveur, puis l'envoie par email.
	* @returns {Promise<void>}
	*/
	async function demanderRappel() {
		retourRappel = {
			niveau: "info",
			texte: "Demande en cours…"
		};
		rendre();
		const demande = await demanderCodeReinitialisation();
		if (!demande.ok) {
			retourRappel = {
				niveau: "erreur",
				texte: demande.message ?? "Demande impossible."
			};
			rendre();
			return;
		}
		const envoi = await envoyerCodeReinitialisation(demande.code ?? "");
		recuperation = {
			codeDemande: true,
			envoi
		};
		retourRappel = envoi.ok ? {
			niveau: "succes",
			texte: "Code envoyé par email. Il expire dans 15 minutes."
		} : {
			niveau: "erreur",
			texte: envoi.raison === "non-configure" ? "EmailJS n’est pas configuré : demande le code au responsable." : "Envoi impossible. Réessaie dans un instant."
		};
		rendre();
	}
	/** Phase 2 : code reçu + nouveau mot de passe. */
	async function validerReinitialisation() {
		if (saisie.nouveau !== saisie.nouveauConfirmation) return "Les deux mots de passe ne correspondent pas.";
		const resultat = await reinitialiserMotDePasse({
			code: saisie.codeOtp,
			motDePasse: saisie.nouveau,
			confirmation: saisie.nouveauConfirmation
		});
		if (!resultat.ok) return resultat.message ?? "Réinitialisation impossible.";
		debloquerSession();
		onSucces?.();
		return null;
	}
	function terminerPanneau() {
		debloquerSession();
		onSucces?.();
	}
	/** @returns {{titre: string, sousTitre: string}} */
	function entete() {
		switch (mode) {
			case "secret": return {
				titre: "Accès responsable",
				sousTitre: "Saisis le mot de passe administrateur pour consulter et modifier l’annuaire."
			};
			case "nonConfigure": return {
				titre: "Espace responsable indisponible",
				sousTitre: "Mot de passe administrateur non configuré pour cette installation. Contacte le responsable."
			};
			case "oubli": return {
				titre: "Code d’accès oublié",
				sousTitre: "Saisis le code de secours reçu par email le jour de sa création, ou celui de ton fichier .txt."
			};
			case "nouveau": return {
				titre: "Choisir un nouveau code",
				sousTitre: "Code de secours vérifié. Tes fiches et photos restent intactes."
			};
			case "panneau": return {
				titre: "Ton code de secours",
				sousTitre: "Dernière étape : note ce code avant d’entrer dans l’annuaire."
			};
			case "rappel": return {
				titre: "Mot de passe oublié",
				sousTitre: "Nous pouvons t’envoyer un code de vérification par email, puis tu choisiras un nouveau mot de passe."
			};
			default: return {
				titre: "Espace responsable",
				sousTitre: "Saisis ton code pour consulter et modifier l’annuaire."
			};
		}
	}
	/**
	* Bouton « afficher / masquer » pour le champ mot de passe courant.
	* Ne duplique pas le champ : agit sur le premier `input[type=password]`.
	* @param {HTMLElement} formulaire
	*/
	function boutonAfficher(formulaire) {
		const bascule = el("button", {
			classe: "btn btn--fantome btn--petit",
			attrs: {
				type: "button",
				style: "margin-top:0.4rem",
				"aria-pressed": "false"
			},
			texte: "Afficher"
		});
		bascule.addEventListener("click", () => {
			const zone = formulaire.querySelector("input[type=\"password\"], input[type=\"text\"][name=\"secret\"]");
			if (!zone) return;
			const visible = zone.getAttribute("type") === "text";
			zone.setAttribute("type", visible ? "password" : "text");
			bascule.setAttribute("aria-pressed", visible ? "false" : "true");
			bascule.textContent = visible ? "Afficher" : "Masquer";
		});
		return bascule;
	}
	/** @returns {HTMLElement} */
	function construireFormulaire() {
		if (mode === "nonConfigure" || mode === "panneau" || mode === "rappel") return null;
		const formulaire = el("form", { attrs: {
			novalidate: "novalidate",
			onsubmit: soumettre
		} });
		if (mode === "secret") formulaire.append(champ({
			label: "Mot de passe",
			nom: "secret",
			type: "password",
			valeur: saisie.secret,
			requis: true,
			autocomplete: "current-password",
			aide: "Mot de passe administrateur, communiqué par le responsable.",
			onInput: (valeur) => {
				saisie = {
					...saisie,
					secret: valeur
				};
			}
		}), boutonAfficher(formulaire));
		else if (mode === "connexion") formulaire.append(champ({
			label: "Code d’accès",
			nom: "code",
			type: "password",
			valeur: saisie.code,
			requis: true,
			autocomplete: "current-password",
			onInput: (valeur) => {
				saisie = {
					...saisie,
					code: valeur
				};
			}
		}));
		else if (mode === "oubli") formulaire.append(champ({
			label: "Code de secours",
			nom: "secours",
			valeur: saisie.secours,
			requis: true,
			autocomplete: "off",
			placeholder: "7K2M-9QX4-P3TD",
			aide: "Espaces, tirets et minuscules sont acceptés.",
			onInput: (valeur) => {
				saisie = {
					...saisie,
					secours: valeur
				};
			}
		}));
		else if (mode === "nouveau") formulaire.append(champ({
			label: "Nouveau code d’accès",
			nom: "nouveau",
			type: "password",
			valeur: saisie.nouveau,
			requis: true,
			autocomplete: "new-password",
			aide: "4 caractères minimum.",
			onInput: (valeur) => {
				saisie = {
					...saisie,
					nouveau: valeur
				};
			}
		}), champ({
			label: "Confirme le nouveau code",
			nom: "nouveau-confirmation",
			type: "password",
			valeur: saisie.nouveauConfirmation,
			requis: true,
			autocomplete: "new-password",
			onInput: (valeur) => {
				saisie = {
					...saisie,
					nouveauConfirmation: valeur
				};
			}
		}));
		const attente = mode === "oubli" && Date.now() < attenteJusqua || mode === "secret" && Date.now() < attenteSecretJusqua;
		const libelle = {
			secret: "Se connecter",
			connexion: "Déverrouiller",
			oubli: "Vérifier le code de secours",
			nouveau: "Enregistrer le nouveau code"
		}[mode];
		if (libelle) formulaire.append(el("button", {
			classe: "btn btn--large",
			attrs: {
				type: "submit",
				style: "margin-top:1rem",
				disabled: enCours || attente ? true : null
			},
			texte: enCours ? "Vérification…" : attente ? `Patiente ${Math.max(0, Math.ceil(((mode === "secret" ? attenteSecretJusqua : attenteJusqua) - Date.now()) / 1e3))} s` : libelle
		}));
		return formulaire;
	}
	/** @returns {Node[]} */
	function liensSecondaires() {
		if (mode === "secret") return [el("p", {
			classe: "muet petit",
			attrs: { style: "margin-top:0.9rem;text-align:center" },
			enfants: [el("a", {
				texte: "Mot de passe oublié ?",
				attrs: {
					href: "#",
					"data-action": "rappel",
					onclick: (evenement) => {
						evenement.preventDefault();
						retourRappel = null;
						mode = "rappel";
						rendre();
					}
				}
			})]
		})];
		if (mode === "connexion" && aRecuperation) return [el("p", {
			classe: "muet petit",
			attrs: { style: "margin-top:0.9rem;text-align:center" },
			enfants: [el("a", {
				texte: "Code d’accès oublié ?",
				attrs: {
					href: "#",
					"data-action": "oubli",
					onclick: (evenement) => {
						evenement.preventDefault();
						mode = "oubli";
						erreur = null;
						rendre();
					}
				}
			})]
		})];
		if (mode === "oubli") return [el("p", {
			classe: "muet petit",
			attrs: { style: "margin-top:0.9rem;text-align:center" },
			enfants: [el("a", {
				texte: "← Revenir à la connexion",
				attrs: {
					href: "#",
					"data-action": "retour",
					onclick: (evenement) => {
						evenement.preventDefault();
						mode = "connexion";
						erreur = null;
						rendre();
					}
				}
			})]
		})];
		if (mode === "rappel") return [el("p", {
			classe: "muet petit",
			attrs: { style: "margin-top:0.9rem;text-align:center" },
			enfants: [el("a", {
				texte: "← Revenir à la connexion",
				attrs: {
					href: "#",
					"data-action": "retour",
					onclick: (evenement) => {
						evenement.preventDefault();
						mode = "secret";
						retourRappel = null;
						rendre();
					}
				}
			})]
		})];
		return [];
	}
	function rendre() {
		vider(racine);
		if (minuteur) clearTimeout(minuteur);
		const lienPublic = el("p", {
			classe: "muet petit",
			attrs: { style: "margin-top:1rem;text-align:center" },
			enfants: [el("a", {
				texte: "← Revenir au formulaire public",
				attrs: { href: "#/" }
			})]
		});
		if (mode === "panneau" && codeSecours) {
			monterCoquille({
				racine,
				etroit: true,
				enfants: [panneauCodeSecours({
					code: codeSecours,
					onTermine: terminerPanneau
				}), lienPublic]
			});
			return;
		}
		const { titre, sousTitre } = entete();
		/** @type {Node[]} */
		const enfants = [el("div", {
			classe: "carte__titre",
			enfants: [el("div", { enfants: [el("h2", { texte: titre }), el("p", { texte: sousTitre })] })]
		})];
		if (erreur) enfants.push(alerte("erreur", erreur));
		if (mode === "rappel") {
			const panneau = ecranRappel({
				retour: retourRappel,
				codeDemande: recuperation.codeDemande,
				codeOtp: saisie.codeOtp,
				nouveau: saisie.nouveau,
				confirmation: saisie.nouveauConfirmation,
				demander: () => demanderRappel(),
				surCode: (valeur) => {
					saisie = {
						...saisie,
						codeOtp: valeur
					};
				},
				surNouveau: (valeur) => {
					saisie = {
						...saisie,
						nouveau: valeur
					};
				},
				surConfirmation: (valeur) => {
					saisie = {
						...saisie,
						nouveauConfirmation: valeur
					};
				},
				liens: []
			});
			panneau.addEventListener("click", (evenement) => {
				if (evenement.target?.closest?.("button[type=\"submit\"]")) {
					evenement.preventDefault();
					soumettre(evenement);
				}
			});
			enfants.push(panneau, ...liensSecondaires(), lienPublic);
			monterCoquille({
				racine,
				etroit: true,
				enfants: [el("section", {
					classe: "carte apparait",
					enfants
				})]
			});
			return;
		}
		enfants.push(construireFormulaire(), ...liensSecondaires());
		if (mode === "secret" || mode === "connexion") enfants.push(el("div", {
			classe: "alerte alerte--attention",
			attrs: { style: "margin-top:1rem" },
			texte: "L’accès est réservé au responsable : le secret est identique sur tous les appareils et aucun accès ne peut être créé depuis cette page. Les fiches restent enregistrées localement dans le navigateur."
		}));
		enfants.push(lienPublic);
		monterCoquille({
			racine,
			etroit: true,
			enfants: [el("section", {
				classe: "carte apparait",
				enfants
			})]
		});
		const attenteFin = mode === "oubli" ? attenteJusqua : mode === "secret" ? attenteSecretJusqua : 0;
		if (attenteFin > Date.now()) minuteur = setTimeout(rendre, Math.max(500, attenteFin - Date.now()));
		racine.querySelector("input")?.focus();
	}
	demarrer();
}
// src/pages/admin-reglages.js
var dateDuJour = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var MAX_ECHECS_CODE = 5;
var ATTENTE_CODE_MS = 3e4;
var echecsBlocCode = 0;
var attenteBlocCodeJusqua = 0;
function monterAdminReglages({ racine, store }) {
	let statut = "";
	let message = null;
	let apercu = null;
	/** @type {Record<string, any>} */
	let reglages = {};
	/** @type {{code: string, recuperation: {hash: string, sel: string, envoye_le?: string}}|null} */
	let panneau = null;
	async function exporterJSON() {
		statut = "Préparation de la sauvegarde…";
		rendre();
		try {
			const paquet = await store.exporterTout();
			const membres = await Promise.all((paquet.membres ?? []).map(async (membre) => ({
				...membre,
				photo: membre.photo ? await blobVersDataUrl(membre.photo) : null
			})));
			const complet = construirePaquet({
				membres,
				reglages: paquet.reglages
			}, (/* @__PURE__ */ new Date()).toISOString());
			const texte = JSON.stringify(complet, null, 2);
			telecharger(texte, `J-Connect-sauvegarde-${dateDuJour()}.json`, "application/json");
			statut = "";
			message = {
				niveau: "succes",
				texte: `Sauvegarde téléchargée (${formaterPoids(new Blob([texte]).size)}, ${membres.length} fiche${membres.length > 1 ? "s" : ""}).`
			};
		} catch (_) {
			statut = "";
			message = {
				niveau: "erreur",
				texte: "La sauvegarde a échoué."
			};
		}
		rendre();
	}
	async function exporterExcel() {
		statut = "Préparation du classeur…";
		rendre();
		try {
			const membres = await store.listerMembres();
			const { genererClasseur } = await __vitePreload(async () => {
				const { genererClasseur } = await import("./excel-h5SVXnGb.js");
				return { genererClasseur };
			}, []);
			const tampon = await genererClasseur(membres, { onProgression: (fait, total) => {
				statut = `Photos ${fait}/${total}…`;
				rendre();
			} });
			telecharger(new Blob([tampon], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Annuaire-JADCI-Bethel-${dateDuJour()}.xlsx`);
			statut = "";
			message = {
				niveau: "succes",
				texte: "Classeur Excel téléchargé."
			};
		} catch (_) {
			statut = "";
			message = {
				niveau: "erreur",
				texte: "L’export Excel a échoué."
			};
		}
		rendre();
	}
	async function lireFichier(fichier) {
		if (!fichier) return;
		try {
			const texte = await fichier.text();
			const paquet = JSON.parse(texte);
			const validation = validerPaquet(paquet);
			if (!validation.ok) {
				apercu = null;
				message = {
					niveau: "erreur",
					texte: `Fichier refusé : ${validation.erreurs.join(" ")}`
				};
				rendre();
				return;
			}
			apercu = {
				paquet,
				photos: paquet.membres.filter((membre) => typeof membre.photo === "string" && membre.photo.startsWith("data:")).length,
				date: paquet.exporte_le
			};
			message = null;
		} catch (_) {
			apercu = null;
			message = {
				niveau: "erreur",
				texte: "Ce fichier n’est pas un JSON de sauvegarde valide."
			};
		}
		rendre();
	}
	async function restaurer(mode) {
		if (!apercu) return;
		try {
			const membres = (apercu.paquet.membres ?? []).map((membre) => {
				let photo = null;
				if (typeof membre.photo === "string") photo = dataUrlVersBlob(membre.photo);
				else if (membre.photo instanceof Blob) photo = membre.photo;
				return {
					...membre,
					photo
				};
			});
			const resultat = await store.importerTout({
				...apercu.paquet,
				membres
			}, { mode });
			apercu = null;
			message = {
				niveau: "succes",
				texte: mode === "remplacer" ? `Restauration terminée : ${resultat.total} fiche${resultat.total > 1 ? "s" : ""}.` : `Fusion terminée : ${resultat.ajoutes} ajoutée(s), ${resultat.misAJour} mise(s) à jour, ${resultat.conflits} conflit(s).`
			};
		} catch (_) {
			message = {
				niveau: "erreur",
				texte: "Restauration impossible : aucune donnée n’a été écrite."
			};
		}
		rendre();
	}
	function demanderReinitialisation() {
		ouvrirModale({
			titre: "Réinitialiser l’accès de ce navigateur ?",
			description: "Seuls le code d’accès, le code de secours et le brouillon de CE navigateur seront effacés. Les fiches des membres restent sur le serveur et ne sont pas touchées.",
			actions: (fermer) => [el("button", {
				classe: "btn btn--secondaire",
				texte: "Annuler",
				attrs: {
					type: "button",
					onclick: fermer
				}
			}), el("button", {
				classe: "btn btn--danger",
				texte: "Tout effacer",
				attrs: {
					type: "button",
					onclick: async () => {
						try {
							await store.effacerTout();
							verrouillerSession();
							try {
								sessionStorage.removeItem("jconnect.dernier");
								sessionStorage.removeItem("jconnect.acces");
								sessionStorage.removeItem("jconnect.echecsCode");
								sessionStorage.removeItem("jconnect.attenteCode");
								sessionStorage.removeItem("jconnect.echecsSecret");
								sessionStorage.removeItem("jconnect.attenteSecret");
							} catch (_) {}
							fermer();
							naviguer("/admin");
						} catch (_) {
							fermer();
							message = {
								niveau: "erreur",
								texte: "Effacement impossible."
							};
							rendre();
						}
					}
				}
			})]
		});
	}
	async function charger() {
		try {
			reglages = await store.lireReglages() ?? {};
		} catch (_) {
			reglages = {};
		}
		rendre();
	}
	function demanderNouveauCodeSecours() {
		ouvrirModale({
			titre: "Générer un nouveau code de secours ?",
			description: "L’ancien code de secours deviendra invalide immédiatement. Le nouveau s’affichera une seule fois : note-le avant de fermer.",
			actions: (fermer) => [el("button", {
				classe: "btn btn--secondaire",
				texte: "Annuler",
				attrs: {
					type: "button",
					onclick: fermer
				}
			}), el("button", {
				classe: "btn",
				texte: "Générer",
				attrs: {
					type: "button",
					onclick: async () => {
						fermer();
						try {
							const { code, recuperation } = await activerRecuperation(store);
							reglages = {
								...reglages,
								recuperation
							};
							panneau = {
								code,
								recuperation
							};
							message = null;
						} catch (_) {
							message = {
								niveau: "erreur",
								texte: "Impossible de générer un code de secours."
							};
						}
						rendre();
					}
				}
			})]
		});
	}
	function carteCodeSecours() {
		const recuperation = reglages?.recuperation;
		const enfants = [el("h2", {
			classe: "section-titre",
			texte: "Code de secours"
		}), el("p", {
			classe: "muet petit",
			texte: "Un second secret permet de définir un nouveau code d’accès si tu l’oublies, sans perdre les fiches. Il n’est jamais stocké en clair."
		})];
		if (recuperation?.hash) enfants.push(el("p", {
			classe: "alerte alerte--info",
			texte: recuperation.envoye_le ? `Un code de secours est actif. Dernier envoi le ${new Date(recuperation.envoye_le).toLocaleString("fr-FR")}.` : "Un code de secours est actif, mais aucun envoi réussi n’a été enregistré."
		}));
		else enfants.push(el("p", {
			classe: "alerte alerte--attention",
			texte: "Aucun code de secours actif. Si tu oublies ton code d’accès, il faudra effacer les données du navigateur."
		}));
		enfants.push(el("button", {
			classe: "btn btn--secondaire btn--petit",
			texte: recuperation?.hash ? "Générer un nouveau code de secours" : "Générer un code de secours",
			attrs: {
				type: "button",
				style: "margin-top:0.6rem",
				onclick: demanderNouveauCodeSecours
			}
		}));
		return el("section", {
			classe: "carte",
			enfants
		});
	}
	function blocCode() {
		let actuel = "";
		let nouveau = "";
		let confirmation = "";
		const retour = el("p", {
			classe: "muet petit",
			attrs: { "aria-live": "polite" }
		});
		return el("div", {
			classe: "pile--serre",
			enfants: [
				champ({
					label: "Code actuel",
					nom: "code-actuel",
					type: "password",
					onInput: (valeur) => {
						actuel = valeur;
					}
				}),
				el("div", {
					classe: "grille grille--2",
					enfants: [champ({
						label: "Nouveau code",
						nom: "code-nouveau",
						type: "password",
						aide: "4 caractères minimum.",
						onInput: (valeur) => {
							nouveau = valeur;
						}
					}), champ({
						label: "Confirmer le nouveau code",
						nom: "code-confirmation",
						type: "password",
						onInput: (valeur) => {
							confirmation = valeur;
						}
					})]
				}),
				retour,
				el("button", {
					classe: "btn btn--secondaire btn--petit",
					attrs: {
						type: "button",
						onclick: async () => {
							retour.textContent = "";
							if (nouveau.length < 4) {
								retour.textContent = "Le nouveau code doit contenir au moins 4 caractères.";
								return;
							}
							if (nouveau !== confirmation) {
								retour.textContent = "Les deux nouveaux codes ne correspondent pas.";
								return;
							}
							try {
								if (Date.now() < attenteBlocCodeJusqua) {
									retour.textContent = `Trop de tentatives. Réessaie dans ${Math.ceil((attenteBlocCodeJusqua - Date.now()) / 1e3)} s.`;
									return;
								}
								const actuels = await store.lireReglages();
								const verrouActuel = actuels?.verrou;
								if (!(!verrouActuel || await verifierCode(actuel, verrouActuel.hash, verrouActuel.sel))) {
									echecsBlocCode += 1;
									if (echecsBlocCode >= MAX_ECHECS_CODE) {
										attenteBlocCodeJusqua = Date.now() + ATTENTE_CODE_MS;
										echecsBlocCode = 0;
										retour.textContent = `Trop de tentatives. Réessaie dans ${Math.ceil(ATTENTE_CODE_MS / 1e3)} s.`;
										return;
									}
									retour.textContent = "Le code actuel est incorrect.";
									return;
								}
								echecsBlocCode = 0;
								const secours = genererCodeSecours();
								const verrou = await definirCode(nouveau);
								const recuperation = await definirRecuperation(secours);
								await store.ecrireReglages({
									verrou,
									recuperation
								});
								reglages = {
									...actuels,
									verrou,
									recuperation
								};
								panneau = {
									code: secours,
									recuperation
								};
								message = {
									niveau: "succes",
									texte: "Code d’accès mis à jour. Note ton nouveau code de secours."
								};
								rendre();
							} catch (_) {
								retour.textContent = "Impossible de mettre à jour le code sur ce navigateur.";
							}
						}
					},
					texte: "Mettre à jour le code"
				})
			]
		});
	}
	/**
	* Changement du mot de passe administrateur, enregistré en base Neon.
	* Exige le mot de passe actuel : une session volée ne suffit pas.
	*/
	function carteMotDePasse() {
		let actuel = "";
		let nouveau = "";
		let confirmation = "";
		const retour = el("p", {
			classe: "muet petit",
			attrs: { "aria-live": "polite" }
		});
		return el("section", {
			classe: "carte",
			enfants: [
				el("h2", {
					classe: "section-titre",
					texte: "Mot de passe administrateur"
				}),
				el("p", {
					classe: "muet petit",
					texte: "Ce mot de passe ouvre l’espace responsable sur tous les appareils. Il est stocké sous forme d’empreinte en base, jamais en clair."
				}),
				el("div", {
					classe: "pile--serre",
					attrs: { style: "margin-top:0.85rem" },
					enfants: [
						champ({
							label: "Mot de passe actuel",
							nom: "mdp-actuel",
							type: "password",
							autocomplete: "current-password",
							onInput: (valeur) => {
								actuel = valeur;
							}
						}),
						champ({
							label: "Nouveau mot de passe",
							nom: "mdp-nouveau",
							type: "password",
							autocomplete: "new-password",
							aide: "8 caractères minimum.",
							onInput: (valeur) => {
								nouveau = valeur;
							}
						}),
						champ({
							label: "Confirme le nouveau mot de passe",
							nom: "mdp-confirmation",
							type: "password",
							autocomplete: "new-password",
							onInput: (valeur) => {
								confirmation = valeur;
							}
						}),
						retour,
						el("button", {
							classe: "btn btn--secondaire btn--petit",
							attrs: {
								type: "button",
								onclick: async () => {
									retour.textContent = "";
									if (nouveau !== confirmation) {
										retour.textContent = "Les deux mots de passe ne correspondent pas.";
										return;
									}
									const resultat = await changerMotDePasse({
										actuel,
										nouveau,
										confirmation
									});
									if (resultat.ok) {
										message = {
											niveau: "succes",
											texte: "Mot de passe administrateur mis à jour."
										};
										rendre();
										return;
									}
									retour.textContent = resultat.message ?? "Changement impossible.";
								}
							},
							texte: "Changer le mot de passe"
						})
					]
				})
			]
		});
	}
	function rendre() {
		vider(racine);
		const corps = [
			el("div", { enfants: [el("h1", {
				classe: "section-titre",
				attrs: { style: "margin:0" },
				texte: "Réglages de l’annuaire"
			}), el("p", {
				classe: "muet petit",
				texte: "Sauvegarde, restauration et sécurité de l’espace responsable."
			})] }),
			message ? el("div", {
				classe: `alerte alerte--${message.niveau}`,
				texte: message.texte
			}) : null,
			statut ? el("div", {
				classe: "alerte alerte--info",
				texte: statut
			}) : null,
			el("section", {
				classe: "carte",
				enfants: [
					el("h2", {
						classe: "section-titre",
						texte: "Sauvegarde"
					}),
					el("p", {
						classe: "muet petit",
						texte: "Le fichier JSON contient toutes les fiches et les photos. Il ne contient jamais le code d’accès."
					}),
					el("div", {
						classe: "ligne",
						attrs: { style: "margin-top:0.85rem" },
						enfants: [el("button", {
							classe: "btn",
							attrs: {
								type: "button",
								onclick: exporterJSON,
								disabled: statut ? true : null
							},
							enfants: [icone("telecharger", 16), "Télécharger la sauvegarde JSON"]
						}), el("button", {
							classe: "btn btn--secondaire",
							attrs: {
								type: "button",
								onclick: exporterExcel,
								disabled: statut ? true : null
							},
							enfants: [icone("excel", 16), "Exporter en Excel"]
						})]
					})
				]
			}),
			el("section", {
				classe: "carte",
				enfants: [
					el("h2", {
						classe: "section-titre",
						texte: "Restaurer une sauvegarde"
					}),
					el("p", {
						classe: "muet petit",
						texte: "Choisis un fichier JSON exporté depuis J-Connect. Rien n’est écrit avant ta confirmation."
					}),
					el("input", { attrs: {
						type: "file",
						accept: "application/json,.json",
						"aria-label": "Fichier de sauvegarde",
						onchange: (evenement) => {
							lireFichier(evenement.target.files?.[0]);
							evenement.target.value = "";
						}
					} }),
					apercu ? el("div", {
						classe: "pile--serre",
						attrs: { style: "margin-top:0.85rem" },
						enfants: [el("div", {
							classe: "alerte alerte--info",
							texte: `Fichier lisible : ${apercu.paquet.membres.length} fiche${apercu.paquet.membres.length > 1 ? "s" : ""}, ${apercu.photos} photo${apercu.photos > 1 ? "s" : ""}${apercu.date ? `, exporté le ${new Date(apercu.date).toLocaleString("fr-FR")}` : ""}.`
						}), el("div", {
							classe: "ligne",
							enfants: [
								el("button", {
									classe: "btn",
									texte: "Remplacer toutes les fiches",
									attrs: {
										type: "button",
										onclick: () => restaurer("remplacer")
									}
								}),
								el("button", {
									classe: "btn btn--secondaire",
									texte: "Fusionner avec l’existant",
									attrs: {
										type: "button",
										onclick: () => restaurer("fusionner")
									}
								}),
								el("button", {
									classe: "lien-discret",
									texte: "Annuler",
									attrs: {
										type: "button",
										onclick: () => {
											apercu = null;
											rendre();
										}
									}
								})
							]
						})]
					}) : null
				]
			}),
			el("section", {
				classe: "carte",
				enfants: [el("h2", {
					classe: "section-titre",
					texte: "Code d’accès"
				}), blocCode()]
			}),
			carteMotDePasse(),
			panneau ? panneauCodeSecours({
				code: panneau.code,
				dejaEnvoye: Boolean(panneau.recuperation?.envoye_le),
				onEnvoye: async (resultat) => {
					if (!resultat.ok || !panneau) return;
					try {
						const maj = await marquerEnvoi(store, panneau.recuperation);
						panneau = {
							...panneau,
							recuperation: maj
						};
						reglages = {
							...reglages,
							recuperation: maj
						};
					} catch (_) {}
				},
				onTermine: () => {
					panneau = null;
					message = {
						niveau: "succes",
						texte: "Nouveau code de secours actif."
					};
					rendre();
				}
			}) : carteCodeSecours(),
			el("section", {
				classe: "carte",
				enfants: [
					el("h2", {
						classe: "section-titre",
						texte: "Zone sensible"
					}),
					el("p", {
						classe: "muet petit",
						texte: "Efface le code d’accès, le code de secours et le brouillon de ce navigateur. Les fiches enregistrées sur le serveur ne sont pas touchées."
					}),
					el("button", {
						classe: "btn btn--danger btn--petit",
						texte: "Réinitialiser l’accès de ce navigateur",
						attrs: {
							type: "button",
							style: "margin-top:0.6rem",
							onclick: demanderReinitialisation
						}
					})
				]
			})
		];
		monterCoquille({
			racine,
			actions: actionsAdmin({ surVerrouiller: () => naviguer("/admin") }),
			enfants: corps.filter(Boolean)
		});
	}
	charger();
}
// src/pages/confirmation.js
/**
* Affiche la confirmation d'inscription.
* @param {{racine: HTMLElement, membre?: Record<string, any>|null}} options
*/
function monterConfirmation({ racine, membre }) {
	let fiche = membre;
	if (!fiche) try {
		fiche = JSON.parse(sessionStorage.getItem("jconnect.dernier") ?? "null");
	} catch (_) {
		fiche = null;
	}
	vider(racine);
	if (!fiche?.code) {
		monterCoquille({
			racine,
			etroit: true,
			enfants: [el("div", {
				classe: "carte etat-vide",
				enfants: [
					el("strong", { texte: "Aucune inscription récente" }),
					el("p", { texte: "Remplis le formulaire pour obtenir ton numéro de membre." }),
					el("a", {
						classe: "btn",
						texte: "Aller au formulaire",
						attrs: { href: "#/" }
					})
				]
			})]
		});
		return;
	}
	const retour = el("p", {
		classe: "muet petit",
		attrs: { "aria-live": "polite" }
	});
	const copier = el("button", {
		classe: "btn",
		attrs: {
			type: "button",
			onclick: async () => {
				const ok = await copierTexte(fiche.code);
				retour.textContent = ok ? "Numéro copié dans le presse-papiers." : "Copie impossible : sélectionne le numéro à la main.";
			}
		},
		enfants: ["Copier mon numéro"]
	});
	monterCoquille({
		racine,
		etroit: true,
		enfants: [el("section", {
			classe: "carte confirmation apparait",
			enfants: [
				el("img", { attrs: {
					src: "/logo.png",
					alt: "",
					width: "72",
					height: "72"
				} }),
				el("h1", { texte: "Inscription enregistrée" }),
				el("p", {
					classe: "muet",
					texte: `Merci ${fiche.prenoms ?? ""} ${fiche.nom ?? ""}. Ton numéro de membre est :`.replace(/\s+/g, " ").trim()
				}),
				el("div", {
					classe: "confirmation__code",
					texte: fiche.code,
					attrs: { tabindex: "0" }
				}),
				el("p", {
					classe: "muet petit",
					texte: "Note-le ou fais une capture d’écran : il te sera demandé auprès des responsables."
				}),
				el("div", {
					classe: "ligne",
					attrs: { style: "justify-content:center;margin-top:0.5rem" },
					enfants: [copier, el("button", {
						classe: "btn btn--secondaire",
						texte: "Terminer",
						attrs: {
							type: "button",
							onclick: () => naviguer("/")
						}
					})]
				}),
				retour
			]
		})]
	});
}
// src/ui/etape.js
var TITRES$1 = [
	"Identité",
	"Vie chrétienne",
	"Études et compétences",
	"Participation"
];
function barreProgression({ numero, total = 4, titres = TITRES$1 }) {
	const pourcentage = Math.round(numero / total * 100);
	return el("div", {
		classe: "progression",
		enfants: [el("div", {
			classe: "progression__texte",
			enfants: [el("span", { texte: `Étape ${numero} sur ${total}` }), el("span", { texte: titres[numero - 1] ?? "" })]
		}), el("div", {
			classe: "progression__piste",
			attrs: {
				role: "progressbar",
				"aria-valuemin": "0",
				"aria-valuemax": String(total),
				"aria-valuenow": String(numero),
				"aria-label": `Étape ${numero} sur ${total}`
			},
			enfants: [el("div", {
				classe: "progression__barre",
				attrs: { style: `width:${pourcentage}%` }
			})]
		})]
	});
}
function coquilleEtape({ numero, total, titre, intro, contenu, actions }) {
	return el("section", {
		classe: "carte apparait",
		attrs: { "aria-labelledby": "titre-etape" },
		enfants: [
			barreProgression({
				numero,
				total
			}),
			el("div", {
				classe: "carte__titre",
				enfants: [el("div", { enfants: [el("h2", {
					texte: titre,
					attrs: { id: "titre-etape" }
				}), intro ? el("p", { texte: intro }) : null] })]
			}),
			contenu,
			actions
		]
	});
}
// src/ui/photo.js
var MESSAGE_ILLISIBLE = "Cette photo n’a pas pu être lue. Essaie une autre image ou reprends la photo.";
/** Sélecteur de photo avec aperçu et compression automatique. */
function champPhoto({ valeur, erreur, onPhoto, onErreur }) {
	const identifiant = "champ-photo";
	const zone = el("div", { classe: "photo-zone" });
	if (valeur) {
		const url = URL.createObjectURL(valeur);
		const image = el("img", {
			classe: "photo-zone__apercu",
			attrs: {
				src: url,
				alt: "Aperçu de ta photo"
			}
		});
		image.addEventListener("load", () => URL.revokeObjectURL(url));
		zone.append(image);
	} else zone.append(el("div", {
		classe: "photo-zone__vide",
		enfants: [icone("photo", 28)]
	}));
	const corps = el("div", { classe: "photo-zone__corps" });
	const input = el("input", {
		classe: "sr-only",
		attrs: {
			id: identifiant,
			type: "file",
			accept: "image/*",
			capture: "user"
		}
	});
	input.addEventListener("change", async () => {
		const fichier = input.files?.[0];
		if (!fichier) return;
		try {
			const compressee = await compresserImage(fichier);
			onPhoto?.(compressee);
		} catch (_) {
			onErreur?.(MESSAGE_ILLISIBLE);
		} finally {
			input.value = "";
		}
	});
	corps.append(el("label", {
		classe: "btn btn--secondaire btn--petit",
		attrs: { for: identifiant },
		enfants: [icone("photo", 16), valeur ? "Changer la photo" : "Ajouter ma photo"]
	}), el("p", { texte: valeur ? `${formaterPoids(valeur.size)} — optimisée automatiquement` : "Photo récente, visage bien visible. Elle est compressée avant l’envoi." }), input);
	if (valeur) corps.append(el("button", {
		classe: "lien-discret",
		texte: "Retirer la photo",
		attrs: {
			type: "button",
			onclick: () => onPhoto?.(null)
		}
	}));
	zone.append(corps);
	const enfants = [el("span", {
		classe: "champ__label",
		enfants: ["Photo", el("span", {
			classe: "champ__requis",
			texte: "*"
		})]
	}), zone];
	if (erreur) enfants.push(el("p", {
		classe: "champ__erreur",
		texte: erreur
	}));
	return el("div", {
		classe: `champ${erreur ? " champ--erreur" : ""}`,
		enfants
	});
}
// src/pages/inscription.js
var TOTAL = 4;
var TITRES = {
	1: "Identité et présence à Bouaké",
	2: "Vie chrétienne et engagement",
	3: "Études, emploi et compétences",
	4: "Participation et attentes"
};
var INTROS = {
	1: "Commençons par faire connaissance. Ces informations restent internes au groupe.",
	2: "Ton parcours et ton engagement dans la Famille Horeb.",
	3: "Ce que tu fais et ce que tu sais faire : cela nous aide à proposer les bonnes activités.",
	4: "Dis-nous comment tu souhaites participer, puis valide ton inscription."
};
var CHAMPS_ETAPE = {
	1: [
		"photo",
		"nom",
		"prenoms",
		"sexe",
		"tranche_age",
		"anniversaire_jour",
		"anniversaire_mois",
		"whatsapp",
		"telephone_secondaire",
		"quartier",
		"presence_bouake",
		"presence_precision",
		"raison_presence",
		"raison_precision",
		"situation_matrimoniale"
	],
	2: [
		"anciennete",
		"statut_spirituel",
		"departements",
		"poste_bureau",
		"poste_bureau_precision"
	],
	3: [
		"situation_pro",
		"niveau_etudes",
		"filiere",
		"etablissement",
		"competences",
		"competence_autre"
	],
	4: [
		"frequence",
		"activites",
		"activite_autre",
		"suggestion",
		"consentement"
	]
};
var jours = Array.from({ length: 31 }, (_, index) => ({
	valeur: String(index + 1),
	libelle: String(index + 1)
}));
var mois = MOIS.map((nom, index) => ({
	valeur: String(index + 1),
	libelle: nom.charAt(0).toUpperCase() + nom.slice(1)
}));
function monterInscription({ racine, store, onTermine, retourAdmin = false }) {
	let brouillon = brouillonVide();
	let etape = 1;
	let erreurs = {};
	let envoiEnCours = false;
	let restaure = false;
	let messagePhoto = "";
	let minuteur = null;
	let termine = false;
	function sauver() {
		clearTimeout(minuteur);
		minuteur = setTimeout(() => {
			store.sauverBrouillon(brouillon).catch(() => {});
		}, 250);
	}
	function modifier(nom, valeur, reafficher = false) {
		brouillon = {
			...brouillon,
			[nom]: valeur
		};
		delete erreurs[nom];
		sauver();
		if (reafficher) rendre();
	}
	function erreursEtape(numero) {
		const { erreurs: toutes } = valider(brouillon);
		const filtrees = {};
		for (const champNom of CHAMPS_ETAPE[numero]) if (toutes[champNom]) filtrees[champNom] = toutes[champNom];
		return filtrees;
	}
	function focusPremiereErreur() {
		requestAnimationFrame(() => {
			racine.querySelector("[aria-invalid=\"true\"]")?.focus();
		});
	}
	async function soumettre() {
		if (envoiEnCours) return;
		const resultat = valider(brouillon);
		if (!resultat.valide) {
			erreurs = resultat.erreurs;
			etape = [
				1,
				2,
				3,
				4
			].find((numero) => CHAMPS_ETAPE[numero].some((champNom) => resultat.erreurs[champNom])) ?? 4;
			rendre();
			focusPremiereErreur();
			return;
		}
		envoiEnCours = true;
		rendre();
		try {
			const membre = await store.creerMembre(normaliser(brouillon));
			await store.effacerBrouillon().catch(() => {});
			termine = true;
			onTermine?.(membre);
		} catch (_) {
			erreurs = { _general: "L’enregistrement a échoué. Tes réponses sont conservées : vérifie ta connexion puis réessaie." };
			envoiEnCours = false;
			rendre();
		}
	}
	function avancer() {
		if (envoiEnCours || termine) return;
		if (etape < TOTAL) {
			const trouvees = erreursEtape(etape);
			if (Object.keys(trouvees).length > 0) {
				erreurs = {
					...erreurs,
					...trouvees
				};
				rendre();
				focusPremiereErreur();
				return;
			}
			etape += 1;
			rendre();
			return;
		}
		soumettre();
	}
	function reculer() {
		if (etape > 1) {
			etape -= 1;
			rendre();
		}
	}
	function hero() {
		return el("div", {
			classe: "hero",
			enfants: [
				el("img", { attrs: {
					src: "/logo.png",
					alt: "Logo Famille Horeb",
					width: "88",
					height: "88"
				} }),
				el("h1", { texte: "Recensement de la jeunesse" }),
				el("p", { texte: "Famille Horeb — JADCI Béthel, Bouaké. Remplis ta fiche une seule fois : tu recevras un numéro de membre." }),
				el("span", {
					classe: "hero__duree",
					texte: "⏱ Moins de 3 minutes"
				})
			]
		});
	}
	function banniereReprise() {
		if (!restaure) return null;
		return el("div", {
			classe: "alerte alerte--info",
			enfants: [el("span", { texte: "Nous avons retrouvé une saisie commencée sur cet appareil." }), el("button", {
				classe: "lien-discret",
				texte: "Recommencer à zéro",
				attrs: {
					type: "button",
					onclick: async () => {
						brouillon = brouillonVide();
						erreurs = {};
						etape = 1;
						restaure = false;
						await store.effacerBrouillon().catch(() => {});
						rendre();
					}
				}
			})]
		});
	}
	function contenuEtape1() {
		return [
			champPhoto({
				valeur: brouillon.photo,
				erreur: erreurs.photo,
				onPhoto: (blob) => {
					messagePhoto = "";
					modifier("photo", blob, true);
				},
				onErreur: (message) => {
					messagePhoto = message;
					rendre();
				}
			}),
			messagePhoto ? el("div", {
				classe: "alerte alerte--attention",
				texte: messagePhoto
			}) : null,
			el("div", {
				classe: "grille grille--2",
				enfants: [champ({
					label: "Nom de famille",
					nom: "nom",
					valeur: brouillon.nom,
					requis: true,
					erreur: erreurs.nom,
					autocomplete: "family-name",
					onInput: (valeur) => modifier("nom", valeur)
				}), champ({
					label: "Prénoms",
					nom: "prenoms",
					valeur: brouillon.prenoms,
					requis: true,
					erreur: erreurs.prenoms,
					autocomplete: "given-name",
					onInput: (valeur) => modifier("prenoms", valeur)
				})]
			}),
			groupeChoix({
				label: "Sexe",
				nom: "sexe",
				options: SEXES,
				valeur: brouillon.sexe,
				erreur: erreurs.sexe,
				deuxColonnes: true,
				onChange: (valeur) => modifier("sexe", valeur, true)
			}),
			el("div", {
				classe: "grille grille--2",
				enfants: [champ({
					label: "Tranche d’âge",
					nom: "tranche_age",
					type: "select",
					options: TRANCHES_AGE,
					valeur: brouillon.tranche_age,
					requis: true,
					erreur: erreurs.tranche_age,
					onChange: (valeur) => modifier("tranche_age", valeur)
				}), el("fieldset", {
					classe: "groupe",
					enfants: [el("legend", {
						classe: "groupe__legende",
						enfants: ["Anniversaire", el("span", {
							classe: "champ__requis",
							texte: "*",
							attrs: { "aria-hidden": "true" }
						})]
					}), el("div", {
						classe: "grille grille--2",
						enfants: [champ({
							label: "Jour",
							nom: "anniversaire_jour",
							type: "select",
							options: jours,
							valeur: brouillon.anniversaire_jour ?? "",
							requis: true,
							erreur: erreurs.anniversaire_jour,
							onChange: (valeur) => modifier("anniversaire_jour", valeur)
						}), champ({
							label: "Mois",
							nom: "anniversaire_mois",
							type: "select",
							options: mois,
							valeur: brouillon.anniversaire_mois ?? "",
							requis: true,
							erreur: erreurs.anniversaire_mois,
							onChange: (valeur) => modifier("anniversaire_mois", valeur)
						})]
					})]
				})]
			}),
			el("div", {
				classe: "grille grille--2",
				enfants: [champ({
					label: "Numéro WhatsApp",
					nom: "whatsapp",
					type: "tel",
					valeur: brouillon.whatsapp,
					requis: true,
					erreur: erreurs.whatsapp,
					placeholder: "07 07 07 07 07",
					inputmode: "tel",
					autocomplete: "tel",
					aide: "Format ivoirien, avec ou sans +225.",
					onInput: (valeur) => modifier("whatsapp", valeur)
				}), champ({
					label: "Deuxième numéro (appel)",
					nom: "telephone_secondaire",
					type: "tel",
					valeur: brouillon.telephone_secondaire,
					erreur: erreurs.telephone_secondaire,
					placeholder: "Facultatif",
					inputmode: "tel",
					onInput: (valeur) => modifier("telephone_secondaire", valeur)
				})]
			}),
			champ({
				label: "Quartier d’habitation à Bouaké",
				nom: "quartier",
				valeur: brouillon.quartier,
				requis: true,
				erreur: erreurs.quartier,
				placeholder: "Ex. Air France",
				suggestions: QUARTIERS_SUGGERES,
				onInput: (valeur) => modifier("quartier", valeur)
			}),
			groupeChoix({
				label: "Présence à Bouaké",
				nom: "presence_bouake",
				options: PRESENCES,
				valeur: brouillon.presence_bouake,
				erreur: erreurs.presence_bouake,
				onChange: (valeur) => modifier("presence_bouake", valeur, true)
			}),
			brouillon.presence_bouake === "demenage" ? champ({
				label: "Ville ou situation actuelle",
				nom: "presence_precision",
				valeur: brouillon.presence_precision,
				requis: true,
				erreur: erreurs.presence_precision,
				onInput: (valeur) => modifier("presence_precision", valeur)
			}) : null,
			champ({
				label: "Raison principale de ta présence",
				nom: "raison_presence",
				type: "select",
				options: RAISONS,
				valeur: brouillon.raison_presence,
				requis: true,
				erreur: erreurs.raison_presence,
				onChange: (valeur) => modifier("raison_presence", valeur, true)
			}),
			brouillon.raison_presence === "autre" ? champ({
				label: "Précise ta situation",
				nom: "raison_precision",
				valeur: brouillon.raison_precision,
				requis: true,
				erreur: erreurs.raison_precision,
				onInput: (valeur) => modifier("raison_precision", valeur)
			}) : null,
			groupeChoix({
				label: "Situation matrimoniale",
				nom: "situation_matrimoniale",
				options: SITUATIONS_MATRIMONIALES,
				valeur: brouillon.situation_matrimoniale,
				erreur: erreurs.situation_matrimoniale,
				deuxColonnes: true,
				onChange: (valeur) => modifier("situation_matrimoniale", valeur, true)
			})
		];
	}
	function contenuEtape2() {
		return [
			champ({
				label: "Ancienneté à l’église",
				nom: "anciennete",
				type: "select",
				options: ANCIENNETES,
				valeur: brouillon.anciennete,
				requis: true,
				erreur: erreurs.anciennete,
				onChange: (valeur) => modifier("anciennete", valeur)
			}),
			groupeChoix({
				label: "Statut spirituel",
				nom: "statut_spirituel",
				options: STATUTS_SPIRITUELS,
				multiple: true,
				valeur: brouillon.statut_spirituel,
				erreur: erreurs.statut_spirituel,
				onChange: (valeurs) => modifier("statut_spirituel", valeurs)
			}),
			groupeChoix({
				label: "Département(s) d’église",
				nom: "departements",
				options: DEPARTEMENTS,
				multiple: true,
				exclusive: "aucun",
				valeur: brouillon.departements,
				erreur: erreurs.departements,
				onChange: (valeurs) => modifier("departements", valeurs)
			}),
			groupeChoix({
				label: "Postes-tu au bureau de la Famille Horeb ?",
				nom: "poste_bureau",
				options: [{
					valeur: "non",
					libelle: "Non, simple membre"
				}, {
					valeur: "oui",
					libelle: "Oui, membre du bureau"
				}],
				valeur: brouillon.poste_bureau ? "oui" : "non",
				deuxColonnes: true,
				onChange: (valeur) => modifier("poste_bureau", valeur === "oui", true)
			}),
			brouillon.poste_bureau ? champ({
				label: "Quel poste ?",
				nom: "poste_bureau_precision",
				valeur: brouillon.poste_bureau_precision,
				requis: true,
				erreur: erreurs.poste_bureau_precision,
				placeholder: "Ex. Trésorier",
				onInput: (valeur) => modifier("poste_bureau_precision", valeur)
			}) : null
		];
	}
	function contenuEtape3() {
		return [
			el("div", {
				classe: "grille grille--2",
				enfants: [champ({
					label: "Situation socio-professionnelle",
					nom: "situation_pro",
					type: "select",
					options: SITUATIONS_PRO,
					valeur: brouillon.situation_pro,
					requis: true,
					erreur: erreurs.situation_pro,
					onChange: (valeur) => modifier("situation_pro", valeur)
				}), champ({
					label: "Niveau d’études atteint",
					nom: "niveau_etudes",
					type: "select",
					options: NIVEAUX_ETUDES,
					valeur: brouillon.niveau_etudes,
					requis: true,
					erreur: erreurs.niveau_etudes,
					onChange: (valeur) => modifier("niveau_etudes", valeur)
				})]
			}),
			el("div", {
				classe: "grille grille--2",
				enfants: [champ({
					label: "Filière ou spécialité",
					nom: "filiere",
					valeur: brouillon.filiere,
					erreur: erreurs.filiere,
					placeholder: "Ex. Droit, Biologie, Coiffure",
					onInput: (valeur) => modifier("filiere", valeur)
				}), champ({
					label: "Établissement ou entreprise",
					nom: "etablissement",
					valeur: brouillon.etablissement,
					erreur: erreurs.etablissement,
					placeholder: "Ex. UAO Bouaké",
					onInput: (valeur) => modifier("etablissement", valeur)
				})]
			}),
			groupeChoix({
				label: "Compétences utiles à la jeunesse",
				nom: "competences",
				options: COMPETENCES,
				multiple: true,
				requis: false,
				valeur: brouillon.competences,
				erreur: erreurs.competences,
				onChange: (valeurs) => modifier("competences", valeurs, valeurs.includes("autre"))
			}),
			brouillon.competences.includes("autre") ? champ({
				label: "Précise ta compétence",
				nom: "competence_autre",
				valeur: brouillon.competence_autre,
				requis: true,
				erreur: erreurs.competence_autre,
				onInput: (valeur) => modifier("competence_autre", valeur)
			}) : null
		];
	}
	function contenuEtape4() {
		const compteur = el("p", {
			classe: `compteur${brouillon.suggestion.length > 1e3 ? " compteur--alerte" : ""}`,
			texte: `${brouillon.suggestion.length} / ${SUGGESTION_MAX} caractères`
		});
		const zoneSuggestion = champ({
			label: "Suggestion ou sujet de prière",
			nom: "suggestion",
			type: "textarea",
			valeur: brouillon.suggestion,
			erreur: erreurs.suggestion,
			rows: 5,
			placeholder: "Facultatif — 1 000 caractères maximum.",
			onInput: (valeur) => {
				modifier("suggestion", valeur);
				compteur.textContent = `${valeur.length} / ${SUGGESTION_MAX} caractères`;
				compteur.classList.toggle("compteur--alerte", valeur.length > SUGGESTION_MAX);
			}
		});
		zoneSuggestion.append(compteur);
		const consentement = el("input", { attrs: {
			type: "checkbox",
			id: "consentement",
			name: "consentement"
		} });
		consentement.checked = brouillon.consentement === true;
		consentement.addEventListener("change", () => {
			modifier("consentement", consentement.checked, true);
		});
		const blocConsentement = el("label", {
			classe: `option${brouillon.consentement ? " option--coche" : ""}`,
			attrs: { for: "consentement" },
			enfants: [consentement, el("span", {
				classe: "option__texte",
				enfants: [el("span", { texte: CONSENTEMENT_TEXTE })]
			})]
		});
		return [
			champ({
				label: "Fréquence de participation",
				nom: "frequence",
				type: "select",
				options: FREQUENCES,
				valeur: brouillon.frequence,
				requis: true,
				erreur: erreurs.frequence,
				onChange: (valeur) => modifier("frequence", valeur)
			}),
			groupeChoix({
				label: "Activités prioritaires souhaitées",
				nom: "activites",
				options: ACTIVITES,
				multiple: true,
				requis: false,
				valeur: brouillon.activites,
				erreur: erreurs.activites,
				onChange: (valeurs) => modifier("activites", valeurs, valeurs.includes("autre"))
			}),
			brouillon.activites.includes("autre") ? champ({
				label: "Précise l’activité souhaitée",
				nom: "activite_autre",
				valeur: brouillon.activite_autre,
				requis: true,
				erreur: erreurs.activite_autre,
				onInput: (valeur) => modifier("activite_autre", valeur)
			}) : null,
			zoneSuggestion,
			el("div", {
				classe: "champ",
				enfants: [blocConsentement, erreurs.consentement ? el("p", {
					classe: "champ__erreur",
					texte: erreurs.consentement
				}) : null]
			})
		];
	}
	function contenu() {
		if (etape === 1) return contenuEtape1();
		if (etape === 2) return contenuEtape2();
		if (etape === 3) return contenuEtape3();
		return contenuEtape4();
	}
	function rendre() {
		vider(racine);
		const actions = el("div", {
			classe: "ligne ligne--droite",
			attrs: { style: "margin-top:1.4rem" }
		});
		if (etape > 1) actions.append(el("button", {
			classe: "btn btn--secondaire",
			attrs: {
				type: "button",
				onclick: reculer,
				disabled: envoiEnCours ? true : null
			},
			enfants: ["Retour"]
		}));
		actions.append(el("button", {
			classe: "btn",
			attrs: {
				type: "button",
				onclick: avancer,
				disabled: envoiEnCours ? true : null
			},
			enfants: [envoiEnCours ? "Envoi…" : etape === TOTAL ? "Valider mon inscription" : "Continuer"]
		}));
		const corps = [
			hero(),
			banniereReprise(),
			erreurs._general ? el("div", {
				classe: "alerte alerte--erreur",
				texte: erreurs._general
			}) : null,
			coquilleEtape({
				numero: etape,
				total: TOTAL,
				titre: TITRES[etape],
				intro: INTROS[etape],
				contenu: el("div", {
					classe: "pile",
					enfants: enfantsFiltres(contenu())
				}),
				actions
			}),
			el("p", {
				classe: "muet petit",
				attrs: { style: "margin-top:0.9rem;text-align:center" },
				texte: "Tes réponses sont enregistrées automatiquement sur cet appareil jusqu’à l’envoi."
			})
		];
		if (retourAdmin) corps.push(el("p", {
			classe: "muet petit",
			attrs: { style: "text-align:center" },
			enfants: [el("a", {
				texte: "Annuler et revenir à l’annuaire",
				attrs: { href: "#/admin" }
			})]
		}));
		monterCoquille({
			racine,
			enfants: corps,
			etroit: true
		});
	}
	function enfantsFiltres(liste) {
		return liste.filter((element) => element !== null && element !== void 0 && element !== false);
	}
	async function demarrer() {
		try {
			const existant = await store.chargerBrouillon();
			if (existant && (existant.nom || existant.prenoms || existant.photo)) {
				brouillon = {
					...brouillonVide(),
					...existant
				};
				restaure = true;
			}
		} catch (_) {}
		rendre();
	}
	demarrer();
}
// src/ui/effets.js
/**
* Effets visuels additifs, sans dépendance.
*
* Deux composants JS, sans modifier aucun nœud rendu par les pages :
*  - reflet souris : pose `--mx` / `--my` sur `.carte` (lumière + spotlight) ;
*  - inclinaison 3D : pose `--rx` / `--ry` sur `.fx-3d` (`rotateX`/`rotateY`).
*
* Tout est délégué au document. Respecte `prefers-reduced-motion`.
*/
var REDUIT = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var SELECTEUR = ".carte, .fx-3d";
/**
* Active les effets globaux une seule fois.
* @returns {() => void} fonction de nettoyage
*/
function demarrerEffets() {
	if (typeof document === "undefined" || typeof window === "undefined") return () => {};
	const racine = document.documentElement;
	racine.classList.add("fx-pret");
	/** @param {PointerEvent} evenement */
	const surPointeur = (evenement) => {
		if (REDUIT()) return;
		const cible = evenement.target instanceof Element ? evenement.target.closest(SELECTEUR) : null;
		if (!cible) return;
		const rect = cible.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) return;
		const px = (evenement.clientX - rect.left) / rect.width;
		const py = (evenement.clientY - rect.top) / rect.height;
		cible.style.setProperty("--mx", `${px * 100}%`);
		cible.style.setProperty("--my", `${py * 100}%`);
		cible.classList.add("fx-eclaire");
		if (cible.classList.contains("fx-3d")) {
			cible.style.setProperty("--rx", `${(.5 - py) * 16}deg`);
			cible.style.setProperty("--ry", `${(px - .5) * 18}deg`);
			cible.classList.add("fx-3d-actif");
		}
	};
	/** @param {PointerEvent} evenement */
	const sortirPointeur = (evenement) => {
		const cible = evenement.target instanceof Element ? evenement.target.closest(SELECTEUR) : null;
		if (!cible) return;
		cible.classList.remove("fx-eclaire");
		cible.classList.remove("fx-3d-actif");
		cible.style.setProperty("--rx", "0deg");
		cible.style.setProperty("--ry", "0deg");
	};
	document.addEventListener("pointermove", surPointeur, { passive: true });
	document.addEventListener("pointerout", sortirPointeur, { passive: true });
	return () => {
		document.removeEventListener("pointermove", surPointeur);
		document.removeEventListener("pointerout", sortirPointeur);
		racine.classList.remove("fx-pret");
	};
}
// src/ui/scene3d.js
/**
* Composant 3D + vectoriel additif, sans dépendance ni CDN.
*
* `scene3d()` construit une scène CSS 3D (grille en perspective, orbes
* `translateZ`, `preserve-3d`) et une couche SVG vectorielle animée
* (`stroke-dasharray` / `stroke-dashoffset`, `fx-draw`, `fx-dash`,
* `fx-spin`, `fx-pulse-ring`). Insérée dans `.fond-vivant`.
*
* Totalement `aria-hidden`, `pointer-events:none`, désactivée sous
* `prefers-reduced-motion`. Aucune incidence sur le contenu ni sur les
* tests. Dimensions explicites sur le SVG (pas de décalage de mise en page).
*/
var SVG_NS = "http://www.w3.org/2000/svg";
/** @param {string} tag @param {Record<string,string>} attrs @param {string} [d] */
function noeudSvg(tag, attrs, d) {
	const noeud = document.createElementNS(SVG_NS, tag);
	for (const [cle, valeur] of Object.entries(attrs)) noeud.setAttribute(cle, valeur);
	if (d) noeud.setAttribute("d", d);
	return noeud;
}
/** Couche SVG vectorielle animée. */
function svgVectoriel() {
	const svg = noeudSvg("svg", {
		class: "fx-vector-bg",
		viewBox: "0 0 1200 800",
		width: "1200",
		height: "800",
		preserveAspectRatio: "none",
		"aria-hidden": "true",
		focusable: "false"
	});
	svg.append(noeudSvg("path", {
		class: "fx-draw",
		stroke: "var(--color-vert)",
		"stroke-width": "1.5",
		fill: "none",
		opacity: "0.5"
	}, "M-20 700 C 250 560, 450 760, 700 620 S 1150 460, 1240 300"), noeudSvg("path", {
		class: "fx-draw fx-draw--lent",
		stroke: "var(--color-bleu)",
		"stroke-width": "1.5",
		fill: "none",
		opacity: "0.4"
	}, "M-20 120 C 260 240, 520 40, 760 180 S 1120 300, 1240 150"), noeudSvg("circle", {
		class: "svg-anim--pulse",
		cx: "1080",
		cy: "120",
		r: "46",
		fill: "none",
		stroke: "var(--color-orange)",
		"stroke-width": "2",
		opacity: "0.45"
	}), noeudSvg("circle", {
		class: "svg-anim--pulse svg-anim--lent",
		cx: "120",
		cy: "680",
		r: "58",
		fill: "none",
		stroke: "var(--color-vert)",
		"stroke-width": "2",
		opacity: "0.4"
	}));
	const roue = noeudSvg("g", {
		class: "svg-anim--spin",
		transform: "translate(1080 660)",
		opacity: "0.45"
	});
	roue.append(noeudSvg("circle", {
		r: "34",
		fill: "none",
		stroke: "var(--color-bleu)",
		"stroke-width": "2"
	}), noeudSvg("path", {
		d: "M0-34 L0 34 M-34 0 L34 0 M-24-24 L24 24 M-24 24 L24-24",
		stroke: "var(--color-bleu)",
		"stroke-width": "1.5",
		fill: "none"
	}));
	svg.append(roue);
	return svg;
}
/** Scène CSS 3D + vectorielle. */
function scene3d() {
	const scene = document.createElement("div");
	scene.className = "fx-3d-scene";
	scene.setAttribute("aria-hidden", "true");
	const grille = document.createElement("div");
	grille.className = "fx-3d-grille";
	const orbeA = document.createElement("div");
	orbeA.className = "fx-3d-orbe fx-3d-orbe--a";
	const orbeB = document.createElement("div");
	orbeB.className = "fx-3d-orbe fx-3d-orbe--b";
	scene.append(grille, orbeA, orbeB, svgVectoriel());
	return scene;
}
// src/main.js
var racine = document.getElementById("app");
var store = setStore(creerStoreApi());
var fondVivant = document.createElement("div");
fondVivant.className = "fond-vivant";
fondVivant.setAttribute("aria-hidden", "true");
fondVivant.append(scene3d());
document.body.prepend(fondVivant);
demarrerEffets();
store.init().catch((erreur) => {
	console.error("[J-Connect] Initialisation du stockage impossible :", erreur);
});
/** Enveloppe une page responsable derrière le verrou local. */
function protege(monterPage) {
	return async ({ parametres }) => {
		if (!estDebloque()) {
			monterAdminLogin({
				racine,
				store,
				onSucces: () => window.dispatchEvent(new Event("hashchange"))
			});
			return;
		}
		if (!await sessionServeur()) {
			monterAdminLogin({
				racine,
				store,
				onSucces: () => window.dispatchEvent(new Event("hashchange"))
			});
			return;
		}
		toucherSession();
		monterPage({ parametres });
	};
}
function terminerInscription(membre) {
	try {
		sessionStorage.setItem("jconnect.dernier", JSON.stringify({
			id: membre.id,
			code: membre.code,
			nom: membre.nom,
			prenoms: membre.prenoms
		}));
	} catch (_) {}
	naviguer("/merci");
}
demarrerRouteur({
	racine,
	routes: {
		"/": () => monterInscription({
			racine,
			store,
			onTermine: terminerInscription
		}),
		"/merci": () => monterConfirmation({ racine }),
		"/admin": protege(() => monterAdminListe({
			racine,
			store
		})),
		"/admin/fiche/:id": protege(({ parametres }) => monterAdminFiche({
			racine,
			store,
			id: parametres.id
		})),
		"/admin/reglages": protege(() => monterAdminReglages({
			racine,
			store
		}))
	},
	nonTrouve: () => {
		racine.innerHTML = "";
		const principal = document.createElement("main");
		principal.className = "conteneur conteneur--etroit";
		principal.innerHTML = `
      <div class="carte etat-vide">
        <strong>Page introuvable</strong>
        <p>Le lien demandé n’existe pas ou a changé.</p>
        <a class="btn" href="#/">Revenir au formulaire</a>
      </div>`;
		racine.append(principal);
	}
});
export { libelle as _, ANCIENNETES as a, FREQUENCES as c, RAISONS as d, SEXES as f, TRANCHES_AGE as g, STATUTS_SPIRITUELS as h, ACTIVITES as i, NIVEAUX_ETUDES as l, SITUATIONS_PRO as m, SUGGESTION_MAX as n, COMPETENCES as o, SITUATIONS_MATRIMONIALES as p, formaterAnniversaire as r, DEPARTEMENTS as s, __vitePreload as t, PRESENCES as u };
