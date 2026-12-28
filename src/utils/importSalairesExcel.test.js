import { lireDate, preparerLignesSalaries } from './importSalairesExcel';

test('dates : série Excel, JJ/MM/AAAA, ISO, invalides', () => {
  expect(lireDate('15/03/2026')).toBe('2026-03-15');
  expect(lireDate('2026-03-15')).toBe('2026-03-15');
  expect(lireDate(46096)).toBe('2026-03-15');
  expect(lireDate('')).toBe('');
  expect(lireDate('31/02/2026')).toBeNull();
  expect(lireDate('hier')).toBeNull();
});

test('lit une ligne correcte, sans matricule, avec alias et nombres français', () => {
  const r = preparerLignesSalaries([{ 'Nom *': 'Rakoto', Prénom: 'Jean', "Date d'embauche *": '05/01/2026', 'Salaire de base (Ar) *': '600 000', 'Type de contrat': 'CDI', "Nombre d'enfants": 2 }]);
  expect(r.erreurFatale).toBeNull();
  expect(r.problemes).toEqual([]);
  expect(r.lignes[0]).toMatchObject({ nom: 'Rakoto', date_embauche: '2026-01-05', salaire_base: 600000, nb_enfants: 2, _ligne: 2 });
});

test('signale les lignes incomplètes et ignore les lignes vides', () => {
  const r = preparerLignesSalaries([
    { Nom: 'A', "Date d'embauche": '', 'Salaire de base': 0 },
    { Nom: '', "Date d'embauche": '', 'Salaire de base': '' },
    { Nom: 'B', "Date d'embauche": 'bientôt', 'Salaire de base': 5 },
  ]);
  expect(r.lignes.length).toBe(2);
  expect(r.problemes.map(p => p.raison).join(' | ')).toMatch(/Date d'embauche manquante.*Salaire.*illisible/);
});

test('colonnes obligatoires absentes ou fichier vide', () => {
  expect(preparerLignesSalaries([{ Prénom: 'x' }]).erreurFatale).toMatch(/obligatoire/);
  expect(preparerLignesSalaries([]).erreurFatale).toMatch(/vide/);
});
