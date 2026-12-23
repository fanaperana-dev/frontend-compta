// Export Excel « double écriture » : feuille 1 = opérations de l'onglet (telles qu'affichées, avec leurs filtres),
// feuille 2 = écritures comptables débit / crédit de ces opérations et de leurs règlements (banque, caisse, mobile money…).
// La période et le tiers choisis à l'écran sont transmis au serveur.
const API_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';

const fr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

export async function chargerEcritures({ entrepriseId, type, dateDebut, dateFin, tiers }) {
  const q = new URLSearchParams({ type });
  if (dateDebut) q.set('date_debut', dateDebut);
  if (dateFin) q.set('date_fin', dateFin);
  if (tiers) q.set('tiers', tiers);
  const res = await fetch(`${API_URL}/api/export-ecritures/${entrepriseId}?${q}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Erreur export');
  return data;
}

/**
 * @param operations  lignes (objets) déjà prêtes pour la feuille « Opérations »
 * @param nomFichier  préfixe du fichier
 */
export async function exporterDoubleEcriture({ entrepriseId, type, dateDebut, dateFin, tiers, operations, nomFichier, libelleTiers }) {
  const XLSX = require('xlsx');
  const { lignes, totalDebit, totalCredit } = await chargerEcritures({ entrepriseId, type, dateDebut, dateFin, tiers });

  const wb = XLSX.utils.book_new();
  const wsOps = XLSX.utils.json_to_sheet(operations);
  wsOps['!cols'] = Object.keys(operations[0] || {}).map(() => ({ wch: 18 }));
  XLSX.utils.book_append_sheet(wb, wsOps, 'Opérations');

  const entete = [
    [`Écritures comptables — période : ${dateDebut ? fr(dateDebut) : 'début'} au ${dateFin ? fr(dateFin) : 'ce jour'}${libelleTiers ? ` — ${libelleTiers}` : ' — tous'}`],
    [],
    ['Date', 'Journal', 'N° facture rattachée', 'Date facture', 'Montant facture (Ar)', 'Tiers', 'Compte', 'Intitulé du compte', 'Libellé', 'Nature', 'Débit (Ar)', 'Crédit (Ar)'],
  ];
  const corps = lignes.map((l) => [fr(l.date), l.journal, l.piece, fr(l.dateFacture), l.montantFacture, l.tiers, l.compte, l.intitule, l.libelle, l.nature, l.debit || '', l.credit || '']);
  const ws = XLSX.utils.aoa_to_sheet([...entete, ...corps, [], ['', '', '', '', '', '', '', '', '', 'TOTAUX', totalDebit, totalCredit]]);
  ws['!cols'] = [{ wch: 12 }, { wch: 18 }, { wch: 20 }, { wch: 13 }, { wch: 18 }, { wch: 24 }, { wch: 10 }, { wch: 34 }, { wch: 44 }, { wch: 14 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Écritures débit-crédit');

  XLSX.writeFile(wb, `${nomFichier}_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.xlsx`);
  return lignes.length;
}

// Une opération entre dans la période si sa date y est (bornes incluses)
export function dansPeriode(date, dateDebut, dateFin) {
  if (!dateDebut && !dateFin) return true;
  const d = date ? String(date).slice(0, 10) : '';
  if (!d) return false;
  return (!dateDebut || d >= dateDebut) && (!dateFin || d <= dateFin);
}

export function ChampsPeriode({ dateDebut, dateFin, setDateDebut, setDateFin, styles, setPage }) {
  const React = require('react');
  const champ = (label, val, set) => React.createElement('div', { key: label },
    React.createElement('label', { style: styles.label }, label),
    React.createElement('input', { type: 'date', style: { ...styles.input, width: '150px' }, value: val, onChange: (e) => { set(e.target.value); if (setPage) setPage(1); } }));
  return React.createElement(React.Fragment, null, champ('Du', dateDebut, setDateDebut), champ('Au', dateFin, setDateFin));
}
