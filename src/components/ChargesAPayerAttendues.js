import React from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { styles, fmt } from '../pages/EtatsCommuns';

const CADENCE = { 1: 'chaque mois', 2: 'tous les 2 mois', 3: 'chaque trimestre' };
const td = { padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #f0f0f0', verticalAlign: 'top' };
const jour = (d) => String(d || '').split('-').reverse().join('/');

/**
 * Charges à payer attendues : fournisseurs qui facturent régulièrement (loyer, Jirama, internet…) et dont la prochaine facture n'est
 * pas encore arrivée au 31/12. L'utilisateur coche, ajuste le montant prévu, et crée les charges à payer d'un coup.
 * Si la facture est déjà arrivée après le 31/12, elle est rattachée : la charge à payer est soldée par elle, seul l'écart reste en charge.
 */
export default function ChargesAPayerAttendues({ entrepriseId, annee, suggestions, clos, recharger }) {
  const [choix, setChoix] = React.useState({});
  const [enCours, setEnCours] = React.useState(false);
  React.useEffect(() => { setChoix({}); }, [entrepriseId, annee, suggestions]);

  if (!suggestions || suggestions.length === 0 || clos) return null;
  const ligne = (s) => choix[s.fournisseur] || { coche: false, montant: String(s.montant_propose), lier: !!s.facture_recue };
  const maj = (s, patch) => setChoix((c) => ({ ...c, [s.fournisseur]: { ...ligne(s), ...patch } }));
  const cochees = suggestions.filter((s) => ligne(s).coche && Number(ligne(s).montant) > 0);

  async function creer() {
    setEnCours(true);
    let ok = 0;
    for (const s of cochees) {
      const l = ligne(s);
      try {
        await api.post('/comptabilite/etats/regularisations', {
          entreprise_id: entrepriseId, annee, type: 'CAP', libelle: `${s.fournisseur} – charge à payer ${annee}`, compte: s.compte, montant: Number(l.montant),
          ...(l.lier && s.facture_recue ? { facture_id: s.facture_recue.id } : {}),
        });
        ok += 1;
      } catch (e) { toast.error(`${s.fournisseur} : ${(e.response && e.response.data && e.response.data.message) || 'erreur.'}`); }
    }
    if (ok) toast.success(`${ok} charge${ok > 1 ? 's' : ''} à payer créée${ok > 1 ? 's' : ''}. Les états financiers se mettent à jour dans quelques instants.`);
    await recharger();
    setEnCours(false);
  }

  return (
    <div style={{ ...styles.card, padding: '12px 16px', borderLeft: '4px solid #ef6c00' }}>
      <div style={{ color: '#004d5a', fontWeight: 'bold', fontSize: '14px' }}>🔔 Factures habituelles pas encore arrivées ({suggestions.length})</div>
      <div style={{ fontSize: '12px', color: '#666', margin: '4px 0 8px' }}>
        Ces fournisseurs te facturent régulièrement et leur dernière facture ne couvre pas la fin de {annee}. Coche ceux dont la dépense de {annee} n'est pas encore comptée :
        l'outil ajoute la charge à payer. Quand la vraie facture arrive, elle solde la charge à payer et seul l'écart avec ta prévision reste en charge.
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', fontSize: '12px', color: '#666' }}>
              <th style={td}></th><th style={td}>Fournisseur</th><th style={td}>Dernière facture</th><th style={td}>Charge à payer prévue (Ar, HT)</th><th style={td}>Facture reçue après le 31/12</th>
            </tr>
          </thead>
          <tbody>
            {suggestions.map((s) => {
              const l = ligne(s);
              return (
                <tr key={s.fournisseur}>
                  <td style={td}><input type="checkbox" checked={l.coche} onChange={(e) => maj(s, { coche: e.target.checked })} /></td>
                  <td style={td}><b>{s.fournisseur}</b><div style={{ fontSize: '11px', color: '#888' }}>facture {CADENCE[s.cadence_mois]} · compte {s.compte}</div></td>
                  <td style={td}>{jour(s.derniere_facture.date)}<div style={{ fontSize: '11px', color: '#888' }}>{fmt(s.derniere_facture.montant)} Ar HT</div></td>
                  <td style={td}>
                    <input style={{ ...styles.input, width: '130px' }} type="number" min="0" value={l.montant} onChange={(e) => maj(s, { montant: e.target.value })} />
                    <div style={{ fontSize: '11px', color: '#888' }}>{s.mois_non_factures} mois non facturé{s.mois_non_factures > 1 ? 's' : ''}</div>
                  </td>
                  <td style={td}>
                    {s.facture_recue ? (
                      <label style={{ fontSize: '12px' }}>
                        <input type="checkbox" checked={l.lier} onChange={(e) => maj(s, { lier: e.target.checked })} />{' '}
                        {s.facture_recue.numero || 'Facture'} du {jour(s.facture_recue.date)} ({fmt(s.facture_recue.montant)} Ar HT) : la rattacher
                      </label>
                    ) : <span style={{ fontSize: '12px', color: '#888' }}>pas encore reçue</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" disabled={enCours || !cochees.length} onClick={creer}
        style={{ ...styles.boutonPrimaire, background: '#004d5a', color: 'white', marginTop: '10px', opacity: enCours || !cochees.length ? 0.5 : 1 }}>
        Créer {cochees.length ? `${cochees.length} ` : ''}charge{cochees.length > 1 ? 's' : ''} à payer
      </button>
    </div>
  );
}
