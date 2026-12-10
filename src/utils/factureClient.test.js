import { ligneNet, blocVide, blocsVersLignes, problemesFactureClient } from './factureClient';

const cats = { '70 - Ventes': ['706 - Prestations', '707 - Marchandises'], '75 - Autres': [] };
const form = (blocs, client = 'c1') => ({ client_id: client, blocs });
const bloc = (categorie, sous_categorie, lignes) => ({ categorie, sous_categorie, lignes });
const l = (description, quantite, prix, remise = 0) => ({ description, quantite, prix_unitaire: prix, remise_pourcent: remise });

test('total net d\'une ligne : quantité × prix, remise déduite', () => {
  expect(ligneNet(l('a', 3, 1000, 10))).toBe(2700);
  expect(ligneNet(l('a', '', ''))).toBe(0);
});

test('chaque ligne envoyée porte la catégorie de son bloc, les lignes vides sont ignorées', () => {
  const lignes = blocsVersLignes([
    bloc('70 - Ventes', '706 - Prestations', [l('Gardiennage', 2, 50000), l('', 1, '')]),
    bloc('70 - Ventes', '707 - Marchandises', [{ ...l('Balai', 3, 4000), article_id: 'A1' }])
  ]);
  expect(lignes).toHaveLength(2);
  expect(lignes[0]).toMatchObject({ description: 'Gardiennage', sous_categorie: '706 - Prestations', quantite: 2, prix_unitaire: 50000 });
  expect(lignes[1]).toMatchObject({ sous_categorie: '707 - Marchandises', article_id: 'A1' });
});

test('contrôles : client, catégorie, sous-catégorie, description, quantité et prix', () => {
  expect(problemesFactureClient(form([bloc('70 - Ventes', '706 - Prestations', [l('a', 1, 100)])]), cats)).toEqual([]);
  expect(problemesFactureClient(form([bloc('75 - Autres', '', [l('a', 1, 100)])]), cats)).toEqual([]); // pas de sous-catégorie à choisir
  expect(problemesFactureClient(form([bloc('70 - Ventes', '706 - Prestations', [l('a', 1, 100)])], ''), cats)[0]).toMatch(/client/);
  expect(problemesFactureClient(form([blocVide()]), cats)[0]).toMatch(/au moins une ligne/);
  expect(problemesFactureClient(form([bloc('', '', [l('a', 1, 100)])]), cats).join()).toMatch(/choisis la catégorie/);
  expect(problemesFactureClient(form([bloc('70 - Ventes', '', [l('a', 1, 100)])]), cats).join()).toMatch(/sous-catégorie/);
  expect(problemesFactureClient(form([bloc('70 - Ventes', '706 - Prestations', [l('', 1, 100)])]), cats).join()).toMatch(/description/);
  expect(problemesFactureClient(form([bloc('70 - Ventes', '706 - Prestations', [l('a', 0, 100)])]), cats).join()).toMatch(/quantité/);
  expect(problemesFactureClient(form([bloc('70 - Ventes', '706 - Prestations', [l('a', 1, 0), l('b', 1, 5)])]), cats).join()).toMatch(/prix/);
});

test('un bloc entièrement vide à côté d\'un bloc valide est ignoré', () => {
  expect(problemesFactureClient(form([bloc('70 - Ventes', '706 - Prestations', [l('a', 1, 100)]), blocVide()]), cats)).toEqual([]);
});
