import React from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { styles, fmt, SelecteurAnnee } from './EtatsCommuns';
import RepartitionFactures from '../components/RepartitionFactures';

// Les 4 cas de régularisation de fin d'exercice. Le compte du bilan est choisi automatiquement ;
// l'utilisateur choisit seulement le compte de charge ou de produit concerné.
export const TYPES_REGULARISATION = {
  CCA: {
    nom: "Charge constatée d'avance",
    aide: "Facture ou paiement de l'exercice qui concerne l'exercice suivant (ex. assurance annuelle payée en novembre). La charge est retirée de cet exercice et reportée sur le suivant.",
    bilan: '486 (actif)', famille: 'charge',
  },
  CAP: {
    nom: 'Charge à payer',
    aide: "Charge de cet exercice dont la facture n'est pas encore arrivée (ex. électricité de décembre reçue en janvier). La charge est ajoutée à cet exercice.",
    bilan: '4686 (passif)', famille: 'charge',
  },
  PCA: {
    nom: "Produit constaté d'avance",
    aide: "Vente facturée ou encaissée dans cet exercice pour un service rendu l'exercice suivant. Le produit est retiré de cet exercice et reporté sur le suivant.",
    bilan: '487 (passif)', famille: 'produit',
  },
  PAR: {
    nom: 'Produit à recevoir',
    aide: "Service rendu dans cet exercice mais pas encore facturé. Le produit est ajouté à cet exercice.",
    bilan: '418 (actif)', famille: 'produit',
  },
};

// Comptes proposés (liste fermée, comme pour les factures)
export const COMPTES_CHARGE = [
  ['601', '601 - Matières premières'], ['602', '602 - Autres approvisionnements'],
  ['605', '605 - Achats de matériel, équipements et travaux'], ['606', '606 - Achats non stockés (eau, électricité, fournitures)'],
  ['607', '607 - Achats de marchandises'], ['611', '611 - Sous-traitance générale'], ['613', '613 - Locations'],
  ['614', '614 - Charges locatives'], ['615', '615 - Entretiens, réparations et maintenance'], ['616', "616 - Primes d'assurances"],
  ['618', '618 - Services extérieurs divers'], ['622', "622 - Rémunérations d'intermédiaires et honoraires"],
  ['623', '623 - Publicité, publication, relations publiques'], ['624', '624 - Transports'],
  ['625', '625 - Déplacements, missions et réceptions'], ['626', '626 - Frais postaux et de télécommunications'],
  ['628', '628 - Cotisations et divers'], ['658', '658 - Autres charges de gestion courante'],
];
export const COMPTES_PRODUIT = [
  ['701', '701 - Ventes de produits finis'], ['704', '704 - Vente de travaux'], ['705', "705 - Vente d'études"],
  ['706', '706 - Vente de prestations de service'], ['707', '707 - Ventes de marchandises'], ['708', '708 - Produits des activités annexes'],
  ['758', '758 - Autres produits de gestion courante'],
];

// Aide « quand utiliser ce formulaire ? » (texte affiché dans la page)
export const CAS_A_UTILISER = [
  ["Charge constatée d'avance", "Tu as payé ou reçu en N une dépense qui concerne N+1. Ex. assurance annuelle de 2027 payée en novembre 2026 ; loyer de janvier payé en décembre."],
  ['Charge à payer', "La dépense appartient à N mais la facture arrive en N+1. Ex. électricité de décembre reçue en janvier ; honoraires du comptable pour N facturés en février."],
  ["Produit constaté d'avance", "Tu as facturé ou encaissé en N un service que tu rendras en N+1. Ex. abonnement ou contrat d'un an facturé en décembre pour l'année suivante."],
  ['Produit à recevoir', "Tu as rendu le service en N mais tu factures en N+1. Ex. prestation terminée en décembre, facture envoyée en janvier."],
];
export const CAS_A_NE_PAS_UTILISER = [
  ["Facture de N payée en N+1", "Elle compte déjà dans N à sa date, et la dette ou la créance reste au bilan. Rien à saisir : c'est le cas le plus fréquent."],
  ["Facture datée de N+1 mais payée en N", "L'outil crée déjà tout seul la charge constatée d'avance (486). Elle apparaît dans « Déjà gérées automatiquement »."],
  ['CNaPS et OSTIE payés en janvier', "La charge est déjà dans l'année des fiches de paie ; seul le paiement tombe en janvier. Rien à faire tant que les fiches existent."],
  ['Notes de frais, immobilisations', "Les notes de frais ont leur ligne sur la fiche de paie ; les immobilisations et amortissements ont leur propre module."],
  ['Exercice déjà clôturé', 'Le formulaire est verrouillé.'],
];

const th = { padding: '8px 10px', textAlign: 'left', fontSize: '12px' };
const td = { padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #f0f0f0' };
const formVide = { type: 'CCA', libelle: '', montant: '', compte: '616' };

export default function RegularisationsPage() {
  const { entreprise } = useAuth();
  const maintenant = new Date();
  // en janvier-mars on prépare surtout l'exercice qui vient de se terminer
  const [annee, setAnnee] = React.useState(maintenant.getMonth() <= 2 ? maintenant.getFullYear() - 1 : maintenant.getFullYear());
  const [donnees, setDonnees] = React.useState({ regularisations: [], automatiques: [], cloture: false });
  const [form, setForm] = React.useState(formVide);
  const [enCours, setEnCours] = React.useState(false);

  const charger = React.useCallback(async () => {
    try {
      const res = await api.get(`/comptabilite/etats/regularisations/${entreprise.id}/${annee}`);
      setDonnees(res.data);
    } catch (e) { toast.error('Erreur chargement des régularisations.'); }
  }, [entreprise.id, annee]);
  React.useEffect(() => { charger(); }, [charger]);

  const type = TYPES_REGULARISATION[form.type];
  const comptes = type.famille === 'charge' ? COMPTES_CHARGE : COMPTES_PRODUIT;

  function changerType(t) {
    const famille = TYPES_REGULARISATION[t].famille;
    const liste = famille === 'charge' ? COMPTES_CHARGE : COMPTES_PRODUIT;
    setForm(f => ({ ...f, type: t, compte: liste.some(([c]) => c === f.compte) ? f.compte : (famille === 'charge' ? '616' : '706') }));
  }

  async function ajouter() {
    const montant = Number(form.montant);
    if (!(montant > 0)) { toast.error('Saisis un montant supérieur à 0.'); return; }
    setEnCours(true);
    try {
      await api.post('/comptabilite/etats/regularisations', { entreprise_id: entreprise.id, annee, ...form, montant });
      toast.success('Régularisation enregistrée. Les états financiers se mettent à jour dans quelques instants.');
      setForm(f => ({ ...formVide, type: f.type, compte: f.compte }));
      await charger();
    } catch (e) {
      toast.error((e.response && e.response.data && e.response.data.message) || 'Erreur.');
    } finally { setEnCours(false); }
  }

  async function supprimer(g) {
    if (!window.confirm(`Supprimer cette régularisation (${TYPES_REGULARISATION[g.type].nom}, ${fmt(g.montant)} Ar) ?`)) return;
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
        À remplir avant la clôture de {annee}, quand une opération est payée ou facturée dans une année mais concerne l'autre.
        Chaque ligne est passée au 31/12/{annee} puis annulée automatiquement au 01/01/{annee + 1} : le résultat et le bilan de chaque année restent justes.
        Les factures normales n'ont rien à changer.
      </p>

      <RepartitionFactures entrepriseId={entreprise.id} annee={annee} />

      <h3 style={{ color: '#004d5a' }}>Sans facture à sélectionner (charge à payer, produits…)</h3>
      <p style={{ color: '#555', fontSize: '13px' }}>
        Une facture déjà saisie (client, fournisseur ou divers) se répartit dans le tableau ci-dessus : ne la ressaisis pas ci-dessous.
      </p>

      <details style={{ ...styles.card, padding: '12px 16px' }}>
        <summary style={{ cursor: 'pointer', color: '#004d5a', fontWeight: 'bold', fontSize: '14px' }}>
          Quand utiliser ce formulaire, et quand ne pas l'utiliser ?
        </summary>
        <p style={{ fontSize: '13px', color: '#444', margin: '10px 0 6px' }}>
          Question à te poser : <b>à quelle année appartient vraiment l'opération ?</b> L'outil la range selon la date de la facture.
          Si cette date est la bonne année, il n'y a rien à faire. Si l'opération appartient à une autre année que sa date, utilise ce formulaire.
        </p>
        <div style={{ fontWeight: 'bold', color: '#2e7d32', fontSize: '13px', margin: '10px 0 4px' }}>✅ À utiliser</div>
        <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#444' }}>
          {CAS_A_UTILISER.map(([titre, texte]) => <li key={titre} style={{ marginBottom: '4px' }}><b>{titre}.</b> {texte}</li>)}
        </ul>
        <div style={{ fontSize: '12px', color: '#666', margin: '6px 0 0' }}>
          Pour une facture déjà saisie, utilise le tableau « Répartir une facture » : choisis les mois, l'outil calcule la part de chaque année.
        </div>
        <div style={{ fontWeight: 'bold', color: '#c62828', fontSize: '13px', margin: '12px 0 4px' }}>❌ À ne pas utiliser</div>
        <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#444' }}>
          {CAS_A_NE_PAS_UTILISER.map(([titre, texte]) => <li key={titre} style={{ marginBottom: '4px' }}><b>{titre}.</b> {texte}</li>)}
        </ul>
        <div style={{ fontSize: '12px', color: '#666', marginTop: '10px' }}>
          Ne modifie pas la facture elle-même : laisse-la à sa date réelle, le formulaire ajoute seulement l'ajustement.
          L'annulation au 01/01 de l'année suivante est automatique : ne la ressaisis pas.
          Si tu as déjà daté une facture reçue en janvier au mois de décembre pour qu'elle tombe dans l'année écoulée, ne saisis pas en plus une charge à payer (ce serait un doublon).
        </div>
      </details>

      {clos && (
        <div style={{ ...styles.card, background: '#fff3e0', color: '#e65100', fontSize: '13px' }}>
          L'exercice {annee} est clôturé : les régularisations ne peuvent plus être ajoutées ni supprimées.
        </div>
      )}

      {!clos && (
        <div style={styles.card}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 2fr 1fr 2fr auto', gap: '10px', alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: '12px', color: '#666' }}>Type</label>
              <select style={styles.input} value={form.type} onChange={e => changerType(e.target.value)}>
                {Object.entries(TYPES_REGULARISATION).map(([k, v]) => <option key={k} value={k}>{v.nom}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#666' }}>Libellé</label>
              <input style={styles.input} maxLength={120} placeholder="Ex. Assurance véhicule 2027"
                value={form.libelle} onChange={e => setForm({ ...form, libelle: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#666' }}>Montant (Ar)</label>
              <input style={styles.input} type="number" min="0" value={form.montant}
                onChange={e => setForm({ ...form, montant: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#666' }}>{type.famille === 'charge' ? 'Compte de charge concerné' : 'Compte de produit concerné'}</label>
              <select style={styles.input} value={form.compte} onChange={e => setForm({ ...form, compte: e.target.value })}>
                {comptes.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
              </select>
            </div>
            <button disabled={enCours} onClick={ajouter}
              style={{ ...styles.boutonPrimaire, background: '#004d5a', color: 'white', padding: '10px 16px', fontSize: '14px' }}>
              Ajouter
            </button>
          </div>
          <div style={{ fontSize: '12px', color: '#888', marginTop: '8px' }}>
            {type.aide} Compte du bilan utilisé automatiquement : {type.bilan}.
          </div>
        </div>
      )}

      <h3 style={{ color: '#004d5a' }}>Régularisations de {annee}</h3>
      <div style={{ ...styles.card, overflowX: 'auto', padding: '10px' }}>
        {donnees.regularisations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: '#666', fontSize: '13px' }}>Aucune régularisation pour {annee}.</div>
        ) : (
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
                  <td style={td}>{TYPES_REGULARISATION[g.type] ? TYPES_REGULARISATION[g.type].nom : g.type}</td>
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
        )}
      </div>

      {donnees.automatiques.length > 0 && (
        <>
          <h3 style={{ color: '#004d5a' }}>Déjà gérées automatiquement</h3>
          <div style={{ ...styles.card, padding: '10px' }}>
            <div style={{ fontSize: '12px', color: '#666', margin: '4px 6px 8px' }}>
              Factures fournisseurs datées d'une année suivante mais payées en {annee} : l'outil les place déjà en charges constatées d'avance (486). Ne les saisis pas ici.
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
