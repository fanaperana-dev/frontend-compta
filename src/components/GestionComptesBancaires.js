import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { chargerBanques, viderCacheBanques } from '../hooks/useModesPaiement';
import { useAuth } from '../context/AuthContext';

const API_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
const entetes = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` });

const s = {
  fond: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  boite: { background: 'white', borderRadius: '12px', padding: '24px', width: 'min(620px, 94vw)', maxHeight: '88vh', overflowY: 'auto' },
  input: { padding: '8px 10px', border: '1px solid #ccc', borderRadius: '6px', fontSize: '14px', width: '100%', boxSizing: 'border-box' },
  bouton: { padding: '8px 16px', border: 'none', borderRadius: '6px', background: '#004d5a', color: 'white', cursor: 'pointer', fontWeight: 'bold' },
  secondaire: { padding: '8px 16px', border: '1px solid #ccc', borderRadius: '6px', background: 'white', cursor: 'pointer' },
  ligne: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0', borderBottom: '1px solid #eee' }
};

/** Gestion des comptes bancaires de l'entreprise (ouverte depuis la page Journal). */
export default function GestionComptesBancaires({ onClose }) {
  const { entreprise, moduleActif } = useAuth();
  const devisesActives = moduleActif('devises'); // option « Devises » : compte en EUR ou USD
  const [banques, setBanques] = useState([]);
  const [max, setMax] = useState(9);
  const [form, setForm] = useState({ libelle: '', banque: '', numero_compte: '', devise: 'MGA' });
  const [nomBanquePrincipale, setNomBanquePrincipale] = useState('Banque principale');
  const [enCours, setEnCours] = useState(false);

  async function recharger() {
    viderCacheBanques();
    const liste = await chargerBanques(entreprise.id);
    setBanques(liste);
  }
  useEffect(() => { chargerBanques(entreprise.id).then(setBanques); }, [entreprise.id]);
  useEffect(() => { fetch(`${API_URL}/api/comptes-bancaires/${entreprise.id}`, { headers: entetes() }).then(r => r.json()).then(d => d.max && setMax(d.max)).catch(() => {}); }, [entreprise.id]);

  async function ajouter() {
    if (!form.libelle.trim()) return toast.error('Donne un nom au compte (ex. BOA courant).');
    setEnCours(true);
    try {
      const res = await fetch(`${API_URL}/api/comptes-bancaires/${entreprise.id}`, {
        method: 'POST', headers: entetes(),
        body: JSON.stringify({ ...form, libelle_banque_actuelle: nomBanquePrincipale })
      });
      const d = await res.json();
      if (!d.success) throw new Error(d.message);
      toast.success('Compte bancaire ajouté.');
      setForm({ libelle: '', banque: '', numero_compte: '', devise: 'MGA' });
      await recharger();
    } catch (e) { toast.error(e.message || 'Erreur.'); }
    setEnCours(false);
  }

  async function modifier(b, maj) {
    try {
      const res = await fetch(`${API_URL}/api/comptes-bancaires/${entreprise.id}/${b.id}`, { method: 'PUT', headers: entetes(), body: JSON.stringify(maj) });
      const d = await res.json();
      if (!d.success) throw new Error(d.message);
      await recharger();
    } catch (e) { toast.error(e.message || 'Erreur.'); }
  }

  function renommer(b) {
    const l = window.prompt('Nouveau nom du compte :', b.libelle);
    if (l && l.trim() && l.trim() !== b.libelle) modifier(b, { libelle: l.trim() });
  }

  return (
    <div style={s.fond} onClick={onClose}>
      <div style={s.boite} onClick={e => e.stopPropagation()}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>🏦 Comptes bancaires</h3>
        <p style={{ fontSize: '13px', color: '#555', marginTop: 0 }}>
          Avec <strong>plusieurs comptes</strong>, chaque paiement (client, fournisseur, salaire, etc.) demande « Quelle banque ? »
          et chaque banque a son propre journal et son solde. Les paiements déjà enregistrés restent sur la banque n°1.
        </p>

        {banques.length === 0 && (
          <div style={{ background: '#fff8e1', borderRadius: '8px', padding: '10px 12px', marginBottom: '12px', fontSize: '13px' }}>
            Aujourd'hui, toute la banque est dans un seul compte. Donne-lui un nom (c'est la <strong>banque n°1</strong>, qui garde tout l'historique) :
            <input style={{ ...s.input, marginTop: '8px' }} value={nomBanquePrincipale} onChange={e => setNomBanquePrincipale(e.target.value)} />
          </div>
        )}

        {banques.map(b => (
          <div key={b.id} style={{ ...s.ligne, opacity: b.actif === false ? 0.5 : 1 }}>
            <div style={{ flex: 1 }}>
              <strong>n°{b.numero_ordre} – {b.libelle}</strong>{b.devise && b.devise !== 'MGA' && <span style={{ fontSize: '11px', background: '#e3f2fd', color: '#0d47a1', borderRadius: '4px', padding: '1px 6px', marginLeft: '6px' }}>compte en {b.devise}</span>}{b.numero_ordre === 1 && <span style={{ fontSize: '11px', color: '#2e7d32' }}> (par défaut)</span>}
              <div style={{ fontSize: '12px', color: '#666' }}>
                {[b.banque, b.numero_compte].filter(Boolean).join(' · ') || '—'} · journal {b.type_journal} · compte {b.compte}
              </div>
            </div>
            <button style={s.secondaire} onClick={() => renommer(b)}>Renommer</button>
            {b.numero_ordre !== 1 && (
              <button style={s.secondaire} onClick={() => modifier(b, { actif: b.actif === false })}>
                {b.actif === false ? 'Réactiver' : 'Désactiver'}
              </button>
            )}
          </div>
        ))}

        {banques.length < max && (
          <div style={{ marginTop: '16px' }}>
            <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '6px' }}>Ajouter un compte</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input style={s.input} placeholder="Nom du compte (ex. BOA courant) *" value={form.libelle} onChange={e => setForm({ ...form, libelle: e.target.value })} />
              <input style={s.input} placeholder="Banque (facultatif)" value={form.banque} onChange={e => setForm({ ...form, banque: e.target.value })} />
              <input style={{ ...s.input, gridColumn: devisesActives ? 'auto' : 'span 2' }} placeholder="Numéro de compte / RIB (facultatif)" value={form.numero_compte} onChange={e => setForm({ ...form, numero_compte: e.target.value })} />
              {devisesActives && (
                <select style={s.input} value={form.devise} onChange={e => setForm({ ...form, devise: e.target.value })} title="La devise ne peut plus être changée après la création">
                  <option value="MGA">Compte en Ariary</option>
                  <option value="EUR">Compte en euros (EUR)</option>
                  <option value="USD">Compte en dollars (USD)</option>
                </select>
              )}
            </div>
            <button style={{ ...s.bouton, marginTop: '10px' }} disabled={enCours} onClick={ajouter}>Ajouter</button>
          </div>
        )}
        <div style={{ textAlign: 'right', marginTop: '16px' }}><button style={s.secondaire} onClick={onClose}>Fermer</button></div>
      </div>
    </div>
  );
}
