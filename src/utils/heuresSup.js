// Heures supplémentaires : de la 1re à la 8e heure de la semaine +30 %, de la 9e à la 20e +50 %,
// au-delà de 20 h par semaine non autorisé. Les 20 premières heures du mois ne sont pas imposables à l'IRSA.
// (Mêmes règles que le calcul de la fiche de paie côté serveur.)
export const HS_SEUIL_TAUX_1_PAR_SEMAINE = 8;
export const HS_MAX_PAR_SEMAINE = 20;
export const HS_EXONEREES_IRSA_PAR_MOIS = 20;

const nombre = (v) => Math.max(0, Number(v) || 0);
const arrondi = (n) => Math.round(n * 100) / 100;

export function repartirSemaine(heures) {
  const h = nombre(heures);
  return {
    h130: Math.min(h, HS_SEUIL_TAUX_1_PAR_SEMAINE),
    h150: Math.min(Math.max(h - HS_SEUIL_TAUX_1_PAR_SEMAINE, 0), HS_MAX_PAR_SEMAINE - HS_SEUIL_TAUX_1_PAR_SEMAINE),
    exces: Math.max(h - HS_MAX_PAR_SEMAINE, 0)
  };
}

// semaines : heures sup de chaque semaine du mois (texte ou nombre, vide accepté)
export function repartirParSemaines(semaines) {
  const total = { h130: 0, h150: 0, semainesInterdites: [] };
  (semaines || []).forEach((s, i) => {
    const r = repartirSemaine(s);
    total.h130 += r.h130;
    total.h150 += r.h150;
    if (r.exces > 0) total.semainesInterdites.push(i + 1);
  });
  total.h130 = arrondi(total.h130);
  total.h150 = arrondi(total.h150);
  return total;
}

// Nombre d'heures sup du mois qui ne seront pas imposables à l'IRSA (les 20 premières, la tranche 130 % d'abord)
export function heuresExonereesIrsa(h130, h150) {
  const exo130 = Math.min(nombre(h130), HS_EXONEREES_IRSA_PAR_MOIS);
  const exo150 = Math.min(nombre(h150), HS_EXONEREES_IRSA_PAR_MOIS - exo130);
  return arrondi(exo130 + exo150);
}
