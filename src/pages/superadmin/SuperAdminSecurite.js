import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import api from '../../services/api';

const LIBELLES = {
  CONNEXION_REUSSIE: '✅ Connexion',
  CONNEXION_ECHEC: '❌ Mot de passe incorrect',
  COMPTE_BLOQUE: '🔒 Compte bloqué',
  CONNEXION_BLOQUEE: '⛔ Tentative pendant le blocage',
  DEBLOCAGE: '🔓 Débloqué',
  MOT_DE_PASSE_CHANGE: '🔑 Mot de passe changé'
};

const cell = { padding: '8px', borderBottom: '1px solid #eee', fontSize: '13px', textAlign: 'left', verticalAlign: 'top' };

export default function SuperAdminSecurite() {
  const [lignes, setLignes] = useState([]);
  const [email, setEmail] = useState('');
  const [type, setType] = useState('');
  const [chargement, setChargement] = useState(false);

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      const r = await api.get('/securite/journal', { params: { email: email || undefined, type: type || undefined } });
      setLignes(r.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur de chargement du journal.');
    }
    setChargement(false);
  }, [email, type]);

  useEffect(() => { charger(); }, [charger]);

  async function debloquer(mail) {
    if (!window.confirm(`Débloquer ${mail} ?`)) return;
    try {
      await api.post('/securite/debloquer', { email: mail });
      toast.success('Compte débloqué.');
      charger();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur.');
    }
  }

  return (
    <div style={{ background: 'white', padding: '20px', borderRadius: '10px' }}>
      <h2 style={{ marginTop: 0, color: '#004d5a' }}>🔐 Journal de sécurité</h2>
      <p style={{ color: '#666', fontSize: '13px' }}>
        Connexions, échecs et blocages (3 mauvais mots de passe = accès bloqué 15 minutes), changements de mot de passe.
      </p>
      <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', flexWrap: 'wrap' }}>
        <input placeholder="Filtrer par e-mail" value={email} onChange={(e) => setEmail(e.target.value)}
          style={{ padding: '8px', border: '2px solid #e0e0e0', borderRadius: '8px', minWidth: '240px' }} />
        <select value={type} onChange={(e) => setType(e.target.value)}
          style={{ padding: '8px', border: '2px solid #e0e0e0', borderRadius: '8px' }}>
          <option value="">Tous les événements</option>
          {Object.entries(LIBELLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button onClick={charger} style={{ padding: '8px 14px', border: '2px solid #004d5a', background: 'white', color: '#004d5a', borderRadius: '8px', cursor: 'pointer' }}>
          Actualiser
        </button>
      </div>
      {chargement ? <p>Chargement…</p> : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>{['Date', 'Événement', 'E-mail', 'Profil', 'IP', 'Appareil', ''].map((h) => <th key={h} style={{ ...cell, fontWeight: 'bold', background: '#f5f5f5' }}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.id}>
                <td style={cell}>{new Date(l.date_evenement).toLocaleString('fr-FR', { timeZone: 'Indian/Antananarivo' })}</td>
                <td style={cell}>{LIBELLES[l.type] || l.type}{l.detail ? <div style={{ color: '#888', fontSize: '11px' }}>{l.detail}</div> : null}</td>
                <td style={cell}>{l.email || '—'}</td>
                <td style={cell}>{l.role || '—'}</td>
                <td style={cell}>{l.ip || '—'}</td>
                <td style={{ ...cell, maxWidth: '240px', fontSize: '11px', color: '#666' }}>{l.appareil || '—'}</td>
                <td style={cell}>
                  {l.type === 'COMPTE_BLOQUE' && l.email
                    ? <button onClick={() => debloquer(l.email)} style={{ padding: '4px 8px', border: '2px solid #004d5a', background: 'white', color: '#004d5a', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>Débloquer</button>
                    : null}
                </td>
              </tr>
            ))}
            {lignes.length === 0 && <tr><td colSpan={7} style={{ ...cell, textAlign: 'center', color: '#888' }}>Aucun événement.</td></tr>}
          </tbody>
        </table>
      )}
    </div>
  );
}
