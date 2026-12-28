// Import Excel des valeurs de paie du mois (option « Import Excel RH », activée par le superadmin).
// Le fichier remplit le tableau « Fiches de paie en masse » : les calculs restent ceux de l'outil (aucun calcul ici).
import * as XLSX from 'xlsx';

// Colonnes attendues dans l'Excel (clé = champ du tableau en masse). « alias » : intitulés acceptés en plus de la clé.
export const COLONNES_PAIE = [
  { key: 'nb_jours_travailles', titre: 'Jours travaillés', aide: 'Jours payés du mois (laisser vide = jours du mois − congés − absences)', alias: ['jours trav', 'jours travailles', 'nb jours travailles'] },
  { key: 'nb_jours_conge', titre: 'Congés (jours)', aide: 'Jours de congé payé pris dans le mois', alias: ['conges', 'conge', 'jours de conge', 'nb jours conge'] },
  { key: 'nb_jours_absence', titre: 'Absences (jours)', aide: 'Jours d\'absence injustifiée (retenue sur salaire)', alias: ['absences', 'absence', 'nb jours absence'] },
  { key: 'nb_jours_absence_justifiee', titre: 'Absences justifiées (jours)', aide: 'Jours d\'absence justifiée (payés, ligne à part sur la fiche)', alias: ['abs justif', 'absences justifiees', 'absence justifiee', 'nb jours absence justifiee'] },
  { key: 'nb_jours_panier_repas', titre: 'Panier repas (jours)', aide: 'Nombre de jours de panier repas', alias: ['panier', 'panier repas', 'jours panier', 'nb jours panier repas'] },
  { key: 'nb_jours_transport', titre: 'Transport (jours)', aide: 'Nombre de jours de transport', alias: ['transport', 'jours transport', 'nb jours transport'] },
  { key: 'nb_heures_sup_130', titre: 'Heures sup 130%', aide: 'Heures supplémentaires majorées à 30 %', alias: ['h sup 130', 'heures sup 130', 'hs 130', 'nb heures sup 130'] },
  { key: 'nb_heures_sup_150', titre: 'Heures sup 150%', aide: 'Heures supplémentaires majorées à 50 %', alias: ['h sup 150', 'heures sup 150', 'hs 150', 'nb heures sup 150'] },
  { key: 'nb_heures_ferie', titre: 'Heures jours fériés', aide: 'Heures travaillées un jour férié', alias: ['h ferie', 'heures ferie', 'heures feries', 'nb heures ferie'] },
  { key: 'autre_indemnite', titre: 'Autre indemnité (Ar)', aide: 'Montant en Ariary', alias: ['autre ind', 'autre indemnite', 'indemnite'] },
  { key: 'prime', titre: 'Prime (Ar)', aide: 'Montant en Ariary', alias: ['prime'] },
  { key: 'prime_exceptionnelle', titre: 'Prime exceptionnelle (Ar)', aide: 'Montant en Ariary', alias: ['prime excep', 'prime exceptionnelle'] },
  { key: 'acompte', titre: 'Acompte (Ar)', aide: 'Montant en Ariary déjà versé dans le mois', alias: ['acompte', 'acomptes'] },
  { key: 'avance_sur_salaire', titre: 'Avance à retenir (Ar)', aide: 'Montant à retenir ce mois (laisser vide = retenue déjà prévue dans l\'onglet Avances)', alias: ['avance', 'avances', 'avance sur salaire', 'retenue avance'] }
];
const DECIMALES_AUTORISEES = new Set(['nb_jours_travailles', 'nb_jours_conge', 'nb_jours_absence', 'nb_jours_absence_justifiee', 'nb_jours_panier_repas', 'nb_jours_transport', 'nb_heures_sup_130', 'nb_heures_sup_150', 'nb_heures_ferie']);

// Colonnes utilisables pour un stagiaire (comme dans le tableau)
export const COLONNES_STAGE = ['nb_jours_travailles', 'nb_jours_panier_repas', 'nb_jours_transport', 'autre_indemnite', 'acompte'];

// Normalise un intitulé : sans accents, en minuscules, sans ponctuation
export function normaliser(texte) {
  return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

const INDEX_COLONNES = (() => {
  const m = new Map();
  COLONNES_PAIE.forEach(c => {
    [c.key.replace(/_/g, ' '), c.titre, ...c.alias].forEach(a => m.set(normaliser(a), c.key));
  });
  return m;
})();
const ALIAS_MATRICULE = new Set(['matricule', 'mat', 'code employe', 'code salarie', 'n matricule', 'no matricule']);
const COLONNES_INFO = new Set(['nom', 'prenom', 'nom et prenom', 'nom prenom', 'contrat', 'type contrat', 'salaire de base', 'salaire base', 'sal base']);

// Nombre saisi dans Excel : 12, "12,5", "1 200,50", "1\u00a0200.5". Vide → null. Illisible → NaN.
export function lireNombre(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  if (typeof v === 'number') return v;
  const t = String(v).replace(/[\s\u00a0]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/**
 * Lit les lignes d'une feuille (tableau d'objets {intitulé: valeur}) et les applique au tableau « en masse ».
 * @param rows   lignes lues dans l'Excel
 * @param lignes lignes actuelles du tableau (une par salarié éligible), avec nb_jours_mois, type_contrat, matricule
 * @returns { lignes, rapport } — lignes mises à jour (nouvel objet) et rapport {remplies, inconnus, invalides, ignorees, colonnesIgnorees, doublons, absentsDuFichier}
 */
export function appliquerExcelPaie(rows, lignes, { nonEligibles = [] } = {}) {
  const rapport = { remplies: 0, inconnus: [], nonEligibles: [], invalides: [], doublons: [], colonnesIgnorees: [], absentsDuFichier: 0, erreurFatale: null };
  if (!rows || rows.length === 0) { rapport.erreurFatale = 'Le fichier est vide.'; return { lignes, rapport }; }

  const entetes = [...new Set(rows.flatMap(r => Object.keys(r)))];
  let colMatricule = null; const colMap = {};
  entetes.forEach(h => {
    const n = normaliser(h);
    if (ALIAS_MATRICULE.has(n)) colMatricule = h;
    else if (INDEX_COLONNES.has(n)) colMap[h] = INDEX_COLONNES.get(n);
    else if (!COLONNES_INFO.has(n)) rapport.colonnesIgnorees.push(h);
  });
  if (!colMatricule) { rapport.erreurFatale = 'Colonne « Matricule » introuvable. Utilise la matrice téléchargeable.'; return { lignes, rapport }; }

  const parMatricule = new Map(lignes.map(l => [String(l.matricule).trim().toUpperCase(), l]));
  const exclus = new Set(nonEligibles.map(m => String(m).trim().toUpperCase()));
  const mises = new Map(); // matricule → ligne mise à jour
  const vus = new Set();

  rows.forEach((row, idx) => {
    const numLigne = idx + 2; // 1 = en-têtes
    const mat = String(row[colMatricule] ?? '').trim().toUpperCase();
    if (!mat) return; // ligne vide
    if (vus.has(mat)) { rapport.doublons.push(`${mat} (ligne ${numLigne})`); return; }
    vus.add(mat);
    const base = parMatricule.get(mat);
    if (!base) {
      (exclus.has(mat) ? rapport.nonEligibles : rapport.inconnus).push(`${mat} (ligne ${numLigne})`);
      return;
    }
    const l = { ...(mises.get(mat) || base) };
    const estStage = l.type_contrat === 'STAGE';
    const fournis = {};
    Object.entries(colMap).forEach(([h, cle]) => {
      const n = lireNombre(row[h]);
      if (n === null) return; // vide : on garde la valeur préremplie
      if (Number.isNaN(n) || n < 0) { rapport.invalides.push(`${mat} : « ${row[h]} » dans ${h} (ligne ${numLigne})`); return; }
      if (!DECIMALES_AUTORISEES.has(cle) && !Number.isInteger(n * 100) && Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) { rapport.invalides.push(`${mat} : montant « ${row[h]} » dans ${h} (ligne ${numLigne})`); return; }
      if (estStage && !COLONNES_STAGE.includes(cle)) { if (n !== 0) rapport.invalides.push(`${mat} : ${h} ignorée (stagiaire, ligne ${numLigne})`); return; }
      fournis[cle] = n;
    });
    Object.assign(l, fournis);
    // Jours travaillés non fournis : jours du mois − congés − absences (comme dans le tableau)
    if (!('nb_jours_travailles' in fournis) && !estStage) {
      l.nb_jours_travailles = Math.max(0, (Number(l.nb_jours_mois) || 30) - (Number(l.nb_jours_conge) || 0) - (Number(l.nb_jours_absence) || 0) - (Number(l.nb_jours_absence_justifiee) || 0));
    }
    mises.set(mat, l);
  });

  rapport.remplies = mises.size;
  rapport.absentsDuFichier = lignes.length - mises.size;
  return { lignes: lignes.map(l => mises.get(String(l.matricule).trim().toUpperCase()) || l), rapport };
}

// Lit le premier onglet d'un fichier Excel/CSV choisi par l'utilisateur
export async function lireFichierExcel(fichier) {
  const buffer = await fichier.arrayBuffer();
  const classeur = XLSX.read(buffer, { type: 'array' });
  const nom = classeur.SheetNames.find(n => normaliser(n) === 'paie') || classeur.SheetNames[0];
  return XLSX.utils.sheet_to_json(classeur.Sheets[nom], { defval: '', raw: true });
}

// Matrice à télécharger : une ligne par salarié éligible, colonnes à compléter, et une feuille de notice
export function telechargerMatricePaie(lignes, { mois, annee } = {}) {
  const entetes = ['Matricule', 'Nom', 'Prénom', 'Contrat', ...COLONNES_PAIE.map(c => c.titre)];
  const aoa = [entetes, ...lignes.map(l => [l.matricule, l.nom, l.prenom || '', l.type_contrat || '', ...COLONNES_PAIE.map(() => '')])];
  const feuille = XLSX.utils.aoa_to_sheet(aoa);
  feuille['!cols'] = entetes.map((h, i) => ({ wch: i === 0 ? 12 : i < 4 ? 18 : Math.max(14, h.length + 2) }));
  feuille['!freeze'] = { xSplit: 2, ySplit: 1 };

  const notice = [
    ['MATRICE D\'IMPORT DES VALEURS DE PAIE'],
    [`Période : choisie dans la fenêtre « Fiches de paie en masse »${mois ? ` (actuellement ${mois} ${annee})` : ''}. Le fichier ne contient pas le mois.`],
    [''],
    ['Règles'],
    ['1. Ne change ni l\'ordre ni le nom des colonnes ; ne supprime pas la colonne Matricule (c\'est elle qui relie chaque ligne au salarié).'],
    ['2. Les colonnes Nom, Prénom et Contrat sont là pour t\'aider : elles ne sont pas lues.'],
    ['3. Une cellule vide garde la valeur déjà prévue par l\'outil (congés validés, absences justifiées, avances à retenir).'],
    ['4. Les calculs (salaire brut, CNaPS, OSTIE, IRSA, net…) sont faits par l\'outil : n\'en saisis pas dans ce fichier.'],
    ['5. Nombres : 12 ou 12,5 (virgule ou point). Pas de texte, pas de nombre négatif. Montants en Ariary, sans symbole.'],
    ['6. Stagiaires : seuls les jours travaillés, panier, transport, autre indemnité et acompte sont pris en compte.'],
    ['7. Un matricule inconnu, en double ou non éligible (cadre, salarié sorti) est signalé et ignoré.'],
    [''],
    ['Colonne', 'Contenu attendu'],
    ...COLONNES_PAIE.map(c => [c.titre, c.aide])
  ];
  const feuilleNotice = XLSX.utils.aoa_to_sheet(notice);
  feuilleNotice['!cols'] = [{ wch: 34 }, { wch: 90 }];

  const classeur = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(classeur, feuille, 'Paie');
  XLSX.utils.book_append_sheet(classeur, feuilleNotice, 'Notice');
  XLSX.writeFile(classeur, `matrice-import-paie${mois ? `-${mois}-${annee}` : ''}.xlsx`);
}
