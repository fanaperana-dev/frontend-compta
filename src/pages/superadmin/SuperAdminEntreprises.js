import React, { useState, useEffect } from 'react';
import ChampSecteurActivite from '../../components/ChampSecteurActivite';
import { libelleSecteur } from '../../utils/secteursActivite';
import { toast } from 'react-toastify';
import { entrepriseService } from '../../services/api';
import { calculerTarifNet, ar, libelleRemise } from '../../utils/tarifEntreprise';
import useSoumission from '../../hooks/useSoumission';
import { optionsModules } from '../../utils/optionsModules';
import ModalUtilisateursEntreprise from './ModalUtilisateursEntreprise';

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
  boutonDanger: {
    background: 'white', color: '#c62828', border: '2px solid #c62828',
    padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px'
  },
  input: {
    width: '100%', padding: '10px', border: '2px solid #e0e0e0',
    borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', outline: 'none'
  },
  label: {
    display: 'block', marginBottom: '5px', fontWeight: 'bold', color: '#333', fontSize: '13px'
  },
  card: {
    background: 'white', borderRadius: '10px', padding: '20px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '20px'
  },
  modal: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    background: 'rgba(0,0,0,0.5)', display: 'flex',
    alignItems: 'center', justifyContent: 'center', zIndex: 1000
  },
  modalContent: {
    background: 'white', borderRadius: '12px', padding: '30px',
    width: '700px', maxHeight: '90vh', overflow: 'auto',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
  }
};

function couleurStatut(statut) {
  return statut === 'ACTIF'
    ? { bg: '#e8f5e9', color: '#2e7d32', label: '✅ Actif' }
    : { bg: '#ffebee', color: '#c62828', label: '🚫 Suspendu' };
}

// Formulaire création/modification entreprise
function FormulaireEntreprise({ entreprise, forfaits, onSave, onCancel }) {
  const { enCours: envoiEnCours, soumettre } = useSoumission();
  const [form, setForm] = useState({
    nom: entreprise?.nom || '',
    email: entreprise?.email || '',
    mot_de_passe: '',
    telephone: entreprise?.telephone || '',
    adresse: entreprise?.adresse || '',
    ville: entreprise?.ville || '',
    nif: entreprise?.nif || '',
    stat: entreprise?.stat || '',
    rcs: entreprise?.rcs || '',
    capital: entreprise?.capital || '',
    statut_juridique: entreprise?.statut_juridique || '',
    activite: entreprise?.activite || '',
    secteur_activite: entreprise?.secteur_activite || '',
    numero_cnaps: entreprise?.numero_cnaps || '',
    code_adherent_ostie: entreprise?.code_adherent_ostie || '',
    prefixe_facture: entreprise?.prefixe_facture || 'FAC-',
    delai_paiement_defaut: entreprise?.delai_paiement_defaut || 30,
    info_paiement: entreprise?.info_paiement || '',
    forfait_id: entreprise?.forfait_id || '',
    modules_options: Array.isArray(entreprise?.modules_options) ? entreprise.modules_options : [],
    responsable_nom: entreprise?.responsable_nom || '',
    responsable_prenom: entreprise?.responsable_prenom || '',
    responsable_fonction: entreprise?.responsable_fonction || '',
    nombre_salaries: entreprise?.nombre_salaries ?? '',
    tarif_mensuel: entreprise?.tarif_mensuel ?? 0,
    remise_type: entreprise?.remise_type || 'AUCUNE',
    remise_valeur: entreprise?.remise_valeur ?? 0,
    remise_motif: entreprise?.remise_motif || '',
    taux_majoration_ferie: entreprise?.taux_majoration_ferie || 1.50,
    assujettie_tva: entreprise?.assujettie_tva === true,
  });

  return (
    <div style={styles.modal}>
      <div style={styles.modalContent}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          {entreprise ? '✏️ Modifier entreprise' : '➕ Nouvelle entreprise'}
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={styles.label}>Nom entreprise *</label>
            <input style={styles.input} value={form.nom}
              onChange={e => setForm({ ...form, nom: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Email *</label>
            <input style={styles.input} type="email" value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
              disabled={!!entreprise} />
          </div>
          {!entreprise && (
            <div>
              <label style={styles.label}>Mot de passe *</label>
              <input style={styles.input} type="password" value={form.mot_de_passe}
                onChange={e => setForm({ ...form, mot_de_passe: e.target.value })} />
            </div>
          )}
          <div>
            <label style={styles.label}>Forfait *</label>
            <select style={styles.input} value={form.forfait_id}
              onChange={e => setForm({ ...form, forfait_id: e.target.value })}>
              <option value="">Sélectionner un forfait</option>
              {forfaits.map(f => (
                <option key={f.id} value={f.id}>
                  {f.nom}
                </option>
              ))}
            </select>
          </div>
          <div style={{ gridColumn: 'span 2', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '12px', background: '#fafcfc' }}>
            <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#004d5a', marginBottom: '8px' }}>🧩 Options en plus du forfait</div>
            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
              {optionsModules.map(o => {
                const dansForfait = (forfaits.find(f => f.id === form.forfait_id)?.modules_actifs || []).includes(o.key);
                return (
                  <label key={o.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: dansForfait ? 'default' : 'pointer', opacity: dansForfait ? 0.6 : 1 }}>
                    <input type="checkbox" disabled={dansForfait}
                      checked={dansForfait || form.modules_options.includes(o.key)}
                      onChange={() => setForm({ ...form, modules_options: form.modules_options.includes(o.key) ? form.modules_options.filter(m => m !== o.key) : [...form.modules_options, o.key] })} />
                    {o.label}{dansForfait ? ' (déjà dans le forfait)' : ''}
                  </label>
                );
              })}
            </div>
          </div>
          <div style={{ gridColumn: 'span 2', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '12px', background: '#fafcfc' }}>
            <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#004d5a', marginBottom: '8px' }}>✍️ Responsable (signataire du contrat)</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={styles.label}>Nom</label>
                <input style={styles.input} value={form.responsable_nom} onChange={e => setForm({ ...form, responsable_nom: e.target.value })} />
              </div>
              <div>
                <label style={styles.label}>Prénom</label>
                <input style={styles.input} value={form.responsable_prenom} onChange={e => setForm({ ...form, responsable_prenom: e.target.value })} />
              </div>
              <div>
                <label style={styles.label}>Fonction</label>
                <input style={styles.input} value={form.responsable_fonction} onChange={e => setForm({ ...form, responsable_fonction: e.target.value })} />
              </div>
              <div>
                <label style={styles.label}>Nombre de salariés</label>
                <input style={styles.input} type="number" min="0" step="1" value={form.nombre_salaries} onChange={e => setForm({ ...form, nombre_salaries: e.target.value })} />
              </div>
            </div>
          </div>
          <div style={{ gridColumn: 'span 2', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '12px', background: '#fafcfc' }}>
            <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#004d5a', marginBottom: '8px' }}>💰 Tarif mensuel de ce client</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
              <div>
                <label style={styles.label}>Tarif (Ar/mois)</label>
                <input style={styles.input} type="number" min="0" step="any" value={form.tarif_mensuel}
                  onChange={e => setForm({ ...form, tarif_mensuel: e.target.value })} />
              </div>
              <div>
                <label style={styles.label}>Remise</label>
                <select style={styles.input} value={form.remise_type}
                  onChange={e => setForm({ ...form, remise_type: e.target.value, remise_valeur: e.target.value === 'AUCUNE' ? 0 : form.remise_valeur })}>
                  <option value="AUCUNE">Aucune</option>
                  <option value="POURCENT">En pourcentage (%)</option>
                  <option value="MONTANT">Montant fixe (Ar)</option>
                </select>
              </div>
              <div>
                <label style={styles.label}>{form.remise_type === 'POURCENT' ? 'Remise (%)' : 'Remise (Ar)'}</label>
                <input style={styles.input} type="number" min="0" step="any" value={form.remise_valeur}
                  disabled={form.remise_type === 'AUCUNE'}
                  onChange={e => setForm({ ...form, remise_valeur: e.target.value })} />
              </div>
              {form.remise_type !== 'AUCUNE' && (
                <div style={{ gridColumn: 'span 3' }}>
                  <label style={styles.label}>Motif de la remise (facultatif)</label>
                  <input style={styles.input} value={form.remise_motif} placeholder="Ex. offre de lancement, fidélité…"
                    onChange={e => setForm({ ...form, remise_motif: e.target.value })} />
                </div>
              )}
            </div>
            {(() => {
              const t = calculerTarifNet(form.tarif_mensuel, form.remise_type, form.remise_valeur);
              const invalide = (form.remise_type === 'POURCENT' && Number(form.remise_valeur) > 100) || (form.remise_type === 'MONTANT' && Number(form.remise_valeur) > Number(form.tarif_mensuel));
              return (
                <div style={{ fontSize: '12px', marginTop: '8px', color: invalide ? '#c62828' : '#555' }}>
                  {invalide
                    ? '⚠️ La remise dépasse le tarif : elle sera refusée à l\'enregistrement.'
                    : <>Tarif net : <strong style={{ color: '#2e7d32', fontSize: '14px' }}>{ar(t.net)}</strong> / mois{t.remise > 0 && <> (remise de {ar(t.remise)} sur {ar(t.tarif)})</>}</>}
                </div>
              );
            })()}
          </div>
          <div>
            <label style={styles.label}>Téléphone</label>
            <input style={styles.input} value={form.telephone}
              onChange={e => setForm({ ...form, telephone: e.target.value })} />
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={styles.label}>Adresse</label>
            <input style={styles.input} value={form.adresse}
              onChange={e => setForm({ ...form, adresse: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Ville</label>
            <input style={styles.input} value={form.ville}
              onChange={e => setForm({ ...form, ville: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Activité</label>
            <input style={styles.input} value={form.activite}
              onChange={e => setForm({ ...form, activite: e.target.value })} />
          </div>
          <ChampSecteurActivite valeur={form.secteur_activite} styleLabel={styles.label} styleChamp={styles.input}
            onChange={v => setForm({ ...form, secteur_activite: v })} />
          <div>
            <label style={styles.label}>NIF</label>
            <input style={styles.input} value={form.nif}
              onChange={e => setForm({ ...form, nif: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>STAT</label>
            <input style={styles.input} value={form.stat}
              onChange={e => setForm({ ...form, stat: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>RCS</label>
            <input style={styles.input} value={form.rcs}
              onChange={e => setForm({ ...form, rcs: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Capital</label>
            <input style={styles.input} value={form.capital}
              onChange={e => setForm({ ...form, capital: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Statut juridique</label>
            <select style={styles.input} value={form.statut_juridique}
              onChange={e => setForm({ ...form, statut_juridique: e.target.value })}>
              <option value="">Sélectionner</option>
              <option value="SARL">SARL</option>
              <option value="SARLU">SARLU</option>
              <option value="SA">SA</option>
              <option value="EI">Entreprise Individuelle</option>
              <option value="Autre">Autre</option>
            </select>
          </div>
          <div>
            <label style={styles.label}>N° CNAPS entreprise</label>
            <input style={styles.input} value={form.numero_cnaps}
              onChange={e => setForm({ ...form, numero_cnaps: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Code adhérent OSTIE</label>
            <input style={styles.input} value={form.code_adherent_ostie}
              onChange={e => setForm({ ...form, code_adherent_ostie: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Préfixe facture</label>
            <input style={styles.input} value={form.prefixe_facture}
              onChange={e => setForm({ ...form, prefixe_facture: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Délai paiement par défaut (jours)</label>
            <input style={styles.input} type="number" value={form.delai_paiement_defaut}
              onChange={e => setForm({ ...form, delai_paiement_defaut: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Taux majoration jours fériés</label>
            <select style={styles.input} value={form.taux_majoration_ferie}
              onChange={e => setForm({ ...form, taux_majoration_ferie: Number(e.target.value) })}>
              <option value={1.50}>150% (défaut)</option>
              <option value={2.00}>200%</option>
              <option value={1.00}>100% (pas de majoration)</option>
              <option value={1.25}>125%</option>
              <option value={1.75}>175%</option>
            </select>
          </div>
          <div>
            <label style={styles.label}>Assujettie à la TVA</label>
            <select style={styles.input} value={form.assujettie_tva ? 'oui' : 'non'}
              onChange={e => setForm({ ...form, assujettie_tva: e.target.value === 'oui' })}>
              <option value="non">Non – factures sans TVA</option>
              <option value="oui">Oui – factures HT / TVA / TTC</option>
            </select>
          </div>
          <div>
            <label style={styles.label}>Nom organisme santé (défaut: OSTIE)</label>
            <input style={styles.input} 
              value={form.nom_organisme_sante || 'OSTIE'}
              onChange={e => setForm({ ...form, nom_organisme_sante: e.target.value })}
              placeholder="OSTIE, SMMC, autre..." />
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={styles.label}>Info paiement (coordonnées bancaires, Mvola... affiché sur factures)</label>
            <textarea style={{ ...styles.input, height: '70px', resize: 'vertical' }}
              value={form.info_paiement}
              onChange={e => setForm({ ...form, info_paiement: e.target.value })} />
          </div>
          
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
          <button style={{ ...styles.boutonPrimaire, opacity: envoiEnCours ? 0.6 : 1 }} onClick={() => soumettre(() => onSave(form))} disabled={envoiEnCours}>
            {envoiEnCours ? '⏳ Patientez...' : entreprise ? 'Modifier' : 'Créer'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Modal détail entreprise
function ModalDetailEntreprise({ entreprise, forfaits, onClose, onModifier, onChangerStatut, onResetMdp }) {
  const [modalUtilisateurs, setModalUtilisateurs] = useState(false);
  const [motifSuspension, setMotifSuspension] = useState('');
  const [modalSuspension, setModalSuspension] = useState(false);
  const statut = couleurStatut(entreprise.statut);
  const forfait = forfaits.find(f => f.id === entreprise.forfait_id);

  return (
    <div style={styles.modal}>
      {modalUtilisateurs && (
        <ModalUtilisateursEntreprise entreprise={entreprise} forfaits={forfaits} onClose={() => setModalUtilisateurs(false)} />
      )}
      <div style={{ ...styles.modalContent, width: '600px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h3 style={{ color: '#004d5a', marginTop: 0 }}>🏢 {entreprise.nom}</h3>
          <span style={{ padding: '4px 10px', borderRadius: '20px', fontSize: '12px',
            fontWeight: 'bold', background: statut.bg, color: statut.color }}>
            {statut.label}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: '#333' }}>
          <div><strong>Email :</strong> {entreprise.email}</div>
          <div><strong>Téléphone :</strong> {entreprise.telephone || '—'}</div>
          <div><strong>Adresse :</strong> {entreprise.adresse || '—'} {entreprise.ville || ''}</div>
          <div><strong>Activité :</strong> {entreprise.activite || '—'} — <strong>Secteur :</strong> {libelleSecteur(entreprise.secteur_activite) || '—'}</div>
          <div><strong>NIF :</strong> {entreprise.nif || '—'} — <strong>STAT :</strong> {entreprise.stat || '—'}</div>
          <div><strong>RCS :</strong> {entreprise.rcs || '—'} — <strong>Capital :</strong> {entreprise.capital || '—'}</div>
          <div><strong>TVA :</strong> {entreprise.assujettie_tva ? `Assujettie (${Number(entreprise.taux_tva) || 20} %)` : 'Non assujettie'} — <strong>Code adhérent OSTIE :</strong> {entreprise.code_adherent_ostie || '—'}</div>
          <div><strong>Forfait :</strong> {forfait ? forfait.nom : 'Non défini'}{Array.isArray(entreprise.modules_options) && entreprise.modules_options.length > 0 ? ` + options : ${entreprise.modules_options.map(m => (optionsModules.find(o => o.key === m)?.label || m).replace(/^\S+\s/, '')).join(', ')}` : ''}</div>
          <div><strong>Responsable :</strong> {[entreprise.responsable_prenom, entreprise.responsable_nom].filter(Boolean).join(' ') || '—'}{entreprise.responsable_fonction ? `, ${entreprise.responsable_fonction}` : ''} — <strong>Salariés :</strong> {entreprise.nombre_salaries ?? '—'}</div>
          {(() => {
            const t = calculerTarifNet(entreprise.tarif_mensuel, entreprise.remise_type, entreprise.remise_valeur);
            return (
              <div>
                <strong>Tarif mensuel :</strong> {Number(entreprise.tarif_mensuel) > 0 ? <><strong style={{ color: '#2e7d32' }}>{ar(t.net)}</strong>{t.remise > 0 && <span style={{ color: '#666' }}> (tarif {ar(t.tarif)} − remise {libelleRemise(entreprise.remise_type, entreprise.remise_valeur)} = {ar(t.remise)}{entreprise.remise_motif ? ` · ${entreprise.remise_motif}` : ''})</span>}</> : 'Non défini'}
              </div>
            );
          })()}
          {entreprise.statut === 'SUSPENDU' && (
            <div style={{ background: '#ffebee', padding: '10px', borderRadius: '8px', color: '#c62828' }}>
              <strong>Motif suspension :</strong> {entreprise.motif_suspension || 'Non précisé'}<br/>
              <strong>Date :</strong> {entreprise.date_suspension ? new Date(entreprise.date_suspension).toLocaleDateString('fr-FR') : '—'}
            </div>
          )}
        </div>

        {modalSuspension && (
          <div style={{ background: '#fff3e0', borderRadius: '8px', padding: '12px', marginTop: '15px' }}>
            <label style={styles.label}>Motif de suspension</label>
            <textarea style={{ ...styles.input, height: '60px' }}
              value={motifSuspension}
              onChange={e => setMotifSuspension(e.target.value)}
              placeholder="Ex : Facture impayée, désabonnement..." />
            <div style={{ display: 'flex', gap: '10px', marginTop: '10px', justifyContent: 'flex-end' }}>
              <button style={styles.boutonSecondaire} onClick={() => setModalSuspension(false)}>Annuler</button>
              <button style={{ ...styles.boutonPrimaire, color: '#c62828', borderColor: '#c62828' }}
                onClick={() => { onChangerStatut(entreprise.id, 'SUSPENDU', motifSuspension); setModalSuspension(false); }}>
                Confirmer suspension
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={() => onModifier(entreprise)}>
            ✏️ Modifier infos
          </button>
          <button style={styles.boutonSecondaire} onClick={() => onResetMdp(entreprise.id)}>
            🔑 Réinitialiser mot de passe
          </button>
          <button style={styles.boutonSecondaire} onClick={() => setModalUtilisateurs(true)}>
            👥 Utilisateurs
          </button>
          {entreprise.statut === 'ACTIF' ? (
            <button style={styles.boutonDanger} onClick={() => setModalSuspension(true)}>
              🚫 Suspendre
            </button>
          ) : (
            <button style={{ ...styles.boutonSecondaire, color: '#2e7d32', borderColor: '#2e7d32' }}
              onClick={() => onChangerStatut(entreprise.id, 'ACTIF', '')}>
              ✅ Réactiver
            </button>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '15px' }}>
          <button style={styles.boutonSecondaire} onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminEntreprises() {
  const [entreprises, setEntreprises] = useState([]);
  const [forfaits, setForfaits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState('');
  const [modalOuvert, setModalOuvert] = useState(null);
  const [entrepriseSelectionnee, setEntrepriseSelectionnee] = useState(null);

  useEffect(() => { chargerDonnees(); }, []);

  async function chargerDonnees() {
    try {
      const [entreprisesRes, forfaitsRes] = await Promise.all([
        entrepriseService.getAll(),
        entrepriseService.getForfaits()
      ]);
      setEntreprises(entreprisesRes.data.data || []);
      setForfaits(forfaitsRes.data.data || []);
    } catch (err) {
      toast.error('Erreur chargement.');
    } finally {
      setLoading(false);
    }
  }

  async function creerEntreprise(form) {
    try {
      await entrepriseService.creer(form);
      toast.success('Entreprise créée !');
      setModalOuvert(null);
      chargerDonnees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur création.');
    }
  }

  async function modifierEntreprise(form) {
    try {
      await entrepriseService.modifier(entrepriseSelectionnee.id, form);
      toast.success('Entreprise modifiée !');
      setModalOuvert(null);
      setEntrepriseSelectionnee(null);
      chargerDonnees();
    } catch (err) {
      toast.error('Erreur modification.');
    }
  }

  async function changerStatut(id, statut, motif) {
    try {
      await entrepriseService.changerStatut(id, statut, motif);
      toast.success(statut === 'ACTIF' ? 'Entreprise réactivée !' : 'Entreprise suspendue.');
      setModalOuvert(null);
      setEntrepriseSelectionnee(null);
      chargerDonnees();
    } catch (err) {
      toast.error('Erreur changement statut.');
    }
  }

  async function resetMdp(id) {
    try {
      const res = await entrepriseService.resetMdp(id);
      toast.success(res.data.message);
      if (res.data.mot_de_passe_temporaire) {
        toast.info(`Mot de passe temporaire : ${res.data.mot_de_passe_temporaire}`, { autoClose: false });
      }
    } catch (err) {
      toast.error('Erreur réinitialisation.');
    }
  }

  const entreprisesFiltrees = entreprises.filter(e =>
    !recherche ||
    e.nom?.toLowerCase().includes(recherche.toLowerCase()) ||
    e.email?.toLowerCase().includes(recherche.toLowerCase())
  );

  if (loading) return <div style={{ textAlign: 'center', padding: '50px' }}>Chargement...</div>;

  return (
    <div>
      {modalOuvert === 'creer' && (
        <FormulaireEntreprise
          forfaits={forfaits}
          onSave={creerEntreprise}
          onCancel={() => setModalOuvert(null)}
        />
      )}
      {modalOuvert === 'modifier' && entrepriseSelectionnee && (
        <FormulaireEntreprise
          entreprise={entrepriseSelectionnee}
          forfaits={forfaits}
          onSave={modifierEntreprise}
          onCancel={() => { setModalOuvert(null); setEntrepriseSelectionnee(null); }}
        />
      )}
      {modalOuvert === 'detail' && entrepriseSelectionnee && (
        <ModalDetailEntreprise
          entreprise={entrepriseSelectionnee}
          forfaits={forfaits}
          onClose={() => { setModalOuvert(null); setEntrepriseSelectionnee(null); }}
          onModifier={(e) => { setEntrepriseSelectionnee(e); setModalOuvert('modifier'); }}
          onChangerStatut={changerStatut}
          onResetMdp={resetMdp}
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#004d5a' }}>🏢 Entreprises</h2>
          <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
            {entreprises.length} entreprise(s) au total
          </p>
        </div>
        <button style={styles.boutonPrimaire} onClick={() => setModalOuvert('creer')}>
          + Nouvelle entreprise
        </button>
      </div>

      <div style={styles.card}>
        <label style={styles.label}>Rechercher</label>
        <input style={{ ...styles.input, width: '300px' }}
          placeholder="Nom ou email..."
          value={recherche}
          onChange={e => setRecherche(e.target.value)} />
      </div>

      <div style={styles.card}>
        {entreprisesFiltrees.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
            Aucune entreprise trouvée.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f5f5f5' }}>
                {['Nom', 'Email', 'Forfait', 'Statut', 'Date création', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '12px', textAlign: 'left', fontSize: '13px',
                    color: '#555', borderBottom: '2px solid #e0e0e0' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entreprisesFiltrees.map((e, i) => {
                const statut = couleurStatut(e.statut);
                return (
                  <tr key={e.id} style={{ background: i % 2 === 0 ? 'white' : '#fafafa',
                    borderBottom: '1px solid #f0f0f0' }}>
                    <td style={{ padding: '10px', fontSize: '13px', fontWeight: 'bold', color: '#004d5a' }}>
                      {e.nom}
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px' }}>{e.email}</td>
                    <td style={{ padding: '10px', fontSize: '13px', color: '#666' }}>
                      {e.forfaits?.nom || '—'}
                    </td>
                    <td style={{ padding: '10px' }}>
                      <span style={{ padding: '4px 10px', borderRadius: '20px', fontSize: '11px',
                        fontWeight: 'bold', background: statut.bg, color: statut.color }}>
                        {statut.label}
                      </span>
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px', color: '#666' }}>
                      {e.date_creation ? new Date(e.date_creation).toLocaleDateString('fr-FR') : '—'}
                    </td>
                    <td style={{ padding: '10px' }}>
                      <button style={styles.boutonSecondaire}
                        onClick={() => { setEntrepriseSelectionnee(e); setModalOuvert('detail'); }}>
                        🔍 Détail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}