import { calculRetenue } from './RetenuesSource';

test('retenue prélevée sur le prestataire : net = brut − impôt', () => {
  expect(calculRetenue(1000000, 'IRNR', '', false)).toEqual({ retenue: 100000, net: 900000, taux: 10 });
  expect(calculRetenue(500000, 'IRCM', '', false)).toEqual({ retenue: 100000, net: 400000, taux: 20 });
});
test('taux modifié (convention) et impôt à la charge de l\'entreprise', () => {
  expect(calculRetenue(1000000, 'IRNR', '5', false).retenue).toBe(50000);
  expect(calculRetenue(1000000, 'IRNR', '', true)).toEqual({ retenue: 100000, net: 1000000, taux: 10 });
});
