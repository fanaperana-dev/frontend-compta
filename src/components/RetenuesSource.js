import React from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';

export const TYPES_RETENUE = {
  IRNR: { libelle: 'IRNR : prestataire non résident', taux: 10, aide: 'Service, redevance ou dividende payé à un non-résident (CGI art. 01.01.14).' },
  IRCM: { libelle: 'IRCM : revenus de capitaux mobiliers', taux: 20, aide: 'Intérêts d\'emprunt, jetons de présence… (CGI art. 01.04).' },
};
const arrondi = (x) => Math.round((Number(x) || 0) * 100) / 100;
export const calculRetenue = (montant, type, taux, aCharge) => {
  const m = arrondi(montant); const tx = Number(taux) || (TYPES_RETENUE[type] || {}).taux || 0;
  const retenue = arrondi(m * tx / 100);
  return { retenue, net: aCharge ? m : arrondi(m - retenue), taux: tx };
};
const fmt = (n) => Number(n || 0).toLocaleString('fr-FR');

/** Bloc « Retenue à la source » du paiement d'une facture fournisseur (valeur = { type, taux, aCharge }). */
export function ChampsRetenue({ montant, valeur, onChange, styles }) {
  const type = valeur.type || '';
  const c = type ? calculRetenue(montant, type, valeur.taux, valeur.aCharge) : null;
  return (
    <details style={{ marginBottom: '12px', fontSize: '13px' }} open={!!type}>
      <summary style={{ cursor: 'pointer', color: '#004d5a', fontWeight: 'bold' }}>Retenue à la source (IRNR / IRCM)</summary>
      <div style={{ marginTop: '8px' }}>
        <select style={styles.input} value={type} onChange={(e) => onChange({ type: e.target.value, taux: '', aCharge: false })}>
          <option value="">Aucune retenue</option>
          {Object.entries(TYPES_RETENUE).map(([k, t]) => <option key={k} value={k}>{t.libelle}</option>)}
        </select>
        {type && (
          <>
            <div style={{ fontSize: '11px', color: '#666', margin: '4px 0' }}>{TYPES_RETENUE[type].aide}</div>
            <label style={styles.label}>Taux (%)</label>
            <input style={styles.input} type="number" min="0" max="99" step="0.01" value={valeur.taux === '' || valeur.taux === undefined ? TYPES_RETENUE[type].taux : valeur.taux}
              onChange={(e) => onChange({ taux: e.target.value })} />
            <label style={{ display: 'block', marginTop: '8px', fontSize: '12px' }}>
              <input type="checkbox" checked={!!valeur.aCharge} onChange={(e) => onChange({ aCharge: e.target.checked })} />{' '}
              Convenu autrement : l'impôt est à la charge de l'entreprise (le prestataire est payé en entier)
            </label>
            {c && Number(montant) > 0 && (
              <div style={{ background: '#e0f2f1', borderRadius: '6px', padding: '8px', marginTop: '8px' }}>
                Retenue : <b>{fmt(c.retenue)} Ar</b> · À payer au prestataire : <b>{fmt(c.net)} Ar</b><br />
                {valeur.aCharge ? 'L\'impôt est une charge en plus, à verser à l\'État.' : 'Impôt retenu à verser à l\'État avant le 15 du mois suivant (onglet Divers, compte '}
                {!valeur.aCharge && <>{type === 'IRNR' ? '4423' : '4424'})</>}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}

/** Liste des retenues d'une période, avec reste à verser à l'État et export Excel pour la déclaration. */
export default function RetenuesSource({ entrepriseId, onClose, styles }) {
  const [debut, setDebut] = React.useState(`${new Date().getFullYear()}-01-01`);
  const [fin, setFin] = React.useState(`${new Date().getFullYear()}-12-31`);
  const [donnees, setDonnees] = React.useState({ lignes: [], resume: [] });
  const charger = React.useCallback(async () => {
    try {
      const r = await api.get(`/fournisseurs/retenues/${entrepriseId}`, { params: { debut, fin } });
      setDonnees({ lignes: r.data.lignes || [], resume: r.data.resume || [] });
    } catch (e) { toast.error('Erreur chargement des retenues.'); }
  }, [entrepriseId, debut, fin]);
  React.useEffect(() => { charger(); }, [charger]);

  function exporter() {
    const XLSX = require('xlsx');
    const lignes = [['Date', 'Type', 'Prestataire', 'Facture', 'Montant brut (Ar)', 'Taux (%)', 'Impôt retenu (Ar)', 'Supporté par', 'Net payé (Ar)']];
    donnees.lignes.forEach((l) => lignes.push([l.date, l.type, l.fournisseur, l.facture, l.montant_brut, l.taux, l.retenue, l.a_charge ? 'Entreprise' : 'Prestataire', l.net_paye]));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lignes), 'Retenues');
    XLSX.writeFile(wb, `Retenues_IRNR_IRCM_${debut}_${fin}.xlsx`);
  }

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '860px', maxWidth: '95vw', maxHeight: '90vh', overflow: 'auto' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>🧾 Retenues à la source (IRNR / IRCM)</h3>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <input style={{ ...styles.input, width: 'auto' }} type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
          <input style={{ ...styles.input, width: 'auto' }} type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
          <button style={styles.boutonSecondaire} onClick={exporter} disabled={!donnees.lignes.length}>📊 Excel</button>
        </div>
        {donnees.resume.map((r) => (
          <div key={r.type} style={{ fontSize: '13px', marginBottom: '4px' }}>
            <b>{r.type}</b> : retenu {fmt(r.retenu)} Ar · versé à l'État {fmt(r.verse)} Ar ·{' '}
            <b style={{ color: r.reste_a_verser > 0.5 ? '#c62828' : '#2e7d32' }}>reste à verser {fmt(r.reste_a_verser)} Ar</b>
          </div>
        ))}
        <div style={{ fontSize: '11px', color: '#666', margin: '6px 0 10px' }}>Le versement à l'État se saisit dans l'onglet Divers (dépense, sous-catégorie 4423 IRNR ou 4424 IRCM).</div>
        {donnees.lignes.length === 0 ? <div style={{ color: '#666', fontSize: '13px' }}>Aucune retenue sur cette période.</div> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead><tr style={{ textAlign: 'left', color: '#666' }}><th>Date</th><th>Type</th><th>Prestataire</th><th>Facture</th><th>Brut</th><th>Taux</th><th>Retenue</th><th>Supporté par</th></tr></thead>
              <tbody>
                {donnees.lignes.map((l, i) => (
                  <tr key={i} style={{ borderTop: '1px solid #eee' }}>
                    <td>{String(l.date).split('-').reverse().join('/')}</td><td>{l.type}</td><td>{l.fournisseur}</td><td>{l.facture}</td>
                    <td>{fmt(l.montant_brut)}</td><td>{l.taux} %</td><td>{fmt(l.retenue)}</td><td>{l.a_charge ? 'Entreprise' : 'Prestataire'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ textAlign: 'right', marginTop: '14px' }}><button style={styles.boutonSecondaire} onClick={onClose}>Fermer</button></div>
      </div>
    </div>
  );
}
