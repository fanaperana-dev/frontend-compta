import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { API_URL, entetes } from '../hooks/useCoursDevises';

const carte = { background: 'white', borderRadius: '10px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '20px' };
const champ = { padding: '8px 10px', border: '1px solid #ccc', borderRadius: '6px', fontSize: '14px' };
const bouton = { padding: '8px 16px', border: 'none', borderRadius: '6px', background: '#004d5a', color: 'white', cursor: 'pointer', fontWeight: 'bold' };
const th = { textAlign: 'left', padding: '8px', borderBottom: '2px solid #eee', fontSize: '13px' };
const td = { padding: '8px', borderBottom: '1px solid #f0f0f0', fontSize: '13px' };
const fmt = (n) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const libelleSource = { AUTO: 'Automatique', MANUEL: 'Saisi à la main' };

export default function DevisesPage() {
  const { entreprise } = useAuth();
  const [d, setD] = useState(null);
  const [ecarts, setEcarts] = useState(null);
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [manuel, setManuel] = useState({ devise: 'EUR', taux: '', date: new Date().toISOString().slice(0, 10) });
  const [cloture, setCloture] = useState({ devise: 'EUR', taux: '', annee: new Date().getFullYear() });

  const charger = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/api/devises/${entreprise.id}`, { headers: entetes() });
      setD(await r.json());
      const e = await fetch(`${API_URL}/api/devises/${entreprise.id}/ecarts?annee=${annee}`, { headers: entetes() });
      setEcarts(await e.json());
    } catch (e) { toast.error('Impossible de charger les devises.'); }
  }, [entreprise.id, annee]);
  useEffect(() => { charger(); }, [charger]);

  async function envoyer(chemin, corps) {
    try {
      const r = await fetch(`${API_URL}/api/devises/${entreprise.id}/${chemin}`, { method: 'POST', headers: entetes(), body: JSON.stringify(corps) });
      const j = await r.json();
      if (!j.success) throw new Error(j.message);
      toast.success(j.message);
      charger();
    } catch (e) { toast.error(e.message || 'Erreur.'); }
  }

  if (!d) return <div style={{ padding: 30 }}>Chargement…</div>;
  if (!d.option_active) return <div style={{ padding: 30 }}>L'option « Devises » n'est pas activée pour cette entreprise.</div>;

  return (
    <div style={{ padding: '30px' }}>
      <h1 style={{ marginTop: 0 }}>€$ Devises</h1>
      <p style={{ color: '#555' }}>La comptabilité reste tenue en Ariary. Les factures et paiements en euros ou en dollars sont convertis au cours indiqué ; la différence entre le cours de la facture et celui du paiement donne un gain (766) ou une perte (666) de change.</p>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Cours du jour</h3>
        <div style={{ display: 'flex', gap: 30, flexWrap: 'wrap' }}>
          {(d.devises || []).map((dv) => {
            const c = d.cours && d.cours[dv];
            return (
              <div key={dv}>
                <div style={{ fontSize: 13, color: '#666' }}>1 {dv}</div>
                <div style={{ fontSize: 24, fontWeight: 'bold', color: '#004d5a' }}>{c ? `${fmt(c.taux)} Ar` : 'indisponible'}</div>
                {c && <div style={{ fontSize: 12, color: '#888' }}>{libelleSource[c.source] || c.source} · {c.date}{c.exact ? '' : ' (dernier cours connu)'}</div>}
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 12, color: '#888', marginBottom: 0 }}>Cours de marché mis à jour chaque jour, ce n'est pas le cours officiel de la Banque centrale. <a href={d.attribution?.url} target="_blank" rel="noreferrer">{d.attribution?.texte}</a>.</p>
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Saisir un cours à la main</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select style={champ} value={manuel.devise} onChange={(e) => setManuel({ ...manuel, devise: e.target.value })}>{d.devises.map((x) => <option key={x}>{x}</option>)}</select>
          <input style={champ} type="date" value={manuel.date} onChange={(e) => setManuel({ ...manuel, date: e.target.value })} />
          <input style={champ} type="number" step="0.01" placeholder="Ariary pour 1 unité" value={manuel.taux} onChange={(e) => setManuel({ ...manuel, taux: e.target.value })} />
          <button style={bouton} onClick={() => envoyer('taux', { ...manuel, taux: Number(manuel.taux) })}>Enregistrer</button>
        </div>
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Cours de clôture (31 décembre)</h3>
        <p style={{ fontSize: 13, color: '#555', marginTop: 0 }}>À valider chaque fin d'année : les créances, dettes et comptes bancaires en devise sont réévalués à ce cours (écarts de conversion 478 / 479), puis annulés au 1er janvier.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input style={{ ...champ, width: 90 }} type="number" value={cloture.annee} onChange={(e) => setCloture({ ...cloture, annee: e.target.value })} />
          <select style={champ} value={cloture.devise} onChange={(e) => setCloture({ ...cloture, devise: e.target.value })}>{d.devises.map((x) => <option key={x}>{x}</option>)}</select>
          <input style={champ} type="number" step="0.01" placeholder="Cours au 31/12" value={cloture.taux} onChange={(e) => setCloture({ ...cloture, taux: e.target.value })} />
          <button style={bouton} onClick={() => envoyer('cloture', { ...cloture, taux: Number(cloture.taux), annee: Number(cloture.annee) })}>Valider</button>
        </div>
        {Object.keys(d.clotures || {}).length > 0 && (
          <table style={{ borderCollapse: 'collapse', marginTop: 12 }}>
            <thead><tr><th style={th}>Année</th>{d.devises.map((x) => <th key={x} style={th}>{x}</th>)}</tr></thead>
            <tbody>{Object.entries(d.clotures).sort().reverse().map(([an, v]) => (
              <tr key={an}><td style={td}>{an}</td>{d.devises.map((x) => <td key={x} style={td}>{v[x] ? fmt(v[x]) : '—'}</td>)}</tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Écarts de change — exercice <input style={{ ...champ, width: 80 }} type="number" value={annee} onChange={(e) => setAnnee(Number(e.target.value))} /></h3>
        {ecarts && ecarts.totaux && (
          <div style={{ display: 'flex', gap: 25, flexWrap: 'wrap', marginBottom: 10 }}>
            <div><div style={{ fontSize: 12, color: '#666' }}>Gains de change réalisés (766)</div><b>{fmt(ecarts.totaux.gains_realises)} Ar</b></div>
            <div><div style={{ fontSize: 12, color: '#666' }}>Pertes de change réalisées (666)</div><b>{fmt(ecarts.totaux.pertes_realisees)} Ar</b></div>
            <div><div style={{ fontSize: 12, color: '#666' }}>Perte latente (478)</div><b>{fmt(ecarts.totaux.ecart_conversion_actif)} Ar</b></div>
            <div><div style={{ fontSize: 12, color: '#666' }}>Gain latent (479)</div><b>{fmt(ecarts.totaux.ecart_conversion_passif)} Ar</b></div>
          </div>
        )}
        {ecarts && (ecarts.data || []).length === 0 && <div style={{ color: '#888', fontSize: 13 }}>Aucun écart de change sur cet exercice.</div>}
        {ecarts && (ecarts.data || []).length > 0 && (
          <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr><th style={th}>Date</th><th style={th}>Compte</th><th style={th}>Libellé</th><th style={th}>Débit</th><th style={th}>Crédit</th></tr></thead>
            <tbody>{ecarts.data.map((l, i) => (
              <tr key={i}><td style={td}>{String(l.date_ecriture || l.date || '').slice(0, 10)}</td><td style={td}>{l.compte}</td><td style={td}>{l.libelle}</td><td style={td}>{fmt(l.debit)}</td><td style={td}>{fmt(l.credit)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Historique des cours</h3>
        <div style={{ maxHeight: 300, overflowY: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr><th style={th}>Date</th><th style={th}>Devise</th><th style={th}>Cours (Ar)</th><th style={th}>Origine</th></tr></thead>
          <tbody>{(d.historique || []).map((h, i) => (
            <tr key={i}><td style={td}>{String(h.date_taux).slice(0, 10)}</td><td style={td}>{h.devise}</td><td style={td}>{fmt(h.taux)}</td><td style={td}>{libelleSource[h.source] || h.source}</td></tr>
          ))}</tbody>
        </table></div>
      </div>
    </div>
  );
}
