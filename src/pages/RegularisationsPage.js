import React from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { styles, fmt, SelecteurAnnee } from './EtatsCommuns';
import RepartitionFactures from '../components/RepartitionFactures';

// Libellés des régularisations saisies sans facture avant la répartition (affichées seulement s'il en reste)
export const TYPES_REGULARISATION = {
  CCA: "Charge constatée d'avance", CAP: 'Charge à payer', PCA: "Produit constaté d'avance", PAR: 'Produit à recevoir',
};

// Aide « quand utiliser la répartition ? » (texte affiché en haut de la page)
export const CAS_A_UTILISER = [
  ['Prestation à cheval sur deux années', "Une facture couvre des mois de N et de N+1. Ex. prestation de novembre 2026 à janvier 2027 : choisis les trois mois."],
  ['Solde non consommé', "Crédit acheté en N et pas fini au 31/12. Ex. carte carburant : une ligne « Dépensé », une ligne « Solde restant, reporté »."],
  ['Facturé en avance à un client', "Tu as facturé en N un service que tu rendras en N+1. Ex. contrat d'un an facturé en décembre."],
];
export const CAS_A_NE_PAS_UTILISER = [
  ["Facture de N payée en N+1, pour un service de N", "Elle compte déjà dans N à sa date, et la dette ou la créance reste au bilan. Rien à faire : c'est le cas le plus fréquent."],
  ["Facture fournisseur datée de N+1 mais payée en N", "L'outil crée déjà tout seul la charge constatée d'avance (486)."],
  ['CNaPS et OSTIE payés en janvier', "La charge est déjà dans l'année des fiches de paie ; seul le paiement tombe en janvier."],
  ['Notes de frais, immobilisations', "Les notes de frais ont leur ligne sur la fiche de paie ; les immobilisations et amortissements ont leur propre module."],
  ['Exercice déjà clôturé', 'La répartition est verrouillée.'],
];

const th = { padding: '8px 10px', textAlign: 'left', fontSize: '12px' };
const td = { padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #f0f0f0' };

export default function RegularisationsPage() {
  const { entreprise } = useAuth();
  const maintenant = new Date();
  // en janvier-mars on prépare surtout l'exercice qui vient de se terminer
  const [annee, setAnnee] = React.useState(maintenant.getMonth() <= 2 ? maintenant.getFullYear() - 1 : maintenant.getFullYear());
  const [donnees, setDonnees] = React.useState({ regularisations: [], automatiques: [], cloture: false });
  const charger = React.useCallback(async () => {
    try {
      const res = await api.get(`/comptabilite/etats/regularisations/${entreprise.id}/${annee}`);
      setDonnees(res.data);
    } catch (e) { toast.error('Erreur chargement des régularisations.'); }
  }, [entreprise.id, annee]);
  React.useEffect(() => { charger(); }, [charger]);

  async function supprimer(g) {
    if (!window.confirm(`Supprimer cette régularisation (${TYPES_REGULARISATION[g.type]}, ${fmt(g.montant)} Ar) ?`)) return;
    try {
      await api.delete(`/comptabilite/etats/regularisations/${g.id}`);
      toast.success('Régularisation supprimée.');
      await charger();
    } catch (e) {
      toast.error((e.response && e.response.data && e.response.data.message) || 'Erreur.');
    }
  }

  const clos = donnees.cloture;
  return (
    <div style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <h2 style={{ color: '#004d5a', margin: 0 }}>🗓️ Régularisations de fin d'année</h2>
        <SelecteurAnnee annee={annee} setAnnee={setAnnee} entrepriseId={entreprise.id} />
      </div>
      <p style={{ color: '#555', fontSize: '13px' }}>
        À remplir avant la clôture de {annee}, quand une facture concerne en partie une autre année.
        La part reportée est retirée de {annee} au 31/12 puis reprise automatiquement l'année concernée : le résultat et le bilan de chaque année restent justes.
        Les factures normales n'ont rien à changer.
      </p>

      <details style={{ ...styles.card, padding: '12px 16px' }}>
        <summary style={{ cursor: 'pointer', color: '#004d5a', fontWeight: 'bold', fontSize: '14px' }}>
          Quand utiliser la répartition, et quand ne pas l'utiliser ?
        </summary>
        <div style={{ fontWeight: 'bold', color: '#2e7d32', fontSize: '13px', margin: '10px 0 4px' }}>✅ À utiliser</div>
        <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#444' }}>
          {CAS_A_UTILISER.map(([titre, texte]) => <li key={titre} style={{ marginBottom: '4px' }}><b>{titre}.</b> {texte}</li>)}
        </ul>
        <div style={{ fontWeight: 'bold', color: '#c62828', fontSize: '13px', margin: '12px 0 4px' }}>❌ À ne pas utiliser</div>
        <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#444' }}>
          {CAS_A_NE_PAS_UTILISER.map(([titre, texte]) => <li key={titre} style={{ marginBottom: '4px' }}><b>{titre}.</b> {texte}</li>)}
        </ul>
        <div style={{ fontSize: '12px', color: '#666', marginTop: '10px' }}>
          Ne modifie pas la facture elle-même : laisse-la à sa date réelle, la répartition ajoute seulement l'ajustement.
        </div>
      </details>

      {clos && (
        <div style={{ ...styles.card, background: '#fff3e0', color: '#e65100', fontSize: '13px' }}>
          L'exercice {annee} est clôturé : les répartitions ne peuvent plus être modifiées.
        </div>
      )}

      <RepartitionFactures entrepriseId={entreprise.id} annee={annee} />

      {donnees.regularisations.length > 0 && (
        <>
          <h3 style={{ color: '#004d5a' }}>Anciennes saisies sans facture ({annee})</h3>
          <div style={{ ...styles.card, overflowX: 'auto', padding: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '700px' }}>
              <thead>
                <tr style={{ background: '#004d5a', color: 'white' }}>
                  <th style={th}>Type</th><th style={th}>Libellé</th><th style={th}>Compte</th>
                  <th style={{ ...th, textAlign: 'right' }}>Montant</th><th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {donnees.regularisations.map(g => (
                  <tr key={g.id}>
                    <td style={td}>{TYPES_REGULARISATION[g.type] || g.type}</td>
                    <td style={td}>{g.libelle || '—'}</td>
                    <td style={td}>{g.compte}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{fmt(g.montant)} Ar</td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      {!clos && <button style={{ ...styles.boutonPrimaire, color: '#c62828', borderColor: '#c62828' }} onClick={() => supprimer(g)}>Supprimer</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {donnees.automatiques.length > 0 && (
        <>
          <h3 style={{ color: '#004d5a' }}>Déjà gérées automatiquement</h3>
          <div style={{ ...styles.card, padding: '10px' }}>
            <div style={{ fontSize: '12px', color: '#666', margin: '4px 6px 8px' }}>
              Factures fournisseurs datées d'une année suivante mais payées en {annee} : l'outil les place déjà en charges constatées d'avance (486). Rien à répartir.
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {donnees.automatiques.map((a, i) => (
                  <tr key={i}><td style={td}>{a.libelle}</td><td style={{ ...td, textAlign: 'right' }}>{fmt(a.montant)} Ar</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
