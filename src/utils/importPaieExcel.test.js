import { appliquerExcelPaie, lireNombre, normaliser } from './importPaieExcel';

const base = (mat, extra = {}) => ({ salarie_id: mat, matricule: mat, nom: 'N' + mat, type_contrat: 'CDI', nb_jours_mois: 30, nb_jours_travailles: 30, nb_jours_conge: 0, nb_jours_absence: 0, nb_jours_absence_justifiee: 0, nb_jours_panier_repas: 0, nb_jours_transport: 0, nb_heures_sup_130: 0, nb_heures_sup_150: 0, nb_heures_ferie: 0, autre_indemnite: 0, prime: 0, prime_exceptionnelle: 0, acompte: 0, avance_sur_salaire: 0, ...extra });

test('nombres : virgule, espaces, vide, texte', () => {
  expect(lireNombre('1 200,50')).toBe(1200.5);
  expect(lireNombre(12)).toBe(12);
  expect(lireNombre('')).toBeNull();
  expect(Number.isNaN(lireNombre('abc'))).toBe(true);
  expect(normaliser('Congés (jours)')).toBe('conges');
});

test('remplit par matricule, recalcule les jours travaillés, garde les cellules vides', () => {
  const lignes = [base('EMP-001'), base('EMP-002', { nb_jours_conge: 2, avance_sur_salaire: 5000 })];
  const rows = [
    { Matricule: 'emp-001', 'Congés (jours)': 3, 'Absences (jours)': 1, 'Prime (Ar)': '50 000' },
    { Matricule: 'EMP-002', 'Heures sup 130%': '8,5' }
  ];
  const { lignes: res, rapport } = appliquerExcelPaie(rows, lignes);
  expect(res[0]).toMatchObject({ nb_jours_conge: 3, nb_jours_absence: 1, nb_jours_travailles: 26, prime: 50000 });
  expect(res[1]).toMatchObject({ nb_heures_sup_130: 8.5, nb_jours_conge: 2, avance_sur_salaire: 5000, nb_jours_travailles: 28 });
  expect(rapport.remplies).toBe(2);
});

test('signale inconnus, doublons, non éligibles, valeurs invalides, colonnes ignorées', () => {
  const lignes = [base('EMP-001')];
  const rows = [
    { Matricule: 'EMP-001', 'Prime (Ar)': 'abc', 'Colonne bizarre': 1, 'Acompte (Ar)': -5 },
    { Matricule: 'EMP-001', 'Prime (Ar)': 10 },
    { Matricule: 'EMP-999' },
    { Matricule: 'EMP-CADRE' }
  ];
  const { rapport } = appliquerExcelPaie(rows, lignes, { nonEligibles: ['EMP-CADRE'] });
  expect(rapport.invalides.length).toBe(2);
  expect(rapport.doublons.length).toBe(1);
  expect(rapport.inconnus).toEqual(['EMP-999 (ligne 4)']);
  expect(rapport.nonEligibles).toEqual(['EMP-CADRE (ligne 5)']);
  expect(rapport.colonnesIgnorees).toEqual(['Colonne bizarre']);
});

test('stagiaire : seules ses colonnes comptent', () => {
  const lignes = [base('EMP-010', { type_contrat: 'STAGE' })];
  const { lignes: res, rapport } = appliquerExcelPaie([{ Matricule: 'EMP-010', 'Jours travaillés': 20, 'Prime (Ar)': 1000, 'Panier repas (jours)': 5 }], lignes);
  expect(res[0]).toMatchObject({ nb_jours_travailles: 20, nb_jours_panier_repas: 5, prime: 0 });
  expect(rapport.invalides.length).toBe(1);
});

test('fichier sans colonne matricule ou vide', () => {
  expect(appliquerExcelPaie([{ Nom: 'x' }], [base('A')]).rapport.erreurFatale).toMatch(/Matricule/);
  expect(appliquerExcelPaie([], [base('A')]).rapport.erreurFatale).toMatch(/vide/);
});
