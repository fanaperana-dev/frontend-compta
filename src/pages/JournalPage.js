import { formater2Decimales } from '../utils/excel2Decimales';
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useBanques, useOptionBanques } from '../hooks/useModesPaiement';
import GestionComptesBancaires from '../components/GestionComptesBancaires';
import useSoumission from '../hooks/useSoumission';
import { usePagination, BarrePagination } from '../components/Pagination';
const API_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
const styles = {
  boutonPrimaire: {
    background: 'white', color: '#004d5a', border: '2px solid #004d5a',
    padding: '6px 12px', borderRadius: '6px', cursor: 'pointer',
    fontSize: '12px', fontWeight: 'normal'
  },
  boutonSecondaire: {
    background: 'white', color: '#004d5a', border: '2px solid #004d5a',
    padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px'
  },
  input: {
    width: '100%', padding: '10px', border: '2px solid #e0e0e0',
    borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', outline: 'none'
  },
  label: {
    display: 'block', marginBottom: '5px', fontWeight: 'bold',
    color: '#333', fontSize: '13px'
  },
  card: {
    background: 'white', borderRadius: '10px', padding: '20px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '20px'
  }
};

const journaux = [
  { id: 'BANQUE', label: '🏦 Banque', description: 'Virement, Carte, Chèque' },
  { id: 'ESPECES', label: '💵 Espèces', description: 'Paiements en espèces' },
  { id: 'MVOLA', label: '📱 Mvola', description: 'Paiements Mvola' },
  { id: 'ORANGE', label: '🟠 Orange Money', description: 'Paiements Orange Money' },
  { id: 'AIRTEL', label: '🔴 Airtel Money', description: 'Paiements Airtel Money' },
  { id: 'ASSOCIE', label: '🤝 Associé', description: 'Opérations associé' }
];

function OngletJournal({ typeJournal }) {
  const { enCours: envoiEnCours, soumettre } = useSoumission();
  const { entreprise } = useAuth();
  const banquesSup = useBanques().filter(b => b.numero_ordre >= 2);
  const [operations, setOperations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [syncEnCours, setSyncEnCours] = useState(false);
  const [modalSoldesOuverture, setModalSoldesOuverture] = useState(false);
  const [anneeOuverture, setAnneeOuverture] = useState(new Date().getFullYear());
  const [ouvertureDevise, setOuvertureDevise] = useState({}); // comptes bancaires en devise : { type_journal: { montant, taux } }
  const banquesDevise = banquesSup.filter(b => b.devise && b.devise !== 'MGA');
  const [soldesOuverture, setSoldesOuverture] = useState({
    BANQUE: 0, CAISSE: 0, MVOLA: 0,
    ORANGE: 0, AIRTEL: 0, ASSOCIE: 0, ESPECES: 0
  });

  useEffect(() => { chargerOperations(); }, [typeJournal]);

  async function chargerOperations() {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        type_journal: typeJournal,
        ...(dateDebut && { date_debut: dateDebut }),
        ...(dateFin && { date_fin: dateFin })
      });
      const res = await fetch(
        `${API_URL}/api/journal/${entreprise.id}?${params}`,
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      const data = await res.json();
      setOperations(data.data || []);
    } catch (err) {
      toast.error('Erreur chargement journal.');
    } finally {
      setLoading(false);
    }
  }
  
  async function synchroniser() {
    setSyncEnCours(true);
    try {
      toast.info('Synchronisation en cours...');
      
      const res = await fetch(
        `${API_URL}/api/journal/synchroniser/${entreprise.id}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        }
      );
     
      const data = await res.json();
      if (data.success) {
        toast.success(`${data.nombre} opération(s) synchronisée(s) !`);
        chargerOperations();
      }
    } catch (err) {
      toast.error('Erreur synchronisation.');
    }finally {
    setSyncEnCours(false);
    }
  }
  async function chargerSoldesOuverture(annee) {
  try {
    const res = await fetch(
      `${API_URL}/api/journal/soldes-ouverture/${entreprise.id}/${annee}`,
      { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
    );
    const data = await res.json();
    if (data.success && data.data) {
      const soldes = { BANQUE: 0, CAISSE: 0, MVOLA: 0, ORANGE: 0, AIRTEL: 0, ASSOCIE: 0, ESPECES: 0 };
      data.data.forEach(s => { soldes[s.type_journal] = Number(s.solde_ouverture); });
      const od = {};
      data.data.forEach(s => { if (s.solde_ouverture_devise !== null && s.solde_ouverture_devise !== undefined) od[s.type_journal] = { montant: s.solde_ouverture_devise, taux: s.taux_ouverture }; });
      setOuvertureDevise(od);
      banquesSup.forEach(b => { if (soldes[b.type_journal] === undefined) soldes[b.type_journal] = 0; });
      setSoldesOuverture(soldes);
    }
  } catch (err) {
    toast.error('Erreur chargement soldes ouverture.');
  }
}

async function sauvegarderSoldesOuverture() {
  try {
    const typesDevise = new Set(banquesDevise.map(b => b.type_journal));
    for (const b of banquesDevise) {
      const o = ouvertureDevise[b.type_journal] || {};
      if (Number(o.montant) !== 0 && !(Number(o.taux) > 0) && o.montant !== undefined && o.montant !== '') { toast.error(`${b.libelle} : indique le cours d'ouverture (cours du 31/12 précédent).`); return; }
    }
    for (const [type_journal, solde_ouverture] of Object.entries(soldesOuverture)) {
      if (typesDevise.has(type_journal)) continue; // compte en devise : enregistré plus bas (montant en devise × cours)
      await fetch(`${API_URL}/api/journal/soldes-ouverture`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          entreprise_id: entreprise.id,
          type_journal,
          annee: anneeOuverture,
          solde_ouverture
        })
      });
    }
    for (const b of banquesDevise) {
      const o = ouvertureDevise[b.type_journal] || {};
      const rep = await fetch(`${API_URL}/api/journal/soldes-ouverture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ entreprise_id: entreprise.id, type_journal: b.type_journal, annee: anneeOuverture,
          solde_ouverture_devise: Number(o.montant) || 0, taux_ouverture: Number(o.taux) || 1 })
      });
      const d = await rep.json();
      if (!d.success) { toast.error(d.message || 'Erreur solde en devise.'); return; }
    }
    toast.success('Soldes d\'ouverture enregistrés !');
    setModalSoldesOuverture(false);
    synchroniser(); // Resynchroniser pour recalculer
  } catch (err) {
    toast.error('Erreur sauvegarde soldes ouverture.');
  }
}
  function exporterExcel() {
    const XLSX = require('xlsx');
    const donnees = operations.map(op => ({
      'N°': op.numero_ligne,
      'Date': op.date_operation
        ? new Date(op.date_operation).toLocaleDateString('fr-FR')
        : '',
      'Compte': op.numero_compte || '',
      'Libellé': op.libelle || '',
      'Débit (Ar)': op.debit || 0,
      'Crédit (Ar)': op.credit || 0,
      'Solde (Ar)': op.solde_cumul || 0,
      'N° Facture': op.numero_facture || '',
      'Source': op.source || ''
    }));

    // Ligne totaux
    donnees.push({
      'N°': '',
      'Date': '',
      'Compte': '',
      'Libellé': 'TOTAL',
      'Débit (Ar)': operations.reduce((s, op) => s + Number(op.debit || 0), 0),
      'Crédit (Ar)': operations.reduce((s, op) => s + Number(op.credit || 0), 0),
      'Solde (Ar)': operations.length > 0
        ? Number(operations[operations.length - 1].solde_cumul)
        : 0,
      'N° Facture': '',
      'Source': ''
    });

    const ws = XLSX.utils.json_to_sheet(donnees);

    formater2Decimales(ws);
    ws['!cols'] = [
      { wch: 6 }, { wch: 12 }, { wch: 10 }, { wch: 35 },
      { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 20 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Journal ${typeJournal}`);
    XLSX.writeFile(wb, `Journal_${typeJournal}_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.xlsx`);
    toast.success('Export Excel téléchargé !');
  }

  // Totaux
  const totalDebit = operations.reduce((s, op) => s + Number(op.debit || 0), 0);
  const totalCredit = operations.reduce((s, op) => s + Number(op.credit || 0), 0);
  const soldeFinal = operations.length > 0
    ? Number(operations[operations.length - 1].solde_cumul)
    : 0;

  // Affichage : les opérations les plus récentes en haut (le solde cumulé, lui, reste calculé du plus ancien au plus récent)
  const operationsRecentesDabord = React.useMemo(() => [...operations].reverse(), [operations]);
  const pg = usePagination(operationsRecentesDabord);
  if (loading) return <div style={{ textAlign: 'center', padding: '50px' }}>Chargement...</div>;

  return (
    <div>
      {modalSoldesOuverture && (
        <div style={styles.modal}>
          <div style={{ ...styles.modalContent, width: '500px' }}>
            <h3 style={{ color: '#004d5a', marginTop: 0 }}>
            💰 Soldes d'ouverture journal
           </h3>
          <div style={{ background: '#e3f2fd', borderRadius: '8px',
            padding: '12px', marginBottom: '15px', fontSize: '12px', color: '#1565c0' }}>
            ℹ️ Saisissez le solde de départ pour chaque compte.
            Si c'est une nouvelle entreprise, laissez à 0.
          </div>
          <div style={{ marginBottom: '15px' }}>
            <label style={styles.label}>Année</label>
            <select style={styles.input} value={anneeOuverture}
              onChange={e => {
               setAnneeOuverture(Number(e.target.value));
               chargerSoldesOuverture(Number(e.target.value));
              }}>
              {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map(a => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              { key: 'BANQUE', label: '🏦 Banque' },
              { key: 'CAISSE', label: '💵 Caisse' },
              { key: 'MVOLA', label: '📱 MVola' },
              { key: 'ORANGE', label: '📱 Orange Money' },
              { key: 'AIRTEL', label: '📱 Airtel Money' },
              { key: 'ASSOCIE', label: '👤 Associé' },
              { key: 'ESPECES', label: '💶 Espèces' },
              ...banquesSup.filter(b => !(b.devise && b.devise !== 'MGA')).map(b => ({ key: b.type_journal, label: `🏦 ${b.libelle}` }))
            ].map(({ key, label }) => (
               <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                <label style={{ ...styles.label, margin: 0, width: '150px' }}>{label}</label>
                <input style={{ ...styles.input, width: '200px' }}
                  type="number"
                  value={soldesOuverture[key] || 0}
                  onChange={e => setSoldesOuverture({
                    ...soldesOuverture, [key]: Number(e.target.value)
                  })} />
                <span style={{ fontSize: '12px', color: '#666' }}>Ar</span>
               </div>
              ))}
            {banquesDevise.map(b => {
              const o = ouvertureDevise[b.type_journal] || { montant: '', taux: '' };
              const maj = (patch) => setOuvertureDevise({ ...ouvertureDevise, [b.type_journal]: { ...o, ...patch } });
              const total = Math.round((Number(o.montant) || 0) * (Number(o.taux) || 0) * 100) / 100;
              return (
                <div key={b.type_journal} style={{ background: '#f3f8ff', border: '1px solid #c5dcf5', borderRadius: '8px', padding: '10px' }}>
                  <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '6px' }}>🏦 {b.libelle} <span style={{ color: '#0d47a1' }}>(compte en {b.devise})</span></div>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input style={{ ...styles.input, width: '150px' }} type="number" step="any" placeholder={`Solde en ${b.devise}`} value={o.montant}
                      onChange={e => maj({ montant: e.target.value })} />
                    <span style={{ fontSize: '12px' }}>×</span>
                    <input style={{ ...styles.input, width: '150px' }} type="number" step="any" placeholder="Cours au 31/12 précédent" value={o.taux}
                      onChange={e => maj({ taux: e.target.value })} />
                  </div>
                  <div style={{ fontSize: '12px', color: '#555', marginTop: '4px' }}>= <strong>{total.toLocaleString('fr-FR')} Ar</strong> (valeur d'ouverture dans la comptabilité)</div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
            <button style={styles.boutonSecondaire}
              onClick={() => setModalSoldesOuverture(false)}>Annuler</button>
            <button style={{ ...styles.boutonPrimaire, opacity: envoiEnCours ? 0.6 : 1 }}
              onClick={() => soumettre(sauvegarderSoldesOuverture)} disabled={envoiEnCours}>
            {envoiEnCours ? '⏳ Patientez...' : '💾 Enregistrer et recalculer'}
          </button>
          </div>
         </div>
      </div>
      )}
      {/* Filtres */}
      <div style={styles.card}>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <label style={styles.label}>Date début</label>
            <input style={{ ...styles.input, width: '160px' }} type="date"
              value={dateDebut} onChange={e => setDateDebut(e.target.value)} />
          </div>
          <div>
            <label style={styles.label}>Date fin</label>
            <input style={{ ...styles.input, width: '160px' }} type="date"
              value={dateFin} onChange={e => setDateFin(e.target.value)} />
          </div>
          <button style={styles.boutonPrimaire} onClick={chargerOperations}>
            🔍 Filtrer
          </button>
          <button style={styles.boutonSecondaire}
            onClick={() => {
              chargerSoldesOuverture(anneeOuverture);
              setModalSoldesOuverture(true);
            }}>
             💰 Soldes ouverture
          </button>
          <button style={{ ...styles.boutonSecondaire, color: '#e65100', borderColor: '#e65100' }}
            onClick={synchroniser}>
            🔄 Synchroniser
          </button>
          <button style={{ ...styles.boutonSecondaire, color: '#2e7d32', borderColor: '#2e7d32' }}
            onClick={exporterExcel}>
            📊 Excel
          </button>
        </div>
      </div>

      {/* Résumé */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '20px' }}>
        <div style={{ ...styles.card, textAlign: 'center', marginBottom: 0 }}>
          <div style={{ fontSize: '12px', color: '#666' }}>Total Débit</div>
          <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#c62828' }}>
            {totalDebit.toLocaleString('fr-FR')} Ar
          </div>
        </div>
        <div style={{ ...styles.card, textAlign: 'center', marginBottom: 0 }}>
          <div style={{ fontSize: '12px', color: '#666' }}>Total Crédit</div>
          <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#2e7d32' }}>
            {totalCredit.toLocaleString('fr-FR')} Ar
          </div>
        </div>
        <div style={{ ...styles.card, textAlign: 'center', marginBottom: 0 }}>
          <div style={{ fontSize: '12px', color: '#666' }}>Solde</div>
          <div style={{ fontSize: '18px', fontWeight: 'bold',
            color: soldeFinal >= 0 ? '#2e7d32' : '#c62828' }}>
            {soldeFinal.toLocaleString('fr-FR')} Ar
          </div>
        </div>
      </div>

      {/* Tableau */}
      <div style={styles.card}>
        {operations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
            Aucune opération trouvée.
            <br />
            <button 
               style={{ ...styles.boutonSecondaire, marginTop: '10px', opacity: syncEnCours ? 0.6 : 1 }}
               disabled={syncEnCours}
               onClick={synchroniser}
            >
              {syncEnCours ? '⏳ Synchronisation...' : '🔄 Synchroniser maintenant'}
            </button>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#004d5a', color: 'white' }}>
                {['Date', 'Compte', 'Libellé', 'Débit (Ar)', 'Crédit (Ar)', 'Solde (Ar)', 'N° Facture'].map(h => (
                  <th key={h} style={{ padding: '10px', textAlign: h.includes('Ar') ? 'right' : 'left', fontSize: '12px' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pg.items.map((op, i) => (
                <tr key={op.id} style={{
                  background: i % 2 === 0 ? 'white' : '#fafafa',
                  borderBottom: '1px solid #f0f0f0'
                }}>
                  
                  <td style={{ padding: '8px', fontSize: '12px' }}>
                    {op.date_operation
                      ? new Date(op.date_operation).toLocaleDateString('fr-FR')
                      : '—'}
                  </td>
                  <td style={{ padding: '8px', fontSize: '12px', fontWeight: 'bold', color: '#004d5a' }}>
                    {op.numero_compte || '—'}
                  </td>
                  <td style={{ padding: '8px', fontSize: '12px' }}>
                    {op.libelle || '—'}
                  </td>
                  <td style={{ padding: '8px', fontSize: '12px', textAlign: 'right', color: '#c62828' }}>
                    {Number(op.debit || 0) > 0
                      ? Number(op.debit).toLocaleString('fr-FR')
                      : '—'}
                  </td>
                  <td style={{ padding: '8px', fontSize: '12px', textAlign: 'right', color: '#2e7d32' }}>
                    {Number(op.credit || 0) > 0
                      ? Number(op.credit).toLocaleString('fr-FR')
                      : '—'}
                  </td>
                  <td style={{ padding: '8px', fontSize: '12px', textAlign: 'right',
                    fontWeight: 'bold',
                    color: Number(op.solde_cumul) >= 0 ? '#2e7d32' : '#c62828' }}>
                    {Number(op.solde_cumul || 0).toLocaleString('fr-FR')}
                  </td>
                  <td style={{ padding: '8px', fontSize: '12px', color: '#666' }}>
                    {op.numero_facture || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: '#004d5a', color: 'white' }}>
                <td colSpan={3} style={{ padding: '9px', fontWeight: 'bold' }}>TOTAL</td>
                <td style={{ padding: '9px', textAlign: 'right', fontWeight: 'bold' }}>
                  {totalDebit.toLocaleString('fr-FR')}
                </td>
                <td style={{ padding: '9px', textAlign: 'right', fontWeight: 'bold' }}>
                  {totalCredit.toLocaleString('fr-FR')}
                </td>
                <td style={{ padding: '9px', textAlign: 'right', fontWeight: 'bold' }}>
                  {soldeFinal.toLocaleString('fr-FR')}
                </td>
                <td></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        )}
          <BarrePagination p={pg} />
      </div>
    </div>
  );
}

export default function JournalPage() {
  const { entreprise } = useAuth();
  const [ongletActif, setOngletActif] = useState('BANQUE');
  const banques = useBanques(); // vide tant qu'il n'y a qu'une banque
  const optionBanques = useOptionBanques();
  const [gestionBanques, setGestionBanques] = useState(false);
  const onglets = journaux.flatMap(j => (j.id === 'BANQUE' && banques.length
    ? banques.map(b => ({ id: b.type_journal, label: `🏦 ${b.libelle}`, description: b.banque || '' }))
    : [j]));

  return (
    <div>
      {entreprise.assujettie_tva && (
        <div style={{ fontSize: '13px', color: '#1565c0', background: '#e3f2fd', borderRadius: '8px', padding: '8px 12px', marginBottom: '12px' }}>
          Journal de trésorerie : montants <strong>TTC</strong> (argent réellement encaissé ou payé, TVA comprise).
        </div>
      )}
      {optionBanques && <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
        <button onClick={() => setGestionBanques(true)}
          style={{ padding: '6px 14px', border: '1px solid #004d5a', borderRadius: '6px', background: 'white', color: '#004d5a', cursor: 'pointer', fontSize: '13px' }}>
          🏦 Comptes bancaires
        </button>
      </div>}
      {gestionBanques && <GestionComptesBancaires onClose={() => setGestionBanques(false)} />}
      {/* Onglets */}
      <div style={{
        display: 'flex', gap: '0', marginBottom: '20px',
        borderBottom: '2px solid #e0e0e0', overflowX: 'auto'
      }}>
        {onglets.map(j => (
          <button key={j.id} onClick={() => setOngletActif(j.id)}
            style={{
              padding: '12px 20px', border: 'none', whiteSpace: 'nowrap',
              borderBottom: ongletActif === j.id ? '3px solid #004d5a' : '3px solid transparent',
              background: 'transparent',
              color: ongletActif === j.id ? '#004d5a' : '#666',
              fontWeight: ongletActif === j.id ? 'bold' : 'normal',
              fontSize: '13px', cursor: 'pointer', transition: 'all 0.2s'
            }}>
            {j.label}
          </button>
        ))}
      </div>

      <OngletJournal key={ongletActif} typeJournal={ongletActif} />
    </div>
  );
}