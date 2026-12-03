import { repartirSemaine, repartirParSemaines, heuresExonereesIrsa } from './heuresSup';

test('une semaine : 30 % jusqu\'à 8 h, 50 % de la 9e à la 20e, au-delà non autorisé', () => {
  expect(repartirSemaine(5)).toEqual({ h130: 5, h150: 0, exces: 0 });
  expect(repartirSemaine(12)).toEqual({ h130: 8, h150: 4, exces: 0 });
  expect(repartirSemaine(20)).toEqual({ h130: 8, h150: 12, exces: 0 });
  expect(repartirSemaine(23)).toEqual({ h130: 8, h150: 12, exces: 3 });
  expect(repartirSemaine('')).toEqual({ h130: 0, h150: 0, exces: 0 });
});

test('plusieurs semaines : cumul des tranches et semaines à plus de 20 h signalées', () => {
  expect(repartirParSemaines(['5', 12, '', 21])).toEqual({ h130: 21, h150: 16, semainesInterdites: [4] });
});

test('heures exonérées d\'IRSA : les 20 premières du mois', () => {
  expect(heuresExonereesIrsa(10, 15)).toBe(20);
  expect(heuresExonereesIrsa(6, 4)).toBe(10);
  expect(heuresExonereesIrsa(0, 0)).toBe(0);
});
