import { parEtape, totalMontant, totalPondere, relancesDuJour } from './crm';

const liste = [
  { id: 1, etape: 'NOUVEAU', montant_prevu: 1000, probabilite: 10, date_relance: '2026-12-01' },
  { id: 2, etape: 'NEGOCIATION', montant_prevu: '2000', probabilite: 75, date_relance: '2026-12-07' },
  { id: 3, etape: 'GAGNE', montant_prevu: 500, probabilite: 100, date_relance: '2026-12-01' },
  { id: 4, etape: 'PERDU', montant_prevu: 300, probabilite: 0, date_relance: null },
  { id: 5, etape: 'CONTACTE', montant_prevu: 100, probabilite: 25, date_relance: '2026-12-20' }
];

test('regroupement par étape (toutes les étapes présentes)', () => {
  const g = parEtape(liste);
  expect(Object.keys(g)).toEqual(['NOUVEAU', 'CONTACTE', 'DEVIS_ENVOYE', 'NEGOCIATION', 'GAGNE', 'PERDU']);
  expect(g.NEGOCIATION.map(o => o.id)).toEqual([2]);
  expect(g.DEVIS_ENVOYE).toEqual([]);
});

test('totaux : brut et pondéré (ouvertes seulement)', () => {
  expect(totalMontant(liste)).toBe(3900);
  expect(totalPondere(liste)).toBe(1000 * 0.1 + 2000 * 0.75 + 100 * 0.25);
});

test('relances : ouvertes, échues, la plus ancienne d\'abord', () => {
  expect(relancesDuJour(liste, '2026-12-07').map(o => o.id)).toEqual([1, 2]);
  expect(relancesDuJour(liste, '2026-12-25').map(o => o.id)).toEqual([1, 2, 5]);
});
