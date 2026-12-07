// CRM : étapes, regroupement par étape, totaux et relances du jour
export const ETAPES = [
  { id: 'NOUVEAU', label: 'Nouveau', couleur: '#607d8b' },
  { id: 'CONTACTE', label: 'Contacté', couleur: '#1976d2' },
  { id: 'DEVIS_ENVOYE', label: 'Devis envoyé', couleur: '#f9a825' },
  { id: 'NEGOCIATION', label: 'Négociation', couleur: '#ef6c00' },
  { id: 'GAGNE', label: 'Gagné', couleur: '#2e7d32' },
  { id: 'PERDU', label: 'Perdu', couleur: '#c62828' }
];

export const TYPES_ACTIVITE = [
  { id: 'APPEL', label: '📞 Appel' },
  { id: 'EMAIL', label: '✉️ E-mail' },
  { id: 'RDV', label: '🤝 Rendez-vous' },
  { id: 'NOTE', label: '📝 Note' },
  { id: 'AUTRE', label: '• Autre' }
];

export const etapeInfo = (id) => ETAPES.find(e => e.id === id) || ETAPES[0];
export const estOuverte = (o) => o.etape !== 'GAGNE' && o.etape !== 'PERDU';

/** Opportunités regroupées par étape : { NOUVEAU: [...], ... } */
export function parEtape(opportunites) {
  const groupes = {};
  ETAPES.forEach(e => { groupes[e.id] = []; });
  (opportunites || []).forEach(o => { (groupes[o.etape] || groupes.NOUVEAU).push(o); });
  return groupes;
}

/** Total des montants prévus d'une liste */
export const totalMontant = (liste) => (liste || []).reduce((t, o) => t + (Number(o.montant_prevu) || 0), 0);

/** Montant pondéré par la probabilité (opportunités ouvertes seulement) */
export const totalPondere = (liste) => (liste || []).filter(estOuverte)
  .reduce((t, o) => t + (Number(o.montant_prevu) || 0) * (Number(o.probabilite) || 0) / 100, 0);

/** Opportunités ouvertes à relancer aujourd'hui ou en retard, les plus anciennes d'abord */
export function relancesDuJour(opportunites, aujourdhui = new Date().toISOString().slice(0, 10)) {
  return (opportunites || [])
    .filter(o => estOuverte(o) && o.date_relance && String(o.date_relance).slice(0, 10) <= aujourdhui)
    .sort((a, b) => String(a.date_relance).localeCompare(String(b.date_relance)));
}
