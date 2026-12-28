import React, { useEffect } from 'react';
import { useCoursDevises, SYMBOLES } from '../hooks/useCoursDevises';

const fr = (n) => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const r2 = (n) => Math.round(Number(n) * 100) / 100;

/** Reste à régler en devise d'une facture en devise (reste en Ariary ÷ cours de la facture). */
export function resteEnDevise(facture, resteAriary) {
  const t = Number(facture && facture.taux_change);
  return t > 0 ? r2(Number(resteAriary) / t) : 0;
}

/**
 * Règlement d'une facture en devise (option « Devises ») : montant en devise + cours du jour (modifiable).
 * La facture est soldée au cours de la facture ; la différence avec le cours du règlement est l'écart de change.
 *  - sens 'recu'  (facture client)      : cours plus haut qu'à la facture = gain ;
 *  - sens 'paye'  (facture fournisseur) : cours plus haut qu'à la facture = perte.
 * valeur = { montant_devise, taux_change, modifie } ; onChange(patch).
 */
export default function ReglementDevise({ facture, resteAriary, date, sens, valeur, onChange, styles }) {
  const { cours } = useCoursDevises(date);
  const dv = String(facture.devise).toUpperCase();
  const sym = SYMBOLES[dv] || dv;
  const tauxF = Number(facture.taux_change);
  const propose = cours[dv] ? cours[dv].taux : '';
  useEffect(() => {
    if (!valeur.modifie && propose && Number(valeur.taux_change) !== Number(propose)) onChange({ taux_change: propose });
  }, [propose, valeur.modifie, valeur.taux_change]); // eslint-disable-line react-hooks/exhaustive-deps

  const reste = resteEnDevise(facture, resteAriary);
  const md = Number(valeur.montant_devise) || 0;
  const taux = Number(valeur.taux_change) || 0;
  const valFacture = r2(md * tauxF);
  const reel = r2(md * taux);
  const ecart = r2(reel - valFacture);
  const gain = sens === 'recu' ? ecart > 0 : ecart < 0;

  return (
    <div style={{ gridColumn: 'span 2', background: '#f3f8ff', border: '1px solid #c5dcf5', borderRadius: '8px', padding: '12px' }}>
      <div style={{ fontSize: '13px', color: '#0d47a1', marginBottom: '8px' }}>
        Facture en <strong>{dv}</strong>, établie au cours de {fr(tauxF)} Ar. Reste à régler : <strong>{fr(reste)} {sym}</strong> ({fr(resteAriary)} Ar).
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <div>
          <label style={styles.label}>Montant {sens === 'recu' ? 'reçu' : 'payé'} ({sym}) *</label>
          <input style={styles.input} type="number" min="0" step="any" value={valeur.montant_devise}
            onChange={(e) => onChange({ montant_devise: e.target.value })} />
          <button type="button" style={{ ...styles.boutonSecondaire, marginTop: '4px', padding: '3px 8px' }}
            onClick={() => onChange({ montant_devise: reste })}>Tout le reste</button>
        </div>
        <div>
          <label style={styles.label}>Cours du règlement (Ar pour 1 {dv}) *</label>
          <input style={styles.input} type="number" min="0" step="any" value={valeur.taux_change}
            onChange={(e) => onChange({ taux_change: e.target.value, modifie: true })} />
          <div style={{ fontSize: '11px', color: '#888' }}>{cours[dv] ? `Cours du ${cours[dv].date} proposé, modifiable.` : 'Aucun cours trouvé : saisis-le.'}</div>
        </div>
      </div>
      {md > 0 && taux > 0 && (
        <div style={{ fontSize: '12px', marginTop: '8px', color: '#333' }}>
          {fr(md)} {sym} × {fr(taux)} = <strong>{fr(reel)} Ar</strong> {sens === 'recu' ? 'encaissés' : 'décaissés'} · valeur dans la facture : {fr(valFacture)} Ar
          {Math.abs(ecart) >= 0.01 && (
            <> · <strong style={{ color: gain ? '#2e7d32' : '#c62828' }}>{gain ? 'gain' : 'perte'} de change de {fr(Math.abs(ecart))} Ar</strong></>
          )}
        </div>
      )}
    </div>
  );
}

/** Correspondance en devise affichée sous un montant en Ariary (listes de factures) : « ≈ 100 € ». Rien pour une facture en Ariary.
 *  `montantAriary` = valeur en Ariary de la facture (au cours de la facture) ; `total` = montant_devise de la facture si c'est le total. */
export function EquivalentDevise({ facture, montantAriary, total }) {
  const dv = facture && facture.devise;
  const t = Number(facture && facture.taux_change);
  if (!dv || dv === 'MGA' || !(t > 0)) return null;
  const valeur = total && Number(facture.montant_devise) > 0 ? Number(facture.montant_devise) : r2(Number(montantAriary) / t);
  return <div style={{ fontSize: '11px', fontWeight: 'normal', color: '#0d47a1' }}>≈ {fr(valeur)} {SYMBOLES[dv] || dv}</div>;
}
