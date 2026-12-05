import { _ as libelle, a as ANCIENNETES, c as FREQUENCES, d as RAISONS, f as SEXES, g as TRANCHES_AGE, h as STATUTS_SPIRITUELS, i as ACTIVITES, l as NIVEAUX_ETUDES, m as SITUATIONS_PRO, n as SUGGESTION_MAX, o as COMPETENCES, p as SITUATIONS_MATRIMONIALES, r as formaterAnniversaire, s as DEPARTEMENTS, t as __vitePreload, u as PRESENCES } from "./index-CSCKw7Zv.js";
// \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod, mod.exports), cb = null), mod.exports);
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) {
			desc = __getOwnPropDesc(from, key);
			__defProp(to, key, {
				get: desc && desc.get && !desc.configurable ? desc.get : () => from[key],
				enumerable: !desc || desc.enumerable
			});
		}
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, { get: (a, b) => (typeof require !== "undefined" ? require : a)[b] }) : x)(function(x) {
	if (typeof require !== "undefined") return require.apply(this, arguments);
	throw Error("Calling `require` for \"" + x + "\" in an environment that doesn't expose the `require` function. See https://rolldown.rs/in-depth/bundling-cjs#require-external-modules for more details.");
});
// src/lib/excel.js
/** Définition des 25 colonnes du classeur Excel. */
var COLONNES = [
	{
		cle: "numero",
		titre: "N°",
		largeur: 10
	},
	{
		cle: "photo",
		titre: "Photo",
		largeur: 18
	},
	{
		cle: "nom",
		titre: "Nom",
		largeur: 20
	},
	{
		cle: "prenoms",
		titre: "Prénoms",
		largeur: 22
	},
	{
		cle: "sexe",
		titre: "Sexe",
		largeur: 12
	},
	{
		cle: "anniversaire",
		titre: "Anniv.",
		largeur: 14
	},
	{
		cle: "tranche_age",
		titre: "Tranche",
		largeur: 14
	},
	{
		cle: "whatsapp",
		titre: "WhatsApp",
		largeur: 24
	},
	{
		cle: "telephone_secondaire",
		titre: "Tel 2",
		largeur: 16
	},
	{
		cle: "quartier",
		titre: "Quartier",
		largeur: 24
	},
	{
		cle: "presence",
		titre: "Présence",
		largeur: 24
	},
	{
		cle: "raison",
		titre: "Raison",
		largeur: 24
	},
	{
		cle: "situation_matrimoniale",
		titre: "Situation",
		largeur: 22
	},
	{
		cle: "anciennete",
		titre: "Ancienneté",
		largeur: 18
	},
	{
		cle: "statut_spirituel",
		titre: "Statut",
		largeur: 24
	},
	{
		cle: "departements",
		titre: "Dépts",
		largeur: 24
	},
	{
		cle: "poste_bureau",
		titre: "Poste",
		largeur: 18
	},
	{
		cle: "situation_pro",
		titre: "Situation pro",
		largeur: 24
	},
	{
		cle: "niveau_etudes",
		titre: "Niveau",
		largeur: 20
	},
	{
		cle: "filiere",
		titre: "Filière",
		largeur: 22
	},
	{
		cle: "etablissement",
		titre: "Établissement",
		largeur: 28
	},
	{
		cle: "competences",
		titre: "Compétences",
		largeur: 24
	},
	{
		cle: "frequence",
		titre: "Fréq.",
		largeur: 14
	},
	{
		cle: "activites",
		titre: "Activités",
		largeur: 24
	},
	{
		cle: "suggestion",
		titre: "Suggestion",
		largeur: 30
	}
];
var fusionPrecision = (texte, precision) => precision ? `${texte} — ${precision}` : texte;
/** Renvoie la valeur texte d'une cellule pour un membre et une clé de colonne. */
function texteCellule(membre, cle) {
	const m = membre || {};
	switch (cle) {
		case "numero": return String(m.numero ?? "");
		case "photo": return null;
		case "nom": return String(m.nom ?? "");
		case "prenoms": return String(m.prenoms ?? "");
		case "sexe": return m.sexe ? libelle(SEXES, m.sexe) : "";
		case "anniversaire": return m.anniversaire_jour && m.anniversaire_mois ? formaterAnniversaire(m.anniversaire_jour, m.anniversaire_mois) : "";
		case "tranche_age": return libelle(TRANCHES_AGE, m.tranche_age);
		case "whatsapp": return String(m.whatsapp ?? "");
		case "telephone_secondaire": return String(m.telephone_secondaire ?? "");
		case "quartier": return String(m.quartier ?? "");
		case "presence": return fusionPrecision(libelle(PRESENCES, m.presence_bouake), m.presence_precision);
		case "raison": return fusionPrecision(libelle(RAISONS, m.raison_presence), m.raison_precision);
		case "situation_matrimoniale": return libelle(SITUATIONS_MATRIMONIALES, m.situation_matrimoniale);
		case "anciennete": return libelle(ANCIENNETES, m.anciennete);
		case "statut_spirituel": return (m.statut_spirituel ?? []).map((v) => libelle(STATUTS_SPIRITUELS, v)).join(", ");
		case "departements": return (m.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)).join(", ");
		case "poste_bureau":
			if (m.poste_bureau === true) return fusionPrecision("Oui", m.poste_bureau_precision);
			return "Non";
		case "situation_pro": return libelle(SITUATIONS_PRO, m.situation_pro);
		case "niveau_etudes": return libelle(NIVEAUX_ETUDES, m.niveau_etudes);
		case "filiere": return String(m.filiere ?? "");
		case "etablissement": return String(m.etablissement ?? "");
		case "competences": return (m.competences ?? []).map((v) => libelle(COMPETENCES, v)).join(", ");
		case "frequence": return libelle(FREQUENCES, m.frequence);
		case "activites": return (m.activites ?? []).map((v) => libelle(ACTIVITES, v)).join(", ");
		case "suggestion": return String(m.suggestion ?? "").slice(0, SUGGESTION_MAX);
		default: return "";
	}
}
/** Construit les lignes (une entrée par membre, une cellule par colonne). */
function construireLignes(membres = []) {
	return membres.map((membre) => COLONNES.map((colonne) => texteCellule(membre, colonne.cle)));
}
var MARQUE = "JADCI Béthel — Famille Horeb";
async function blobVersBase64(blob) {
	if (typeof blob === "string") return blob;
	if (!blob || typeof blob.arrayBuffer !== "function") return null;
	const octets = new Uint8Array(await blob.arrayBuffer());
	let binaire = "";
	for (let i = 0; i < octets.length; i += 32768) binaire += String.fromCharCode(...octets.subarray(i, i + 32768));
	return `data:${blob.type || "image/jpeg"};base64,${btoa(binaire)}`;
}
function habillerFeuille(feuille, membres, dateExport, { paysage = true } = {}) {
	feuille.properties.defaultRowHeight = 20;
	feuille.views = [{
		state: "frozen",
		ySplit: 4
	}];
	feuille.pageSetup = {
		orientation: paysage ? "landscape" : "portrait",
		fitToPage: true,
		fitToWidth: 1,
		fitToHeight: 0,
		printTitlesRow: "4:4",
		margins: {
			left: .4,
			right: .4,
			top: .5,
			bottom: .5,
			header: .2,
			footer: .2
		}
	};
	feuille.headerFooter.oddFooter = `&L${MARQUE}&RPage &P / &N`;
	feuille.getCell("A1").value = MARQUE;
	feuille.getCell("A1").font = {
		size: 16,
		bold: true,
		color: { argb: "FF1F5A3D" }
	};
	feuille.mergeCells(1, 1, 1, COLONNES.length);
	feuille.getCell("A2").value = `Annuaire J-Connect · ${dateExport} · ${membres.length} membre${membres.length > 1 ? "s" : ""}`;
	feuille.getCell("A2").font = {
		size: 10,
		color: { argb: "FF6B6B6B" }
	};
	feuille.mergeCells(2, 1, 2, COLONNES.length);
	feuille.getRow(1).height = 26;
}
/**
* Génère le classeur Excel complet (trois onglets, photos intégrées).
* @param {Record<string, any>[]} [membres]
* @param {{dateExport?: string, onProgression?: (fait: number, total: number) => void}} [options]
* @returns {Promise<ArrayBuffer>}
*/
async function genererClasseur(membres = [], { dateExport = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), onProgression = () => {} } = {}) {
	const module = await __vitePreload(() => import("./exceljs.min-DxOlkmvb.js").then((m) => /* @__PURE__ */ __toESM(m.default, 1)), []);
	const classeur = new (module.default ?? module).Workbook();
	classeur.creator = "J-Connect";
	classeur.created = /* @__PURE__ */ new Date();
	const collateur = new Intl.Collator("fr", {
		sensitivity: "base",
		numeric: true
	});
	const parNumero = [...membres].sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
	const alphabetique = [...membres].sort((a, b) => collateur.compare(a.nom ?? "", b.nom ?? "") || collateur.compare(a.prenoms ?? "", b.prenoms ?? ""));
	let photosFaites = 0;
	const totalPhotos = membres.filter((m) => m.photo).length;
	async function remplir(nom, liste) {
		const feuille = classeur.addWorksheet(nom, { properties: { tabColor: { argb: "FF1F5A3D" } } });
		feuille.columns = COLONNES.map((colonne) => ({
			header: colonne.titre,
			key: colonne.cle,
			width: colonne.largeur
		}));
		habillerFeuille(feuille, liste, dateExport);
		const entetes = feuille.getRow(4);
		entetes.values = COLONNES.map((colonne) => colonne.titre);
		entetes.height = 22;
		entetes.eachCell((cellule) => {
			cellule.font = {
				bold: true,
				color: { argb: "FFFFFFFF" }
			};
			cellule.fill = {
				type: "pattern",
				pattern: "solid",
				fgColor: { argb: "FF1F5A3D" }
			};
			cellule.alignment = {
				vertical: "middle",
				horizontal: "center",
				wrapText: true
			};
			cellule.border = { bottom: {
				style: "thin",
				color: { argb: "FF1F5A3D" }
			} };
		});
		construireLignes(liste).forEach((valeurs, index) => {
			const ligne = feuille.getRow(5 + index);
			ligne.values = valeurs;
			ligne.height = 62;
			if (index % 2 === 1) ligne.eachCell((cellule) => {
				cellule.fill = {
					type: "pattern",
					pattern: "solid",
					fgColor: { argb: "FFFBF7EF" }
				};
			});
			ligne.eachCell((cellule) => {
				cellule.alignment = {
					vertical: "middle",
					wrapText: true,
					shrinkToFit: true
				};
				cellule.border = { bottom: {
					style: "hair",
					color: { argb: "FFDCEBDF" }
				} };
			});
		});
		feuille.autoFilter = {
			from: {
				row: 4,
				column: 1
			},
			to: {
				row: 4,
				column: COLONNES.length
			}
		};
		for (let index = 0; index < liste.length; index += 1) {
			const membre = liste[index];
			if (!membre.photo) continue;
			try {
				const dataUrl = await blobVersBase64(membre.photo);
				if (!dataUrl) continue;
				const extension = /png/i.test(membre.photo.type ?? "") ? "png" : "jpeg";
				const imageId = classeur.addImage({
					base64: dataUrl,
					extension
				});
				feuille.addImage(imageId, {
					tl: {
						col: 1.08,
						row: 4 + index + .08
					},
					ext: {
						width: 74,
						height: 74
					},
					editAs: "oneCell"
				});
				photosFaites += 1;
				onProgression(photosFaites, totalPhotos);
			} catch (_) {}
		}
		return feuille;
	}
	await remplir("Par numéro", parNumero);
	await remplir("Alphabétique", alphabetique);
	const imprimable = classeur.addWorksheet("Annuaire imprimable", { properties: { tabColor: { argb: "FF1D7FA8" } } });
	imprimable.columns = [
		{
			header: "Photo",
			key: "photo",
			width: 16
		},
		{
			header: "N°",
			key: "numero",
			width: 12
		},
		{
			header: "Nom et prénoms",
			key: "nom",
			width: 30
		},
		{
			header: "Quartier",
			key: "quartier",
			width: 22
		},
		{
			header: "Département(s)",
			key: "departements",
			width: 28
		},
		{
			header: "WhatsApp",
			key: "whatsapp",
			width: 22
		}
	];
	habillerFeuille(imprimable, parNumero, dateExport, { paysage: false });
	const entetesImprimable = imprimable.getRow(4);
	entetesImprimable.values = [
		"Photo",
		"N°",
		"Nom et prénoms",
		"Quartier",
		"Département(s)",
		"WhatsApp"
	];
	entetesImprimable.eachCell((cellule) => {
		cellule.font = {
			bold: true,
			color: { argb: "FFFFFFFF" }
		};
		cellule.fill = {
			type: "pattern",
			pattern: "solid",
			fgColor: { argb: "FF1D7FA8" }
		};
		cellule.alignment = {
			vertical: "middle",
			horizontal: "center"
		};
	});
	parNumero.forEach((membre, index) => {
		const ligne = imprimable.getRow(5 + index);
		ligne.values = [
			null,
			membre.numero ?? "",
			`${membre.prenoms ?? ""} ${membre.nom ?? ""}`.trim(),
			membre.quartier ?? "",
			(membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)).join(", "),
			membre.whatsapp ?? ""
		];
		ligne.height = 58;
		ligne.eachCell((cellule) => {
			cellule.alignment = {
				vertical: "middle",
				wrapText: true
			};
			cellule.border = { bottom: {
				style: "hair",
				color: { argb: "FFDCEBDF" }
			} };
		});
	});
	return classeur.xlsx.writeBuffer();
}
export { genererClasseur, __require as n, __commonJSMin as t };
