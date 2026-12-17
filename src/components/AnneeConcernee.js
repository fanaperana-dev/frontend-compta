import React from 'react';

/**
 * « Année concernée » : N-1, N (par défaut) ou N+1 par rapport à la date de la facture.
 * N'envoyer au serveur que la valeur choisie : vide = année de la date de la facture.
 */
export default function AnneeConcernee({ dateFacture, value, onChange, styles }) {
  const n = new Date(dateFacture || Date.now()).getFullYear();
  const choix = Number(value) || n;
  return (
    <div>
      <label style={styles.label}>Année concernée</label>
      <select style={styles.input} aria-label="Année concernée" value={[n - 1, n, n + 1].includes(choix) ? choix : n}
        onChange={(e) => onChange(Number(e.target.value) === n ? '' : Number(e.target.value))}>
        {[n - 1, n, n + 1].map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
      {choix !== n && (
        <div style={{ fontSize: '11px', color: '#666', marginTop: '3px' }}>
          Comptée dans l'exercice {choix} (écritures automatiques)
        </div>
      )}
    </div>
  );
}
