import { pdfEnCours, avancementPdf } from './pdfEnCours';

const maintenant = Date.parse('2026-12-17T06:30:00Z');
const f = (o) => ({ date_creation: '2026-12-17 06:29:41.546288', ...o });

test('facture récente sans PDF : en cours, puis échec après 5 minutes', () => {
  expect(pdfEnCours(f(), maintenant)).toBe(true);
  expect(pdfEnCours(f({ pdf_url: 'x' }), maintenant)).toBe(false);
  expect(pdfEnCours(f(), maintenant + 6 * 60 * 1000)).toBe(false);
  expect(pdfEnCours({}, maintenant)).toBe(false);
});

test('avancement sur les factures récentes seulement', () => {
  const liste = [f(), f({ pdf_url: 'x' }), f({ date_creation: '2026-12-01T10:00:00+00:00' })];
  expect(avancementPdf(liste, maintenant)).toEqual({ total: 2, prets: 1, enCours: 1 });
});
