import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import { cabinetExpertService } from '../../services/api';

const st = {
  card: { background: 'white', borderRadius: '10px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '20px' },
  input: { width: '100%', padding: '8px', border: '2px solid #e0e0e0', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box' },
  label: { display: 'block', fontWeight: 'bold', color: '#333', fontSize: '12px' },
  bouton: { background: 'white', color: '#004d5a', border: '2px solid #004d5a', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' },
  boutonPlein: { background: '#004d5a', color: 'white', border: '2px solid #004d5a', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' },
  th: { padding: '8px', background: '#004d5a', color: 'white', fontSize: '12px', textAlign: 'left' },
  td: { padding: '8px', borderBottom: '1px solid #eee', fontSize: '13px' }
};
const nombre = { ...st.td, textAlign: 'right', whiteSpace: 'nowrap' };
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('fr-FR');
// Mois du calendrier de l'ordinateur, et non UTC : le 1er au matin, UTC est encore au mois d'avant.
const moisCourant = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const messageDe = (err) => err.response?.data?.message || 'Erreur. Réessaie.';
const COORDONNEES = [['email', 'E-mail'], ['telephone', 'Téléphone'], ['adresse', 'Adresse'], ['ville', 'Ville'], ['nif', 'NIF'], ['stat', 'STAT']];

function Paliers({ titre, unite, valeur, changer }) {
  const poser = (i, champ, v) => changer(valeur.map((p, j) => (j === i ? { ...p, [champ]: v } : p)));
  return (
    <fieldset style={{ border: '1px solid #e0e0e0', borderRadius: '8px', padding: '10px' }}>
      <legend style={st.label}>{titre}</legend>
      {valeur.map((p, i) => (
        <div key={i} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px', fontSize: '12px' }}>
          {p.jusqua === null ? <span style={{ flex: 1 }}>{valeur.length > 1 ? 'Au-delà' : 'Tous'}</span> : (
            <label style={{ flex: 1 }}>Jusqu'à<input style={st.input} type="number" min="1" step="1" value={p.jusqua} onChange={(e) => poser(i, 'jusqua', e.target.value)} /></label>
          )}
          <label style={{ flex: 1 }}>Ar par {unite}<input style={st.input} type="number" min="0" value={p.prix} onChange={(e) => poser(i, 'prix', e.target.value)} /></label>
          {valeur.length > 1 && p.jusqua !== null && <button type="button" aria-label="Retirer cette tranche" style={{ ...st.bouton, padding: '4px 8px' }} onClick={() => changer(valeur.filter((_, j) => j !== i))}>×</button>}
        </div>
      ))}
      <button type="button" style={{ ...st.bouton, padding: '4px 8px', fontSize: '12px' }}
        onClick={() => changer([...valeur.slice(0, -1), { jusqua: '', prix: valeur[valeur.length - 1].prix }, valeur[valeur.length - 1]])}>+ Tranche</button>
    </fieldset>
  );
}

function Tarif({ valeur, changer }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px', alignItems: 'start' }}>
      <div>
        <label style={st.label}>Fixe par mois (Ar)<input style={st.input} type="number" min="0" value={valeur.fixe} onChange={(e) => changer({ ...valeur, fixe: e.target.value })} /></label>
        <label style={{ ...st.label, marginTop: '10px' }}>Écriture à la main en plus (Ar)<input style={st.input} type="number" min="0" value={valeur.ecriture} onChange={(e) => changer({ ...valeur, ecriture: e.target.value })} /></label>
        <label style={{ ...st.label, marginTop: '10px' }}>Délai de paiement (jours)<input style={st.input} type="number" min="1" max="365" step="1" value={valeur.delai} onChange={(e) => changer({ ...valeur, delai: e.target.value })} /></label>
      </div>
      <Paliers titre="Fichiers lus" unite="fichier" valeur={valeur.fichiers} changer={(fichiers) => changer({ ...valeur, fichiers })} />
      <Paliers titre="Lignes de salaire" unite="salarié" valeur={valeur.salaires} changer={(salaires) => changer({ ...valeur, salaires })} />
    </div>
  );
}

// Facturation mensuelle des cabinets d'Arivotek Expert : quantités lues dans Expert, tarif modifiable, montant calculé,
// facture créée dans le compte de facturation (le même que pour les entreprises).
export default function FacturationExpert() {
  const [tarif, setTarif] = useState(null);
  const [enregistre, setEnregistre] = useState(true);
  const [periode, setPeriode] = useState(moisCourant());
  const [apercu, setApercu] = useState(null);
  const [choisis, setChoisis] = useState({});
  const [fiche, setFiche] = useState(null); // cabinet dont on modifie le tarif et les coordonnées
  const [resultats, setResultats] = useState(null);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    cabinetExpertService.lireTarif().then((r) => { setTarif(r.data.data.tarif); setEnregistre(r.data.data.enregistre); }, (err) => toast.error(messageDe(err)));
  }, []);
  const calculer = useCallback(async () => {
    setEnCours(true); setErreur('');
    try {
      const { data } = (await cabinetExpertService.apercu(periode)).data;
      setApercu(data);
      setChoisis(Object.fromEntries(data.lignes.map((l) => [l.cabinet_id, l.statut === 'A_FACTURER'])));
    } catch (err) { setApercu(null); setErreur(messageDe(err)); }
    finally { setEnCours(false); }
  }, [periode]);
  useEffect(() => { setResultats(null); setFiche(null); setApercu(null); calculer(); }, [calculer]);

  async function enregistrerTarif() {
    try {
      const r = await cabinetExpertService.enregistrerTarif(tarif);
      setTarif(r.data.data.tarif); setEnregistre(true); toast.success(r.data.message);
      calculer();
    } catch (err) { toast.error(messageDe(err)); }
  }
  async function enregistrerFiche(e) {
    e.preventDefault();
    try {
      await cabinetExpertService.modifierFacturation(fiche.cabinet_id, { ...fiche.coordonnees, tarif: fiche.tarif });
      setFiche(null); toast.success('Cabinet enregistré.');
      calculer();
    } catch (err) { toast.error(messageDe(err)); }
  }

  const selection = (apercu?.lignes || []).filter((l) => choisis[l.cabinet_id] && l.statut === 'A_FACTURER');
  const total = selection.reduce((s, l) => s + l.total, 0);
  async function creer() {
    if (!window.confirm(`Créer ${selection.length} facture(s) pour ${apercu.libelle}, total ${fmt(total)} Ar ?`)) return;
    setEnCours(true);
    try {
      const r = await cabinetExpertService.generer({ periode: apercu.periode, cabinet_ids: selection.map((l) => l.cabinet_id) });
      setResultats(r.data.resultats); toast.success(r.data.message);
      await calculer();
    } catch (err) { toast.error(messageDe(err)); }
    finally { setEnCours(false); }
  }
  function exporter() {
    const XLSX = require('xlsx');
    const lignes = [['Cabinet', 'Fichiers lus', 'Lignes de salaire', 'Écritures à la main', 'Dont au-delà', 'Fixe (Ar)', 'Fichiers (Ar)', 'Salaires (Ar)', 'Écritures (Ar)', 'Total (Ar)', 'État'],
      ...apercu.lignes.map((l) => [l.nom, l.fichiers, l.salaires, l.ecritures, l.audela, l.montant_fixe, l.montant_fichiers, l.montant_salaires, l.montant_ecritures, l.total, l.raison || 'À facturer'])];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lignes), 'Cabinets');
    XLSX.writeFile(wb, `Cabinets_Expert_${apercu.periode}.xlsx`);
  }

  return (
    <div style={{ padding: '24px', maxWidth: '1100px' }}>
      <h2 style={{ color: '#004d5a', marginTop: 0 }}>💳 Facturation des cabinets Arivotek Expert</h2>

      <div style={st.card}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>Tarif général</h3>
        {!enregistre && <p style={{ color: '#c62828', fontSize: '13px' }}>Ces prix sont une proposition. Vérifie-les et enregistre : aucune facture ne peut être créée avant.</p>}
        {tarif && <Tarif valeur={tarif} changer={setTarif} />}
        {tarif && <button style={{ ...st.boutonPlein, marginTop: '12px' }} onClick={enregistrerTarif}>Enregistrer le tarif</button>}
      </div>

      <div style={st.card}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'end', flexWrap: 'wrap', marginBottom: '14px' }}>
          <label style={st.label}>Facture du mois de<input style={{ ...st.input, width: '180px', display: 'block' }} type="month" value={periode} max={moisCourant()} onChange={(e) => e.target.value && setPeriode(e.target.value)} /></label>
          {apercu && <button style={st.bouton} onClick={exporter}>Télécharger en Excel</button>}
          <span style={{ fontSize: '12px', color: '#666', flex: 1, minWidth: '240px' }}>
            {apercu ? `La facture de ${apercu.libelle} contient le fixe et les quantités de ${apercu.libelle_facturee}.` : 'La facture contient le fixe et les quantités du mois précédent.'} Rien n'est créé tant que tu n'as pas cliqué sur « Créer ».
          </span>
        </div>
        {erreur && <p role="alert" style={{ color: '#c62828' }}>{erreur} <button style={st.bouton} onClick={calculer}>Réessayer</button></p>}
        {enCours && !apercu && <p style={{ color: '#888' }}>Calcul…</p>}
        {apercu && (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>{['', 'Cabinet', `Fixe de ${apercu.libelle_facturee} (Ar)`, 'Fichiers lus', 'Lignes de salaire', 'Écritures à la main', 'Total (Ar)', 'État', ''].map((h, i) => <th key={i} style={st.th}>{h}</th>)}</tr></thead>
                <tbody>
                  {apercu.lignes.length === 0 && <tr><td style={{ ...st.td, textAlign: 'center', color: '#888' }} colSpan={9}>Aucun cabinet.</td></tr>}
                  {apercu.lignes.map((l) => (
                    <tr key={l.cabinet_id}>
                      <td style={st.td}><input type="checkbox" aria-label={`Facturer ${l.nom}`} disabled={l.statut !== 'A_FACTURER'} checked={!!choisis[l.cabinet_id] && l.statut === 'A_FACTURER'} onChange={(e) => setChoisis({ ...choisis, [l.cabinet_id]: e.target.checked })} /></td>
                      <td style={{ ...st.td, fontWeight: 'bold' }}>{l.nom}{!l.actif && ' (suspendu)'}{l.tarif && <div style={{ fontWeight: 'normal', color: '#666', fontSize: '11px' }}>tarif particulier</div>}</td>
                      <td style={nombre}>{fmt(l.montant_fixe)}</td>
                      <td style={nombre}>{fmt(l.fichiers)}<div style={{ color: '#666', fontSize: '11px' }}>{fmt(l.montant_fichiers)} Ar</div></td>
                      <td style={nombre}>{fmt(l.salaires)}<div style={{ color: '#666', fontSize: '11px' }}>{fmt(l.montant_salaires)} Ar</div></td>
                      <td style={nombre}>{fmt(l.ecritures)}{apercu.comprises !== null && ` / ${fmt(apercu.comprises)}`}<div style={{ color: l.audela ? '#c62828' : '#666', fontSize: '11px' }}>{fmt(l.montant_ecritures)} Ar</div></td>
                      <td style={{ ...nombre, fontWeight: 'bold' }}>{fmt(l.total)}</td>
                      <td style={{ ...st.td, fontSize: '12px', color: l.statut === 'A_FACTURER' ? '#2e7d32' : '#666' }}>{l.statut === 'A_FACTURER' ? 'À facturer' : l.raison}</td>
                      <td style={st.td}><button style={{ ...st.bouton, padding: '4px 8px', fontSize: '12px' }} onClick={() => setFiche({ cabinet_id: l.cabinet_id, nom: l.nom, tarif: l.tarif, coordonnees: l.coordonnees })}>Modifier</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', flexWrap: 'wrap', gap: '8px' }}>
              <strong style={{ color: '#004d5a' }}>{selection.length} facture(s) sélectionnée(s), {fmt(total)} Ar</strong>
              <button style={{ ...st.boutonPlein, opacity: !selection.length || enCours ? 0.5 : 1 }} disabled={!selection.length || enCours} onClick={creer}>Créer les factures</button>
            </div>
          </>
        )}
        {resultats && (
          <div style={{ marginTop: '16px', padding: '12px', background: '#f1f8e9', borderRadius: '8px', fontSize: '13px' }}>
            {resultats.creees.map((r) => <div key={r.numero}>✅ {r.numero}, {r.client} : {fmt(r.montant)} Ar</div>)}
            {resultats.ignorees.map((r) => <div key={r.client}>⏭ {r.client} : {r.raison}</div>)}
            {resultats.erreurs.map((r) => <div key={r.client} style={{ color: '#c62828' }}>❌ {r.client} : {r.erreur}</div>)}
          </div>
        )}
      </div>

      {fiche && (
        <form style={st.card} onSubmit={enregistrerFiche}>
          <h3 style={{ color: '#004d5a', marginTop: 0 }}>{fiche.nom}</h3>
          <p style={{ fontSize: '12px', color: '#666' }}>Ces coordonnées apparaissent sur ses factures.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            {COORDONNEES.map(([cle, libelle]) => (
              <label key={cle} style={st.label}>{libelle}<input style={st.input} type={cle === 'email' ? 'email' : 'text'} value={fiche.coordonnees[cle]} onChange={(e) => setFiche({ ...fiche, coordonnees: { ...fiche.coordonnees, [cle]: e.target.value } })} /></label>
            ))}
          </div>
          <label style={{ display: 'block', margin: '14px 0', fontSize: '14px' }}>
            <input type="checkbox" checked={!!fiche.tarif} onChange={(e) => setFiche({ ...fiche, tarif: e.target.checked ? tarif : null })} /> Tarif particulier pour ce cabinet
          </label>
          {fiche.tarif && <Tarif valeur={fiche.tarif} changer={(t) => setFiche({ ...fiche, tarif: t })} />}
          <div style={{ marginTop: '14px', display: 'flex', gap: '8px' }}>
            <button type="submit" style={st.boutonPlein}>Enregistrer</button>
            <button type="button" style={st.bouton} onClick={() => setFiche(null)}>Annuler</button>
          </div>
        </form>
      )}
    </div>
  );
}
