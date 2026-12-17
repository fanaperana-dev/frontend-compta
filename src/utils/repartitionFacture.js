// Aperçu de la répartition d'une facture entre exercices (même calcul que le serveur : services/repartitionFacture.js)
export const r2 = (x) => Math.round((Number(x || 0) + Number.EPSILON) * 100) / 100;

export function partsParAnnee(ligne, annee) {
  const montant = r2(ligne.montant);
  const mois = [...(ligne.mois || [])].sort();
  if (!mois.length) return { [ligne.affectation === 'REPORT' ? annee + 1 : annee]: montant };
  const parts = {};
  let cumul = 0;
  mois.forEach((m, i) => {
    const jusquIci = r2((montant * (i + 1)) / mois.length);
    const y = Math.max(annee, parseInt(m.slice(0, 4), 10));
    parts[y] = r2((parts[y] || 0) + jusquIci - cumul);
    cumul = jusquIci;
  });
  return parts;
}

/** Totaux du tableau : charge de l'année, montant reporté, reste à répartir. */
export function totaux(lignes, annee, base) {
  let deN = 0; let reporte = 0;
  lignes.forEach((l) => Object.entries(partsParAnnee(l, annee)).forEach(([y, m]) => {
    if (Number(y) === annee) deN = r2(deN + m); else reporte = r2(reporte + m);
  }));
  return { deN, reporte, reste: r2(r2(base) - deN - reporte) };
}

const NOMS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const NOMS_MOIS = NOMS;
export const libelleMois = (m) => `${NOMS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
