import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { crmService, clientService } from '../services/api';
import useSoumission from '../hooks/useSoumission';
import {
  ETAPES, TYPES_ACTIVITE, etapeInfo, parEtape, totalMontant, totalPondere, relancesDuJour
} from '../utils/crm';

const FMT = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const montant = (n) => Number(n || 0).toLocaleString('fr-FR', FMT);
const aujourdhui = () => new Date().toISOString().slice(0, 10);

const styles = {
  page: { padding: '20px' },
  entete: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '15px' },
  titre: { color: '#004d5a', margin: 0 },
  bouton: { background: 'white', color: '#004d5a', border: '2px solid #004d5a', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  boutonActif: { background: '#004d5a', color: 'white', border: '2px solid #004d5a', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  boutonDanger: { background: 'white', color: '#c62828', border: '2px solid #c62828', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  input: { width: '100%', padding: '8px', border: '2px solid #e0e0e0', borderRadius: '8px', fontSize: '13px', boxSizing: 'border-box' },
  label: { display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#333', marginBottom: '4px' },
  carte: { background: 'white', borderRadius: '8px', padding: '10px', marginBottom: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.12)', cursor: 'pointer', fontSize: '12px' },
  fond: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '10px' },
  modale: { background: 'white', borderRadius: '12px', padding: '20px', width: '100%', maxWidth: '640px', maxHeight: '92vh', overflowY: 'auto' }
};

const FORM_VIDE = {
  titre: '', contact_nom: '', societe: '', email: '', telephone: '', source: '',
  etape: 'NOUVEAU', montant_prevu: '', probabilite: '', date_relance: '', motif_perte: '', notes: '', client_id: ''
};

function FicheOpportunite({ opportunite, clients, onSave, onSupprimer, onFermer }) {
  const { enCours, soumettre } = useSoumission();
  const [form, setForm] = useState(() => opportunite ? {
    ...FORM_VIDE, ...opportunite,
    montant_prevu: opportunite.montant_prevu ?? '',
    date_relance: opportunite.date_relance ? String(opportunite.date_relance).slice(0, 10) : '',
    client_id: opportunite.client_id || ''
  } : FORM_VIDE);
  const [activites, setActivites] = useState([]);
  const [nouvelle, setNouvelle] = useState({ type: 'APPEL', description: '', date_activite: aujourdhui() });
  const maj = (champ) => (e) => setForm(f => ({ ...f, [champ]: e.target.value }));

  const chargerActivites = useCallback(async () => {
    if (!opportunite?.id) return;
    try {
      const res = await crmService.getActivites(opportunite.id);
      setActivites(res.data.data || []);
    } catch { toast.error('Erreur chargement des activités.'); }
  }, [opportunite]);
  useEffect(() => { chargerActivites(); }, [chargerActivites]);

  async function ajouterActivite() {
    if (!nouvelle.description.trim()) return toast.error('Décris l\'activité.');
    try {
      await crmService.ajouterActivite(opportunite.id, nouvelle);
      setNouvelle({ type: 'APPEL', description: '', date_activite: aujourdhui() });
      chargerActivites();
    } catch (err) { toast.error(err.response?.data?.message || 'Erreur ajout activité.'); }
  }

  async function retirerActivite(id) {
    try { await crmService.supprimerActivite(id); chargerActivites(); }
    catch { toast.error('Erreur suppression.'); }
  }

  function envoyer() {
    if (!form.titre.trim()) return toast.error('Le titre est obligatoire.');
    const donnees = { ...form, client_id: form.client_id || null, date_relance: form.date_relance || null };
    if (form.montant_prevu === '') delete donnees.montant_prevu;
    if (form.probabilite === '') delete donnees.probabilite;
    else donnees.probabilite = Number(form.probabilite);
    soumettre(() => onSave(donnees));
  }

  return (
    <div style={styles.fond} onClick={onFermer}>
      <div style={styles.modale} onClick={e => e.stopPropagation()}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>{opportunite ? '🎯 Fiche opportunité' : '🎯 Nouvelle opportunité'}</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={styles.label}>Titre *</label>
            <input style={styles.input} value={form.titre} onChange={maj('titre')} placeholder="Ex. Contrat d'entretien annuel" />
          </div>
          <div><label style={styles.label}>Contact</label><input style={styles.input} value={form.contact_nom} onChange={maj('contact_nom')} /></div>
          <div><label style={styles.label}>Société</label><input style={styles.input} value={form.societe} onChange={maj('societe')} /></div>
          <div><label style={styles.label}>E-mail</label><input style={styles.input} type="email" value={form.email} onChange={maj('email')} /></div>
          <div><label style={styles.label}>Téléphone</label><input style={styles.input} value={form.telephone} onChange={maj('telephone')} /></div>
          <div><label style={styles.label}>Source</label><input style={styles.input} value={form.source} onChange={maj('source')} placeholder="Facebook, recommandation…" /></div>
          <div>
            <label style={styles.label}>Client existant (facultatif)</label>
            <select style={styles.input} value={form.client_id} onChange={maj('client_id')}>
              <option value="">— Aucun —</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.nom}{c.societe ? ` (${c.societe})` : ''}</option>)}
            </select>
          </div>
          <div>
            <label style={styles.label}>Étape</label>
            <select style={styles.input} value={form.etape} onChange={maj('etape')}>
              {ETAPES.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
            </select>
          </div>
          <div><label style={styles.label}>Montant prévu (Ar)</label><input style={styles.input} type="number" min="0" step="0.01" value={form.montant_prevu} onChange={maj('montant_prevu')} /></div>
          <div>
            <label style={styles.label}>Probabilité (%) — vide = selon l'étape</label>
            <input style={styles.input} type="number" min="0" max="100" value={form.probabilite} onChange={maj('probabilite')} />
          </div>
          <div><label style={styles.label}>Prochaine relance</label><input style={styles.input} type="date" value={form.date_relance} onChange={maj('date_relance')} /></div>
          {form.etape === 'PERDU' && (
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={styles.label}>Motif de la perte</label>
              <input style={styles.input} value={form.motif_perte} onChange={maj('motif_perte')} placeholder="Prix, concurrent, pas de budget…" />
            </div>
          )}
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={styles.label}>Notes</label>
            <textarea style={{ ...styles.input, height: '70px', resize: 'vertical' }} value={form.notes} onChange={maj('notes')} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', marginTop: '15px', flexWrap: 'wrap' }}>
          <div>{opportunite && <button style={styles.boutonDanger} onClick={() => onSupprimer(opportunite)}>🗑️ Supprimer</button>}</div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button style={styles.bouton} onClick={onFermer}>Fermer</button>
            <button style={{ ...styles.boutonActif, opacity: enCours ? 0.6 : 1 }} disabled={enCours} onClick={envoyer}>
              {enCours ? '⏳ Patientez...' : 'Enregistrer'}
            </button>
          </div>
        </div>

        {opportunite && (
          <div style={{ marginTop: '20px', borderTop: '1px solid #e0e0e0', paddingTop: '15px' }}>
            <h4 style={{ color: '#004d5a', margin: '0 0 10px' }}>Activités</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '130px 140px 1fr auto', gap: '6px', marginBottom: '10px' }}>
              <select style={styles.input} value={nouvelle.type} onChange={e => setNouvelle(n => ({ ...n, type: e.target.value }))}>
                {TYPES_ACTIVITE.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <input style={styles.input} type="date" value={nouvelle.date_activite} onChange={e => setNouvelle(n => ({ ...n, date_activite: e.target.value }))} />
              <input style={styles.input} placeholder="Ce qui a été dit ou fait…" value={nouvelle.description} onChange={e => setNouvelle(n => ({ ...n, description: e.target.value }))} />
              <button style={styles.bouton} onClick={ajouterActivite}>Ajouter</button>
            </div>
            {activites.length === 0 && <p style={{ color: '#666', fontSize: '12px' }}>Aucune activité enregistrée.</p>}
            {activites.map(a => (
              <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '6px 0', borderBottom: '1px solid #f0f0f0', fontSize: '12px' }}>
                <div>
                  <strong>{(TYPES_ACTIVITE.find(t => t.id === a.type) || {}).label || a.type}</strong>
                  <span style={{ color: '#666' }}> · {String(a.date_activite).slice(0, 10)}</span>
                  <div>{a.description}</div>
                </div>
                <button style={{ ...styles.boutonDanger, padding: '2px 8px' }} onClick={() => retirerActivite(a.id)}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CrmPage() {
  const { entreprise } = useAuth();
  const [opportunites, setOpportunites] = useState([]);
  const [clients, setClients] = useState([]);
  const [vue, setVue] = useState('kanban');
  const [fiche, setFiche] = useState(null); // null = fermée, {} = nouvelle, {…} = existante
  const [chargement, setChargement] = useState(true);
  const [survol, setSurvol] = useState(null);

  const charger = useCallback(async () => {
    try {
      const [o, c] = await Promise.all([crmService.getAll(entreprise.id), clientService.getAll(entreprise.id)]);
      setOpportunites(o.data.data || []);
      setClients(c.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur de chargement du CRM.');
    } finally { setChargement(false); }
  }, [entreprise.id]);
  useEffect(() => { charger(); }, [charger]);

  async function enregistrer(donnees) {
    try {
      if (fiche?.id) await crmService.modifier(fiche.id, donnees);
      else await crmService.creer({ ...donnees, entreprise_id: entreprise.id });
      toast.success('Opportunité enregistrée.');
      setFiche(null);
      charger();
    } catch (err) { toast.error(err.response?.data?.message || 'Erreur enregistrement.'); }
  }

  async function supprimer(o) {
    if (!window.confirm(`Supprimer « ${o.titre} » et son journal d'activités ?`)) return;
    try { await crmService.supprimer(o.id); setFiche(null); charger(); }
    catch (err) { toast.error(err.response?.data?.message || 'Erreur suppression.'); }
  }

  async function deplacer(id, etape) {
    const o = opportunites.find(x => x.id === id);
    if (!o || o.etape === etape) return;
    try { await crmService.modifier(id, { etape }); charger(); }
    catch (err) { toast.error(err.response?.data?.message || 'Erreur déplacement.'); }
  }

  const groupes = parEtape(opportunites);
  const relances = relancesDuJour(opportunites);
  const nomClient = (o) => o.societe || o.contact_nom || '';

  if (chargement) return <div style={styles.page}>Chargement…</div>;

  return (
    <div style={styles.page}>
      <div style={styles.entete}>
        <h2 style={styles.titre}>🎯 CRM — suivi des prospects</h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button style={vue === 'kanban' ? styles.boutonActif : styles.bouton} onClick={() => setVue('kanban')}>Tableau</button>
          <button style={vue === 'liste' ? styles.boutonActif : styles.bouton} onClick={() => setVue('liste')}>Liste</button>
          <button style={styles.boutonActif} onClick={() => setFiche({})}>+ Nouvelle opportunité</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', fontSize: '13px', color: '#333', marginBottom: '12px' }}>
        <span>En cours : <strong>{montant(totalMontant(opportunites.filter(o => o.etape !== 'GAGNE' && o.etape !== 'PERDU')))} Ar</strong></span>
        <span>Pondéré : <strong>{montant(totalPondere(opportunites))} Ar</strong></span>
        <span>Gagné : <strong style={{ color: '#2e7d32' }}>{montant(totalMontant(groupes.GAGNE))} Ar</strong></span>
      </div>

      {relances.length > 0 && (
        <div style={{ background: '#fff8e1', border: '1px solid #f9a825', borderRadius: '8px', padding: '10px 12px', marginBottom: '15px', fontSize: '13px' }}>
          <strong>⏰ {relances.length} relance(s) à faire</strong>
          <div style={{ marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {relances.map(o => (
              <button key={o.id} style={styles.bouton} onClick={() => setFiche(o)}>
                {o.titre} · {String(o.date_relance).slice(0, 10)}
              </button>
            ))}
          </div>
        </div>
      )}

      {vue === 'kanban' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(190px, 1fr))', gap: '10px', overflowX: 'auto', alignItems: 'start' }}>
          {ETAPES.map(e => (
            <div key={e.id}
              onDragOver={ev => { ev.preventDefault(); setSurvol(e.id); }}
              onDragLeave={() => setSurvol(null)}
              onDrop={ev => { ev.preventDefault(); setSurvol(null); deplacer(ev.dataTransfer.getData('text/plain'), e.id); }}
              style={{ background: survol === e.id ? '#e0f2f1' : '#f5f5f5', borderRadius: '8px', padding: '8px', minHeight: '200px', borderTop: `4px solid ${e.couleur}` }}>
              <div style={{ fontWeight: 'bold', fontSize: '13px', color: e.couleur }}>{e.label} ({groupes[e.id].length})</div>
              <div style={{ fontSize: '11px', color: '#666', marginBottom: '8px' }}>{montant(totalMontant(groupes[e.id]))} Ar</div>
              {groupes[e.id].map(o => (
                <div key={o.id} draggable style={styles.carte}
                  onDragStart={ev => ev.dataTransfer.setData('text/plain', o.id)}
                  onClick={() => setFiche(o)}>
                  <div style={{ fontWeight: 'bold' }}>{o.titre}</div>
                  {nomClient(o) && <div style={{ color: '#555' }}>{nomClient(o)}</div>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', color: '#004d5a' }}>
                    <span>{montant(o.montant_prevu)} Ar</span><span>{o.probabilite}%</span>
                  </div>
                  {o.date_relance && <div style={{ color: '#ef6c00', marginTop: '2px' }}>⏰ {String(o.date_relance).slice(0, 10)}</div>}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', background: 'white', borderRadius: '8px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: '#004d5a', color: 'white', textAlign: 'left' }}>
                {['Titre', 'Contact / société', 'Source', 'Étape', 'Montant prévu', 'Proba.', 'Relance'].map(h => <th key={h} style={{ padding: '8px' }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {opportunites.length === 0 && <tr><td colSpan={7} style={{ padding: '15px', textAlign: 'center', color: '#666' }}>Aucune opportunité.</td></tr>}
              {opportunites.map(o => (
                <tr key={o.id} style={{ borderBottom: '1px solid #eee', cursor: 'pointer' }} onClick={() => setFiche(o)}>
                  <td style={{ padding: '8px', fontWeight: 'bold' }}>{o.titre}</td>
                  <td style={{ padding: '8px' }}>{[o.contact_nom, o.societe].filter(Boolean).join(' · ')}</td>
                  <td style={{ padding: '8px' }}>{o.source}</td>
                  <td style={{ padding: '8px', color: etapeInfo(o.etape).couleur, fontWeight: 'bold' }}>{etapeInfo(o.etape).label}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>{montant(o.montant_prevu)}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>{o.probabilite}%</td>
                  <td style={{ padding: '8px' }}>{o.date_relance ? String(o.date_relance).slice(0, 10) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {fiche && (
        <FicheOpportunite
          key={fiche.id || 'nouvelle'}
          opportunite={fiche.id ? fiche : null}
          clients={clients}
          onSave={enregistrer}
          onSupprimer={supprimer}
          onFermer={() => setFiche(null)}
        />
      )}
    </div>
  );
}
