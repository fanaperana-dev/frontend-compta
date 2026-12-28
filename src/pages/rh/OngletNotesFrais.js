import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../context/AuthContext';
import { categoriesDepenses } from '../FacturesFournisseurs';
import useModesPaiement from '../../hooks/useModesPaiement';
import { usePagination, BarrePagination } from '../../components/Pagination';
const API_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';

// Catégories d'une note de frais : les comptes de charges (classe 6), hors charges de personnel (64, saisies dans les fiches de paie)
const categoriesNotes = Object.fromEntries(Object.entries(categoriesDepenses).filter(([c]) => /^6/.test(c) && !/^64/.test(c)));
const MODES_PAIEMENT_BASE = ['Espèces', 'Virement bancaire', 'Chèque', 'Mvola', 'Orange Money', 'Airtel Money'];

const styles = {
  bouton: { background: 'white', color: '#004d5a', border: '2px solid #004d5a', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  boutonRouge: { background: 'white', color: '#c62828', border: '2px solid #c62828', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  boutonPlein: { background: '#004d5a', color: 'white', border: '2px solid #004d5a', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' },
  input: { width: '100%', padding: '10px', border: '2px solid #e0e0e0', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', outline: 'none' },
  label: { display: 'block', marginBottom: '5px', marginTop: '12px', fontWeight: 'bold', color: '#333', fontSize: '13px' },
  card: { background: 'white', borderRadius: '10px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '20px' },
  th: { padding: '8px', background: '#004d5a', color: 'white', fontSize: '12px', textAlign: 'left', whiteSpace: 'nowrap' },
  td: { padding: '8px', borderBottom: '1px solid #eee', fontSize: '13px' },
  modal: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modalContent: { background: 'white', borderRadius: '12px', padding: '30px', width: '95vw', maxWidth: '560px', maxHeight: '90vh', overflow: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }
};

const aujourdhui = () => new Date().toISOString().split('T')[0];
const fmtNb = n => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const fmtDate = d => (d ? new Date(d).toLocaleDateString('fr-FR') : '');
const TAILLE_MAX = 10 * 1024 * 1024;
const nomSalarie = s => (s ? [s.nom, s.prenom].filter(Boolean).join(' ') : '—');

const lireFichier = fichier => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('Lecture du fichier impossible.'));
  r.readAsDataURL(fichier);
});

function ChampFichier({ fichier, onChange, aide }) {
  return (
    <>
      <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => onChange(e.target.files?.[0] || null)} />
      {fichier && <span style={{ fontSize: '12px', color: '#555' }}> {fichier.name}</span>}
      {aide && <div style={{ fontSize: '11px', color: '#888', marginTop: '3px' }}>{aide}</div>}
    </>
  );
}

function FormulaireNote({ salaries, initiale, onSave, onCancel }) {
  const [form, setForm] = useState(initiale
    ? { salarie_id: initiale.salarie_id, date_note: String(initiale.date_note).slice(0, 10), intitule: initiale.intitule, categorie: initiale.categorie, sous_categorie: initiale.sous_categorie, montant: initiale.montant }
    : { salarie_id: '', date_note: aujourdhui(), intitule: '', categorie: '', sous_categorie: '', montant: '' });
  const [fichier, setFichier] = useState(null);
  const [enCours, setEnCours] = useState(false);
  // la catégorie enregistrée est un libellé : on retrouve sa clé dans la liste (même code de compte)
  const cleDe = lib => Object.keys(categoriesNotes).find(c => c.split(' - ')[0] === String(lib || '').split(' - ')[0]) || '';
  const [cat, setCat] = useState(cleDe(form.categorie));
  const sousCats = categoriesNotes[cat] || [];

  async function soumettre(e) {
    e.preventDefault();
    if (!form.salarie_id) return toast.error('Choisis un salarié.');
    if (!form.intitule.trim()) return toast.error('Saisis l\'intitulé de la note de frais.');
    if (!cat) return toast.error('Choisis la catégorie.');
    if (!(Number(form.montant) > 0)) return toast.error('Le montant doit être supérieur à 0.');
    if (fichier && fichier.size > TAILLE_MAX) return toast.error('Fichier trop lourd (10 Mo maximum).');
    setEnCours(true);
    await onSave({ ...form, categorie: cat, montant: Number(form.montant) }, fichier);
    setEnCours(false);
  }

  return (
    <div style={styles.modal}>
      <form style={styles.modalContent} onSubmit={soumettre}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>{initiale ? `Modifier ${initiale.numero}` : 'Nouvelle note de frais'}</h3>

        <label style={{ ...styles.label, marginTop: 0 }}>Salarié *</label>
        <select style={styles.input} value={form.salarie_id} disabled={!!initiale} onChange={e => setForm({ ...form, salarie_id: e.target.value })}>
          <option value="">— Choisir —</option>
          {salaries.map(s => <option key={s.id} value={s.id}>{s.matricule} – {s.nom} {s.prenom || ''}</option>)}
        </select>

        <label style={styles.label}>Intitulé de la note de frais *</label>
        <input style={styles.input} maxLength={150} placeholder="Ex. Carburant mission Toamasina" value={form.intitule}
          onChange={e => setForm({ ...form, intitule: e.target.value })} />

        <label style={styles.label}>Catégorie *</label>
        <select style={styles.input} value={cat} onChange={e => { setCat(e.target.value); setForm({ ...form, sous_categorie: '' }); }}>
          <option value="">— Choisir —</option>
          {Object.keys(categoriesNotes).map(c => <option key={c} value={c}>{c}</option>)}
        </select>

        {sousCats.length > 0 && (
          <>
            <label style={styles.label}>Sous-catégorie</label>
            <select style={styles.input} value={form.sous_categorie} onChange={e => setForm({ ...form, sous_categorie: e.target.value })}>
              <option value="">— Aucune (catégorie générale) —</option>
              {sousCats.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={styles.label}>Montant (Ar) *</label>
            <input style={styles.input} type="number" min="0" step="any" value={form.montant} onChange={e => setForm({ ...form, montant: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Date du frais *</label>
            <input style={styles.input} type="date" value={form.date_note} max={aujourdhui()} onChange={e => setForm({ ...form, date_note: e.target.value })} />
          </div>
        </div>

        {!initiale && (
          <>
            <label style={styles.label}>Pièce justificative du frais</label>
            <ChampFichier fichier={fichier} onChange={setFichier} aide="Facture, ticket ou reçu (PDF, JPG ou PNG, 10 Mo maximum). Tu peux aussi l'ajouter plus tard depuis la liste." />
          </>
        )}

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '22px' }}>
          <button type="button" style={styles.bouton} onClick={onCancel}>Annuler</button>
          <button type="submit" style={styles.boutonPlein} disabled={enCours}>{enCours ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  );
}

function FormulairePaiement({ note, onPayer, onCancel }) {
  const modesPaiement = useModesPaiement(MODES_PAIEMENT_BASE);
  const [form, setForm] = useState({ date_paiement: aujourdhui(), mode_paiement: 'Espèces' });
  const [fichier, setFichier] = useState(null);
  const [enCours, setEnCours] = useState(false);

  async function soumettre(e) {
    e.preventDefault();
    if (fichier && fichier.size > TAILLE_MAX) return toast.error('Fichier trop lourd (10 Mo maximum).');
    setEnCours(true);
    await onPayer(form, fichier);
    setEnCours(false);
  }

  return (
    <div style={styles.modal}>
      <form style={styles.modalContent} onSubmit={soumettre}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>Rembourser {note.numero}</h3>
        <p style={{ fontSize: '13px', color: '#555', margin: '0 0 6px 0' }}>
          {nomSalarie(note.salarie)} – {note.intitule} : <strong>{fmtNb(note.montant)} Ar</strong>
        </p>

        <label style={styles.label}>Moyen de paiement *</label>
        <select style={styles.input} value={form.mode_paiement} onChange={e => setForm({ ...form, mode_paiement: e.target.value })}>
          {modesPaiement.map(m => <option key={m} value={m}>{m}</option>)}
        </select>

        <label style={styles.label}>Date du paiement *</label>
        <input style={styles.input} type="date" value={form.date_paiement} min={String(note.date_note).slice(0, 10)} max={aujourdhui()}
          onChange={e => setForm({ ...form, date_paiement: e.target.value })} />

        <label style={styles.label}>Justificatif de paiement</label>
        <ChampFichier fichier={fichier} onChange={setFichier} aide="Reçu de virement, capture du transfert mobile, reçu signé… (PDF, JPG ou PNG)." />

        <p style={{ fontSize: '11px', color: '#888', marginBottom: 0 }}>
          Le paiement est inscrit dans le journal du moyen choisi et soldé dans la comptabilité. Une note payée ne peut plus être modifiée.
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '18px' }}>
          <button type="button" style={styles.bouton} onClick={onCancel}>Annuler</button>
          <button type="submit" style={styles.boutonPlein} disabled={enCours}>{enCours ? 'Paiement…' : 'Payer'}</button>
        </div>
      </form>
    </div>
  );
}

function LienPiece({ url, nom }) {
  return url
    ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: '#1565c0' }}>📎 {nom || 'Voir'}</a>
    : <span style={{ color: '#bbb' }}>—</span>;
}

export default function OngletNotesFrais() {
  const { entreprise } = useAuth();
  const [notes, setNotes] = useState([]);
  const [salaries, setSalaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);       // { note? } création / modification
  const [paiement, setPaiement] = useState(null); // note à payer
  const [filtre, setFiltre] = useState('TOUTES');
  const [recherche, setRecherche] = useState('');

  const entete = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` });

  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function charger() {
    try {
      const [rN, rS] = await Promise.all([
        fetch(`${API_URL}/api/notes-frais/${entreprise.id}`, { headers: entete() }),
        fetch(`${API_URL}/api/rh/salaries/${entreprise.id}`, { headers: entete() })
      ]);
      const [dN, dS] = await Promise.all([rN.json(), rS.json()]);
      if (!dN.success) throw new Error(dN.message);
      setNotes(dN.data || []);
      setSalaries((dS.data || []).filter(s => s.actif !== false && s.statut_emploi !== 'SORTI'));
    } catch (err) {
      toast.error(err.message || 'Erreur chargement des notes de frais.');
    } finally {
      setLoading(false);
    }
  }

  async function appeler(url, methode, corps) {
    const res = await fetch(`${API_URL}${url}`, { method: methode, headers: entete(), body: corps ? JSON.stringify(corps) : undefined });
    const data = await res.json();
    if (!data.success) throw new Error(data.message);
    return data;
  }
  const piece = async f => (f ? { fichier_base64: await lireFichier(f), nom_fichier: f.name, type_mime: f.type } : {});

  async function enregistrer(form, fichier) {
    try {
      const data = modal?.note
        ? await appeler(`/api/notes-frais/${modal.note.id}`, 'PUT', form)
        : await appeler('/api/notes-frais', 'POST', { ...form, ...(await piece(fichier)), entreprise_id: entreprise.id });
      toast.success(data.message);
      setModal(null);
      charger();
    } catch (err) {
      toast.error(err.message || 'Erreur enregistrement.');
    }
  }

  async function payer(form, fichier) {
    try {
      const data = await appeler(`/api/notes-frais/${paiement.id}/payer`, 'POST', { ...form, ...(await piece(fichier)) });
      toast.success(data.message);
      setPaiement(null);
      charger();
    } catch (err) {
      toast.error(err.message || 'Erreur paiement.');
    }
  }

  async function ajouterJustificatif(note, fichier) {
    if (!fichier) return;
    if (fichier.size > TAILLE_MAX) return toast.error('Fichier trop lourd (10 Mo maximum).');
    try {
      const data = await appeler(`/api/notes-frais/${note.id}/justificatif`, 'POST', await piece(fichier));
      toast.success(data.message);
      charger();
    } catch (err) {
      toast.error(err.message || 'Erreur justificatif.');
    }
  }

  async function supprimer(note) {
    if (!window.confirm(`Supprimer la note de frais ${note.numero} ?`)) return;
    try {
      const data = await appeler(`/api/notes-frais/${note.id}`, 'DELETE');
      toast.success(data.message);
      charger();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const aPayer = useMemo(() => notes.filter(n => n.statut === 'A_PAYER').reduce((t, n) => t + Number(n.montant), 0), [notes]);
  const lignes = notes.filter(n => {
    const r = recherche.trim().toLowerCase();
    return (filtre === 'TOUTES' || n.statut === filtre)
      && (!r || `${n.numero} ${nomSalarie(n.salarie)} ${n.intitule} ${n.categorie} ${n.sous_categorie}`.toLowerCase().includes(r));
  });

  const pg = usePagination(lignes);
  if (loading) return <p style={{ padding: '20px' }}>Chargement…</p>;

  return (
    <div>
      <div style={styles.card}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
          <h3 style={{ color: '#004d5a', margin: 0, flex: 1 }}>🧾 Notes de frais</h3>
          <input style={{ ...styles.input, width: '240px', padding: '7px 10px' }} placeholder="🔍 Rechercher (salarié, intitulé…)"
            value={recherche} onChange={e => setRecherche(e.target.value)} />
          <select style={{ ...styles.input, width: '150px', padding: '7px' }} value={filtre} onChange={e => setFiltre(e.target.value)}>
            <option value="TOUTES">Toutes</option>
            <option value="A_PAYER">À payer</option>
            <option value="PAYEE">Payées</option>
          </select>
          <button style={styles.boutonPlein} onClick={() => setModal({})}>+ Note de frais</button>
        </div>
        <p style={{ fontSize: '12px', color: '#666', marginTop: 0 }}>
          Frais avancés par un salarié pour l'entreprise. Ils sont enregistrés en charge dès la saisie ; le bouton « Payer » enregistre le remboursement
          (moyen de paiement et justificatif) et l'inscrit dans le journal de trésorerie.
          {aPayer > 0 && <strong style={{ color: '#c62828' }}> Reste à rembourser : {fmtNb(aPayer)} Ar.</strong>}
        </p>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>{['N°', 'Date', 'Salarié', 'Intitulé', 'Catégorie', 'Montant', 'Justificatif', 'Statut', ''].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {lignes.length === 0 && (
                <tr><td style={{ ...styles.td, textAlign: 'center', color: '#888' }} colSpan={9}>Aucune note de frais.</td></tr>
              )}
              {pg.items.map(n => (
                <tr key={n.id}>
                  <td style={{ ...styles.td, whiteSpace: 'nowrap' }}>{n.numero}</td>
                  <td style={{ ...styles.td, whiteSpace: 'nowrap' }}>{fmtDate(n.date_note)}</td>
                  <td style={{ ...styles.td, fontWeight: 'bold' }}>{nomSalarie(n.salarie)}</td>
                  <td style={styles.td}>{n.intitule}</td>
                  <td style={{ ...styles.td, fontSize: '12px' }}>{n.sous_categorie || n.categorie}</td>
                  <td style={{ ...styles.td, whiteSpace: 'nowrap', textAlign: 'right' }}>{fmtNb(n.montant)} Ar</td>
                  <td style={{ ...styles.td, whiteSpace: 'nowrap' }}>
                    <LienPiece url={n.justificatif_url} nom={n.justificatif_nom} />{' '}
                    <label style={{ ...styles.bouton, padding: '2px 8px', display: 'inline-block' }}>
                      {n.justificatif_url ? 'Remplacer' : '+ Ajouter'}
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png" style={{ display: 'none' }}
                        onChange={e => { ajouterJustificatif(n, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </td>
                  <td style={{ ...styles.td, whiteSpace: 'nowrap' }}>
                    {n.statut === 'PAYEE' ? (
                      <div>
                        <span style={{ color: '#2e7d32', fontWeight: 'bold' }}>✅ Payée</span>
                        <div style={{ fontSize: '11px', color: '#666' }}>{fmtDate(n.date_paiement)} – {n.mode_paiement}</div>
                        <div style={{ fontSize: '11px' }}><LienPiece url={n.justificatif_paiement_url} nom={n.justificatif_paiement_nom} /></div>
                      </div>
                    ) : <span style={{ color: '#e65100', fontWeight: 'bold' }}>À payer</span>}
                  </td>
                  <td style={{ ...styles.td, whiteSpace: 'nowrap' }}>
                    {n.statut === 'A_PAYER' && (
                      <>
                        <button style={{ ...styles.boutonPlein, padding: '4px 12px', fontSize: '12px' }} onClick={() => setPaiement(n)}>💰 Payer</button>{' '}
                        <button style={styles.bouton} onClick={() => setModal({ note: n })}>✏️</button>{' '}
                        <button style={styles.boutonRouge} onClick={() => supprimer(n)}>🗑</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <BarrePagination p={pg} />
        </div>
      </div>

      {modal && <FormulaireNote salaries={salaries} initiale={modal.note} onSave={enregistrer} onCancel={() => setModal(null)} />}
      {paiement && <FormulairePaiement note={paiement} onPayer={payer} onCancel={() => setPaiement(null)} />}
    </div>
  );
}
