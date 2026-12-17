/**
 * Le PDF d'une facture est généré par le serveur juste après sa création (quelques-uns à la fois).
 * Pendant ce délai, l'absence de PDF est normale : on affiche « PDF en cours » au lieu du bouton « Régénérer ».
 */
export const DELAI_PDF = 5 * 60 * 1000;

// date_creation est en heure UTC, parfois sans indication de fuseau : on la précise
function instant(date) {
  const s = String(date || '').replace(' ', 'T');
  return Date.parse(/(Z|[+-]\d\d(:?\d\d)?)$/.test(s) ? s : `${s}Z`);
}

export function estRecente(facture, maintenant = Date.now()) {
  return maintenant - instant(facture?.date_creation) < DELAI_PDF;
}

export function pdfEnCours(facture, maintenant = Date.now()) {
  return !facture?.pdf_url && estRecente(facture, maintenant);
}

/** { total, prets, enCours } sur les factures créées récemment. */
export function avancementPdf(factures, maintenant = Date.now()) {
  const recentes = (factures || []).filter((f) => estRecente(f, maintenant));
  const prets = recentes.filter((f) => f.pdf_url).length;
  return { total: recentes.length, prets, enCours: recentes.length - prets };
}
