import { totaux, libelleMois } from './repartitionFacture';

test('nov. 2026 à janv. 2027 : 2/3 sur 2026, 1/3 reporté', () => {
  expect(totaux([{ montant: 300000, mois: ['2027-01', '2026-11', '2026-12'] }], 2026, 300000)).toEqual({ deN: 200000, reporte: 100000, reste: 0 });
});
test('sans mois : consommé ou reporté, et reste à répartir', () => {
  expect(totaux([{ montant: 180000, affectation: 'ANNEE' }, { montant: 100000, affectation: 'REPORT' }], 2026, 300000)).toEqual({ deN: 180000, reporte: 100000, reste: 20000 });
  expect(libelleMois('2027-01')).toBe('janv. 2027');
});
