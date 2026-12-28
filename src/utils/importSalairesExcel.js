// Import Excel des salariés (option « Import Excel RH »). Contrôle à l'écran ; le serveur revérifie tout.
import * as XLSX from 'xlsx';
import { normaliser, lireNombre } from './importPaieExcel';

export const COLONNES_SALARIES = [
  { key: 'nom', titre: 'Nom', requis: true, aide: 'Nom de famille', alias: ['nom de famille'] },
  { key: 'prenom', titre: 'Prénom', aide: 'Prénom(s)', alias: ['prenoms'] },
  { key: 'sexe', titre: 'Sexe', aide: 'M ou F', alias: ['genre'] },
  { key: 'cin', titre: 'CIN', aide: 'Numéro de carte d\'identité', alias: ['n cin', 'cin n'] },
  { key: 'numero_cnaps', titre: 'N° CNaPS', aide: 'Numéro CNaPS du salarié', alias: ['numero cnaps', 'cnaps', 'n cnaps'] },
  { key: 'date_naissance', titre: 'Date de naissance', aide: 'JJ/MM/AAAA ou AAAA-MM-JJ', alias: ['naissance', 'ne le'] },
  { key: 'telephone', titre: 'Téléphone', aide: '', alias: ['tel', 'telephone'] },
  { key: 'email', titre: 'E-mail', aide: 'Adresse e-mail du salarié (mails de congés, avances…)', alias: ['email', 'mail', 'courriel'] },
  { key: 'adresse', titre: 'Adresse', aide: '', alias: [] },
  { key: 'fonction', titre: 'Fonction', aide: 'Poste occupé', alias: ['poste'] },
  { key: 'categorie', titre: 'Catégorie', aide: 'Catégorie professionnelle', alias: ['categorie professionnelle'] },
  { key: 'type_contrat', titre: 'Type de contrat', aide: 'CDI, CDD, STAGE ou INTERIM (vide = CDI)', alias: ['contrat', 'type contrat'] },
  { key: 'date_embauche', titre: 'Date d\'embauche', requis: true, aide: 'JJ/MM/AAAA ou AAAA-MM-JJ', alias: ['embauche', 'date embauche'] },
  { key: 'salaire_base', titre: 'Salaire de base (Ar)', requis: true, aide: 'Montant mensuel en Ariary', alias: ['salaire', 'salaire base', 'salaire de base'] },
  { key: 'nb_jours_mois', titre: 'Jours par mois', aide: 'Vide = 30', alias: ['nb jours mois', 'jours mois'] },
  { key: 'nb_heures_mois', titre: 'Heures par mois', aide: 'Vide = 173,33', alias: ['nb heures mois', 'heures mois'] },
  { key: 'nb_enfants', titre: 'Nombre d\'enfants', aide: 'Enfants à charge (réduction d\'IRSA)', alias: ['enfants', 'nb enfants', 'enfants a charge'] },
  { key: 'valeur_panier_repas', titre: 'Panier repas / jour (Ar)', aide: 'Valeur d\'un panier repas', alias: ['panier', 'panier repas', 'valeur panier repas'] },
  { key: 'valeur_transport', titre: 'Transport / jour (Ar)', aide: 'Valeur d\'un jour de transport', alias: ['transport', 'valeur transport'] },
  { key: 'mode_paiement', titre: 'Mode de paiement', aide: 'Virement bancaire, Espèces, Mvola, Orange money, Airtel money, Chèque…', alias: ['mode paiement', 'paiement'] }
];

const INDEX = (() => {
  const m = new Map();
  COLONNES_SALARIES.forEach(c => [c.key.replace(/_/g, ' '), c.titre, ...c.alias].forEach(a => m.set(normaliser(a), c.key)));
  return m;
})();
const ALIAS_MATRICULE = new Set(['matricule']);

const pad = n => String(n).padStart(2, '0');

// Date Excel (numéro de série, objet Date, JJ/MM/AAAA, AAAA-MM-JJ) → AAAA-MM-JJ ; '' si vide ; null si illisible
export function lireDate(v) {
  if (v === undefined || v === null || String(v).trim() === '') return '';
  let a, m, j;
  if (v instanceof Date) { a = v.getFullYear(); m = v.getMonth() + 1; j = v.getDate(); }
  else if (typeof v === 'number') {
    const d = XLSX.SSF.parse_date_code(v);
    if (!d) return null;
    a = d.y; m = d.m; j = d.d;
  } else {
    const t = String(v).trim();
    let r;
    if ((r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { a = +r[1]; m = +r[2]; j = +r[3]; }
    else if ((r = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) { j = +r[1]; m = +r[2]; a = +r[3]; }
    else return null;
  }
  const iso = `${a}-${pad(m)}-${pad(j)}`;
  const verif = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(verif.getTime()) || verif.toISOString().slice(0, 10) !== iso ? null : iso;
}

/**
 * Transforme les lignes lues dans l'Excel en lignes à envoyer + liste de problèmes visibles avant l'envoi.
 * @returns {{ lignes: object[], problemes: {ligne:number, raison:string}[], colonnesIgnorees: string[], erreurFatale: string|null }}
 */
export function preparerLignesSalaries(rows) {
  const res = { lignes: [], problemes: [], colonnesIgnorees: [], erreurFatale: null };
  if (!rows || rows.length === 0) { res.erreurFatale = 'Le fichier est vide.'; return res; }
  const entetes = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const colMap = {};
  entetes.forEach(h => {
    const n = normaliser(h);
    if (INDEX.has(n)) colMap[h] = INDEX.get(n);
    else if (!ALIAS_MATRICULE.has(n)) res.colonnesIgnorees.push(h);
  });
  const cles = new Set(Object.values(colMap));
  const manquantes = COLONNES_SALARIES.filter(c => c.requis && !cles.has(c.key)).map(c => c.titre);
  if (manquantes.length) { res.erreurFatale = `Colonne(s) obligatoire(s) introuvable(s) : ${manquantes.join(', ')}. Utilise la matrice téléchargeable.`; return res; }

  rows.forEach((row, idx) => {
    const numero = idx + 2;
    const l = { _ligne: numero };
    let vide = true;
    Object.entries(colMap).forEach(([h, cle]) => {
      const v = row[h];
      if (String(v ?? '').trim() !== '') vide = false;
      if (cle === 'date_naissance' || cle === 'date_embauche') {
        const d = lireDate(v);
        if (d === null) res.problemes.push({ ligne: numero, raison: `${h} illisible (« ${v} »)` });
        l[cle] = d || '';
      } else if (['salaire_base', 'nb_jours_mois', 'nb_heures_mois', 'nb_enfants', 'valeur_panier_repas', 'valeur_transport'].includes(cle)) {
        const n = lireNombre(v);
        if (n !== null && (Number.isNaN(n) || n < 0)) res.problemes.push({ ligne: numero, raison: `${h} invalide (« ${v} »)` });
        l[cle] = n === null || Number.isNaN(n) ? '' : n;
      } else {
        l[cle] = v === undefined || v === null ? '' : String(v).trim();
      }
    });
    if (vide) return; // ligne entièrement vide
    if (!l.nom) res.problemes.push({ ligne: numero, raison: 'Nom manquant' });
    if (!l.date_embauche && !res.problemes.some(p => p.ligne === numero && /Date d'embauche/i.test(p.raison))) res.problemes.push({ ligne: numero, raison: "Date d'embauche manquante" });
    if (!(Number(l.salaire_base) > 0)) res.problemes.push({ ligne: numero, raison: 'Salaire de base manquant ou invalide' });
    res.lignes.push(l);
  });
  if (res.lignes.length === 0) res.erreurFatale = 'Aucune ligne de salarié trouvée dans le fichier.';
  return res;
}

export function telechargerMatriceSalaries() {
  const entetes = COLONNES_SALARIES.map(c => c.titre + (c.requis ? ' *' : ''));
  const exemple = ['Rakoto', 'Jean', 'M', '101 111 222 333', '123456789', '1990-05-12', '034 00 000 00', 'jean@exemple.mg', 'Lot 12 Antananarivo', 'Comptable', 'Cadre moyen', 'CDI', '2026-01-05', 600000, 30, 173.33, 2, 5000, 3000, 'Virement bancaire'];
  const feuille = XLSX.utils.aoa_to_sheet([entetes, exemple]);
  feuille['!cols'] = entetes.map(h => ({ wch: Math.max(14, h.length + 2) }));
  const notice = [
    ['MATRICE D\'IMPORT DES SALARIÉS'], [''],
    ['Règles'],
    ['1. La ligne 2 est un EXEMPLE : remplace-la ou supprime-la. Ne change ni l\'ordre ni le nom des colonnes.'],
    ['2. Les colonnes marquées * sont obligatoires : Nom, Date d\'embauche, Salaire de base.'],
    ['3. Le matricule (EMP-001, EMP-002…) est attribué par l\'outil : ne le saisis pas.'],
    ['4. Un salarié déjà enregistré (même nom, prénom et date d\'embauche) est ignoré : tu peux réimporter un fichier sans créer de doublons.'],
    ['5. Dates : JJ/MM/AAAA ou AAAA-MM-JJ. Montants en Ariary, sans symbole.'],
    ['6. Les cadres se créent depuis l\'onglet Cadres (indemnités et avantages en nature spécifiques).'],
    [''], ['Colonne', 'Contenu attendu'],
    ...COLONNES_SALARIES.map(c => [c.titre + (c.requis ? ' *' : ''), c.aide])
  ];
  const fn = XLSX.utils.aoa_to_sheet(notice);
  fn['!cols'] = [{ wch: 30 }, { wch: 90 }];
  const classeur = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(classeur, feuille, 'Salaries');
  XLSX.utils.book_append_sheet(classeur, fn, 'Notice');
  XLSX.writeFile(classeur, 'matrice-import-salaries.xlsx');
}
