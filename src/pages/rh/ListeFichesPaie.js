import { formater2Decimales } from '../../utils/excel2Decimales';
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { repartirParSemaines, heuresExonereesIrsa, HS_MAX_PAR_SEMAINE } from '../../utils/heuresSup';
import { useAuth } from '../../context/AuthContext';
import { usePagination, BarrePagination } from '../../components/Pagination';
import { useAvertirAvantQuitter } from '../../utils/avertirAvantQuitter';
import { appliquerExcelPaie, lireFichierExcel, telechargerMatricePaie } from '../../utils/importPaieExcel';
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
  boutonDanger: {
    background: 'white', color: '#c62828', border: '2px solid #c62828',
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
  },
  modal: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    background: 'rgba(0,0,0,0.5)', display: 'flex',
    alignItems: 'center', justifyContent: 'center', zIndex: 1000
  },
  modalContent: {
    background: 'white', borderRadius: '12px', padding: '30px',
    width: '95vw', maxWidth: '1200px', maxHeight: '90vh', overflow: 'auto',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
  }
};

const moisListe = ['Janvier','Février','Mars','Avril','Mai','Juin',
  'Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const modesPaiement = ['Virement bancaire','Espèces','Chèque','Mobile money'];;


// Nom du fichier PDF d'une fiche : Nom_Prenom_Mois_Annee.pdf
function nomFichierFiche(fiche) {
  const propre = t => String(t || '').trim().replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_');
  return [fiche.nom_salarie, fiche.prenom_salarie, fiche.mois, fiche.annee]
    .map(propre).filter(Boolean).join('_') + '.pdf';
}

// Retenues d'avances dues pour un mois : { [salarie_id]: { montant, avances: [...] } }
async function chargerRetenues(entrepriseId, mois, annee) {
  try {
    const res = await fetch(
      `${API_URL}/api/avances/retenues/${entrepriseId}?mois=${encodeURIComponent(mois)}&annee=${annee}`,
      { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
    );
    const data = await res.json();
    return data.success ? (data.data || {}) : {};
  } catch (e) {
    return {};
  }
}

// Congés validés (onglet Congés) pour un mois : { [salarie_id]: nb de jours }
async function chargerCongesValides(entrepriseId, mois, annee) {
  try {
    const res = await fetch(
      `${API_URL}/api/conges/valides/${entrepriseId}?mois=${encodeURIComponent(mois)}&annee=${annee}`,
      { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
    );
    const data = await res.json();
    return data.success ? (data.data || {}) : {};
  } catch (e) {
    return {};
  }
}

// Absences justifiées (onglet Absences justifiées) pour un mois : { [salarie_id]: nb de jours }
async function chargerAbsencesJustifiees(entrepriseId, mois, annee) {
  try {
    const res = await fetch(
      `${API_URL}/api/absences-justifiees/valides/${entrepriseId}?mois=${encodeURIComponent(mois)}&annee=${annee}`,
      { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
    );
    const data = await res.json();
    return data.success ? (data.data || {}) : {};
  } catch (e) {
    return {};
  }
}

// Jours travaillés = jours du mois − congés − absences injustifiées − absences justifiées
// (les absences justifiées sont payées, mais sur leur propre ligne de la fiche)
function joursTravailles(joursMois, conge, absence, justifiee) {
  return Math.max(0, (Number(joursMois) || 30) - (Number(conge) || 0) - (Number(absence) || 0) - (Number(justifiee) || 0));
}

// Composant création en masse
// Au-delà, seules les premières lignes sont affichées (le navigateur ramerait) ; toutes sont créées.
const LIMITE_AFFICHAGE_MASSE = 120;

function FormulaireMasse({ salaries, onSave, onCancel }) {
  const { entreprise, moduleActif } = useAuth();
  const importExcelActif = moduleActif('import_excel_rh'); // option activée par le superadmin (absente par défaut)
  const [rapportExcel, setRapportExcel] = useState(null);
  const anneeActuelle = new Date().getFullYear();
  const moisActuel = moisListe[new Date().getMonth()];
  const [enCours, setEnCours] = useState(false);
  const [config, setConfig] = useState({
    mois: moisActuel,
    annee: anneeActuelle,
    date_paiement: new Date().toISOString().split('T')[0],
    
  });

  const [lignes, setLignes] = useState(
    salaries.filter(s => s.actif && s.statut_emploi !== 'SORTI' && !s.est_cadre).map(s => ({
      salarie_id: s.id,
      matricule: s.matricule,
      nom: s.nom,
      prenom: s.prenom || '',
      type_contrat: s.type_contrat,
      salaire_base: s.salaire_base,
      nb_jours_mois: s.nb_jours_mois || 30,
      nb_jours_travailles: s.nb_jours_mois || 30,
      nb_jours_conge: 0,
      nb_jours_absence: 0,
      nb_jours_absence_justifiee: 0,
      nb_jours_panier_repas: 0,
      nb_jours_transport: 0,
      nb_heures_sup_130: 0,
      nb_heures_sup_150: 0,
      nb_heures_ferie: 0,
      autre_indemnite: 0,
      prime: 0,
      prime_exceptionnelle: 0,
      acompte: 0,
      retenue: 0,
      avance_sur_salaire: 0
    }))
  );

  // Pré-remplit la colonne Avance avec les retenues dues pour le mois choisi
  useEffect(() => {
    let actif = true;
    chargerRetenues(entreprise.id, config.mois, config.annee).then(map => {
      if (!actif) return;
      setLignes(ls => ls.map(l => ({ ...l, avance_sur_salaire: map[l.salarie_id]?.montant || 0 })));
    });
    return () => { actif = false; };
  }, [config.mois, config.annee]);

  // Pré-remplit les colonnes Congés et Abs. justif. (onglets Congés et Absences justifiées) pour le mois choisi
  useEffect(() => {
    let actif = true;
    Promise.all([
      chargerCongesValides(entreprise.id, config.mois, config.annee),
      chargerAbsencesJustifiees(entreprise.id, config.mois, config.annee)
    ]).then(([conges, justifiees]) => {
      if (!actif) return;
      setLignes(ls => ls.map(l => {
        const conge = Number(conges[l.salarie_id]) || 0;
        const justifiee = Number(justifiees[l.salarie_id]) || 0;
        return {
          ...l, nb_jours_conge: conge, nb_jours_absence_justifiee: justifiee,
          nb_jours_travailles: joursTravailles(l.nb_jours_mois, conge, l.nb_jours_absence, justifiee)
        };
      }));
    });
    return () => { actif = false; };
  }, [config.mois, config.annee]);

  function modifierLigne(index, champ, valeur) {
    const nouvLignes = [...lignes];
    nouvLignes[index][champ] = Number(valeur) || 0;
    // Congés / absences saisis → jours travaillés = jours du mois − congés − absences
    if (champ === 'nb_jours_conge' || champ === 'nb_jours_absence' || champ === 'nb_jours_absence_justifiee') {
      const l = nouvLignes[index];
      l.nb_jours_travailles = joursTravailles(l.nb_jours_mois, l.nb_jours_conge, l.nb_jours_absence, l.nb_jours_absence_justifiee);
    }
    setLignes(nouvLignes);
  }

  // Option « Import Excel RH » : remplit le tableau à partir du fichier (les calculs restent ceux de l'outil)
  async function importerExcel(e) {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    try {
      const rows = await lireFichierExcel(fichier);
      const matriculesLignes = new Set(lignes.map(l => l.matricule));
      const nonEligibles = salaries.filter(s => !matriculesLignes.has(s.matricule)).map(s => s.matricule);
      const { lignes: nouvelles, rapport } = appliquerExcelPaie(rows, lignes, { nonEligibles });
      if (rapport.erreurFatale) { toast.error(rapport.erreurFatale); setRapportExcel(null); return; }
      setLignes(nouvelles);
      setRapportExcel({ ...rapport, fichier: fichier.name });
      toast.success(`${rapport.remplies} salarié(s) rempli(s) depuis l'Excel. Vérifie le tableau puis crée les fiches.`);
    } catch (err) {
      toast.error('Fichier illisible. Utilise la matrice (.xlsx) ou un fichier CSV.');
    }
  }

  const colonnesNormales = [
    { key: 'nb_jours_travailles', label: 'Jours trav.' },
    { key: 'nb_jours_conge', label: 'Congés' },
    { key: 'nb_jours_absence', label: 'Absences' },
    { key: 'nb_jours_absence_justifiee', label: 'Abs. justif.' },
    { key: 'nb_jours_panier_repas', label: 'Panier (j)' },
    { key: 'nb_jours_transport', label: 'Transport (j)' },
    { key: 'nb_heures_sup_130', label: 'H.sup 130%' },
    { key: 'nb_heures_sup_150', label: 'H.sup 150%' },
    { key: 'nb_heures_ferie', label: 'H.férié (50%)' },
    { key: 'autre_indemnite', label: 'Autre ind.' },
    { key: 'prime', label: 'Prime' },
    { key: 'prime_exceptionnelle', label: 'Prime excep.' },
    { key: 'acompte', label: 'Acompte' },
    { key: 'avance_sur_salaire', label: 'Avance' }
  ];

  const colonnesStage = [
    { key: 'nb_jours_travailles', label: 'Jours trav.' },
    { key: 'nb_jours_panier_repas', label: 'Panier (j)' },
    { key: 'nb_jours_transport', label: 'Transport (j)' },
    { key: 'autre_indemnite', label: 'Autre ind.' },
    { key: 'acompte', label: 'Acompte' }
  ];

  return (
    <div style={styles.modal}>
      <div style={styles.modalContent}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          📋 Créer fiches de paie en masse
        </h3>

        {/* Config */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '15px', marginBottom: '20px' }}>
          <div>
            <label style={styles.label}>Mois *</label>
            <select style={styles.input} value={config.mois}
              onChange={e => setConfig({ ...config, mois: e.target.value })}>
              {moisListe.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label style={styles.label}>Année *</label>
            <input style={styles.input} type="number" value={config.annee}
              onChange={e => setConfig({ ...config, annee: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Date de paiement</label>
            <input style={styles.input} type="date" value={config.date_paiement}
              onChange={e => setConfig({ ...config, date_paiement: e.target.value })} />
          </div>
          
        </div>

        {importExcelActif && (
          <div style={{ background: '#f4f9fa', border: '1px solid #cfe3e7', borderRadius: '8px', padding: '12px', marginBottom: '15px' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" style={styles.boutonSecondaire}
                onClick={() => telechargerMatricePaie(lignes, { mois: config.mois, annee: config.annee })}>
                📥 Matrice Excel
              </button>
              <label style={{ ...styles.boutonSecondaire, display: 'inline-block' }}>
                📤 Importer l'Excel
                <input type="file" accept=".xlsx,.xls,.csv" onChange={importerExcel} style={{ display: 'none' }} />
              </label>
              <span style={{ fontSize: '12px', color: '#555' }}>
                Télécharge la matrice, remplis-la (ou mets le fichier du client dans ce format), puis importe-la : le tableau ci-dessous se remplit par matricule.
              </span>
            </div>
            {rapportExcel && (
              <div style={{ marginTop: '10px', fontSize: '12px', lineHeight: 1.6 }}>
                <div>✅ <strong>{rapportExcel.remplies}</strong> salarié(s) rempli(s) depuis « {rapportExcel.fichier} »{rapportExcel.absentsDuFichier > 0 ? ` · ${rapportExcel.absentsDuFichier} salarié(s) du tableau absent(s) du fichier (valeurs inchangées)` : ''}.</div>
                {[
                  ['❌ Matricules inconnus (ignorés)', rapportExcel.inconnus],
                  ['⚠️ Salariés non éligibles à la fiche en masse (cadre, sorti…)', rapportExcel.nonEligibles],
                  ['⚠️ Matricules en double (1re ligne retenue)', rapportExcel.doublons],
                  ['❌ Valeurs refusées (cellule ignorée)', rapportExcel.invalides],
                  ['ℹ️ Colonnes non reconnues (ignorées)', rapportExcel.colonnesIgnorees]
                ].filter(([, l]) => l.length > 0).map(([titre, l]) => (
                  <div key={titre} style={{ color: titre.startsWith('❌') ? '#c62828' : '#8a5a00' }}>
                    {titre} ({l.length}) : {l.slice(0, 8).join(' ; ')}{l.length > 8 ? ' …' : ''}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tableau variables */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: '#004d5a', color: 'white' }}>
                <th style={{
                  padding: '8px', textAlign: 'left', minWidth: '80px',
                  position: 'sticky', left: 0, background: '#004d5a', zIndex: 2
                }}>Matricule</th>
                <th style={{
                  padding: '8px', textAlign: 'left', minWidth: '150px',
                  position: 'sticky', left: '80px', background: '#004d5a', zIndex: 2
                }}>Nom et prénom</th>
                <th style={{ padding: '8px', textAlign: 'left', minWidth: '80px' }}>Contrat</th>
                <th style={{ padding: '8px', textAlign: 'right', minWidth: '100px' }}>Sal. base</th>
                {colonnesNormales.map(c => (
                  <th key={c.key} style={{ padding: '8px', textAlign: 'center', minWidth: '80px' }}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.slice(0, LIMITE_AFFICHAGE_MASSE).map((ligne, i) => {
                const estStage = ligne.type_contrat === 'STAGE';
                const colonnes = estStage ? colonnesStage : colonnesNormales;
                const bgRow = i % 2 === 0 ? 'white' : '#f9f9f9';
                return (
                 <tr key={ligne.salarie_id} style={{
                   background: bgRow,
                   borderBottom: '1px solid #e0e0e0'
                  }}>
                  <td style={{
                   padding: '6px', fontWeight: 'bold', color: '#004d5a',
                   position: 'sticky', left: 0, background: bgRow, zIndex: 1,
                   minWidth: '80px', borderRight: '1px solid #e0e0e0'
                  }}>
                   {ligne.matricule}
                  </td>
                  <td style={{
                   padding: '6px',
                   position: 'sticky', left: '80px', background: bgRow, zIndex: 1,
                   minWidth: '150px', borderRight: '1px solid #e0e0e0'
                  }}>
                  {[ligne.nom, ligne.prenom].filter(Boolean).join(' ')}
                  </td>
                  <td style={{ padding: '6px', width: '55px', minWidth: '55px' }}>
                   <span style={{
                     padding: '2px 4px', borderRadius: '8px', fontSize: '10px',
                     background: estStage ? '#e3f2fd' : '#e8f5e9',
                     color: estStage ? '#1565c0' : '#2e7d32'
                }}>
                     {ligne.type_contrat}
                   </span>
                  </td>
                  <td style={{ padding: '6px', textAlign: 'right', minWidth: '90px' }}>
                   {Number(ligne.salaire_base).toLocaleString('fr-FR')}
                  </td>
                   {colonnesNormales.map(c => {
                     const colonneActive = colonnes.find(col => col.key === c.key);
                     return (
                       <td key={c.key} style={{ padding: '4px' }}>
                        {colonneActive ? (
                         <input
                           type="number"
                           step="0.5"
                           value={ligne[c.key]}
                           onChange={e => modifierLigne(i, c.key, e.target.value)}
                           style={{
                             width: '70px', padding: '4px 6px',
                             border: '1px solid #e0e0e0', borderRadius: '4px',
                             fontSize: '12px', textAlign: 'center'
                           }}
                         />
                       ) : (
                         <span style={{ color: '#ccc', fontSize: '11px', display: 'block', textAlign: 'center' }}>
                           —
                         </span>
                       )}
                     </td>
                   );
                 })}

                 </tr>
             );
  })}
            {lignes.length > LIMITE_AFFICHAGE_MASSE && (
                <tr><td colSpan={30} style={{ padding: '10px', background: '#fff8e1', fontSize: '13px' }}>
                  ℹ️ Seules les {LIMITE_AFFICHAGE_MASSE} premières lignes sont affichées pour que la page reste fluide.
                  Les {lignes.length} salariés seront bien tous créés (valeurs importées de l'Excel comprises).
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
          <button style={styles.boutonPrimaire}
            style={{ ...styles.boutonPrimaire, opacity: enCours ? 0.6 : 1 }}
            disabled={enCours}
            onClick={async () => {
              setEnCours(true);
              await onSave(config, lignes);
              setEnCours(false);
            }}>
            
            {enCours ? '⏳ Génération en cours...' : '🚀 Générer les fiches de paie'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Composant création fiche unique
// Régulation : montant + sens (ajout / retenue) + motif affiché sur la fiche de paie.
// La valeur stockée est signée : positive = ajoutée, négative = retirée.
// Comptes de charge proposés pour les notes de frais (le montant va au compte choisi dans les états financiers)
const COMPTES_NOTES_FRAIS = [
  ['625', '625 - Déplacements, missions et réceptions'],
  ['624', '624 - Transports de biens et du personnel'],
  ['626', '626 - Frais postaux et de télécommunications'],
  ['606', '606 - Achats non stockés (fournitures, carburant…)']
];

function LigneNotesFrais({ valeur, motif, compte, onChange }) {
  return (
    <div style={{ gridColumn: 'span 2', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '10px' }}>
      <label style={styles.label}>Notes de frais remboursées</label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 2fr', gap: '8px' }}>
        <input style={styles.input} type="number" min="0" placeholder="Montant (Ar)" value={valeur || ''}
          onChange={e => onChange({ notes_frais: Math.max(0, Number(e.target.value) || 0) })} />
        <input style={styles.input} type="text" maxLength={120} placeholder="Motif (ex. mission Toamasina, carburant)"
          value={motif} onChange={e => onChange({ notes_frais_motif: e.target.value })} />
        <select style={styles.input} value={compte} onChange={e => onChange({ notes_frais_compte: e.target.value })}>
          {COMPTES_NOTES_FRAIS.map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
        </select>
      </div>
      <span style={{ fontSize: '11px', color: '#888' }}>
        Ancienne saisie, conservée sur cette fiche. Les nouvelles notes de frais se créent dans l'onglet RH « Note de frais ».
      </span>
    </div>
  );
}

function LigneRegulation({ titre, aide, valeur, motif, onChange }) {
  const [sens, setSens] = useState(Number(valeur) < 0 ? '-' : '+');
  const montant = Math.abs(Number(valeur) || 0);
  const emettre = (m, sg, mo) => onChange(sg === '-' ? -Math.abs(m) : Math.abs(m), mo);
  return (
    <div style={{ gridColumn: 'span 2', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '10px' }}>
      <label style={styles.label}>{titre}</label>
      <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr 2fr', gap: '8px' }}>
        <select style={styles.input} value={sens}
          onChange={e => { setSens(e.target.value); emettre(montant, e.target.value, motif); }}>
          <option value="+">+ Ajout</option>
          <option value="-">− Retenue</option>
        </select>
        <input style={styles.input} type="number" min="0" placeholder="Montant (Ar)" value={montant || ''}
          onChange={e => emettre(Number(e.target.value) || 0, sens, motif)} />
        <input style={styles.input} type="text" maxLength={120}
          placeholder="Motif (ex. jour férié, trop perçu, SME)" value={motif}
          onChange={e => emettre(montant, sens, e.target.value)} />
      </div>
      <span style={{ fontSize: '11px', color: '#888' }}>{aide}</span>
    </div>
  );
}

function FormulaireUnique({ salaries, cadre = false, onSave, onCancel, ficheInitiale }) {
  // cadre : fiche cadre (liste des cadres) ; sinon fiche individuelle (liste des salariés non cadres)
  const { entreprise } = useAuth();
  const modeEdition = !!ficheInitiale;
  const [retenues, setRetenues] = useState({});
  // Heures sup par semaine (facultatif) : répartition automatique entre 130 % et 150 %
  const [semainesHs, setSemainesHs] = useState(['', '', '', '', '']);
  const [soldeSuggere, setSoldeSuggere] = useState(null); // solde restant de la fiche du mois précédent
  const anneeActuelle = new Date().getFullYear();
  const [enCours, setEnCours] = useState(false);
  const [form, setForm] = useState({
    salarie_id: '',
    mois: moisListe[new Date().getMonth()],
    annee: anneeActuelle,
    date_paiement: new Date().toISOString().split('T')[0],
    nb_jours_travailles: 0,
    nb_jours_conge: 0,
    nb_jours_absence: 0,
    nb_jours_absence_justifiee: 0,
    nb_jours_panier_repas: 0,
    nb_jours_transport: 0,
    nb_heures_sup_130: 0,
    nb_heures_sup_150: 0,
    nb_heures_ferie: 0,
    autre_indemnite: 0,
    prime: 0,
    prime_exceptionnelle: 0,
    acompte: 0,
    retenue: 0,
    avance_sur_salaire: 0,
    regulation_positive: 0,
    regulation_negative: 0,
    regulation_brute: 0,
    regulation_brute_motif: '',
    regulation_nette: 0,
    regulation_nette_motif: '',
    notes_frais: 0,
    notes_frais_motif: '',
    notes_frais_compte: '625',
    indemnite_logement: 0,
    indemnite_carburant: 0,
    indemnite_ecolage: 0,
    indemnite_telephone: 0,
    indemnite_autre: 0,
    avantage_nature_logement: 0,
    avantage_nature_vehicule: 0,
    avantage_nature_autre: 0,
    solde_conge_precedent: 0,
    solde_conge_manuel: false, // true dès que l'utilisateur saisit lui-même le solde
    ...(ficheInitiale ? {
      salarie_id: ficheInitiale.salarie_id,
      mois: ficheInitiale.mois,
      annee: ficheInitiale.annee,
      date_paiement: ficheInitiale.date_paiement
        ? String(ficheInitiale.date_paiement).slice(0, 10) : '',
      nb_jours_travailles: Number(ficheInitiale.nb_jours_travailles) || 0,
      nb_jours_conge: Number(ficheInitiale.nb_jours_conge) || 0,
      nb_jours_absence: Number(ficheInitiale.nb_jours_absence) || 0,
      nb_jours_absence_justifiee: Number(ficheInitiale.nb_jours_absence_justifiee) || 0,
      nb_jours_panier_repas: Number(ficheInitiale.nb_jours_panier_repas) || 0,
      nb_jours_transport: Number(ficheInitiale.nb_jours_transport) || 0,
      nb_heures_sup_130: Number(ficheInitiale.nb_heures_sup_130) || 0,
      nb_heures_sup_150: Number(ficheInitiale.nb_heures_sup_150) || 0,
      nb_heures_ferie: Number(ficheInitiale.nb_heures_ferie) || 0,
      autre_indemnite: Number(ficheInitiale.autre_indemnite) || 0,
      prime: Number(ficheInitiale.prime) || 0,
      prime_exceptionnelle: Number(ficheInitiale.prime_exceptionnelle) || 0,
      acompte: Number(ficheInitiale.acompte) || 0,
      retenue: Number(ficheInitiale.retenue) || 0,
      avance_sur_salaire: Number(ficheInitiale.avance_sur_salaire) || 0,
      // Anciennes régulations positive/négative : reprises comme régulation nette (± selon le signe)
      regulation_positive: 0,
      regulation_negative: 0,
      regulation_brute: Number(ficheInitiale.regulation_brute) || 0,
      regulation_brute_motif: ficheInitiale.regulation_brute_motif || '',
      regulation_nette: (Number(ficheInitiale.regulation_nette) || 0)
        + (Number(ficheInitiale.regulation_positive) || 0) - (Number(ficheInitiale.regulation_negative) || 0),
      regulation_nette_motif: ficheInitiale.regulation_nette_motif || '',
      notes_frais: Number(ficheInitiale.notes_frais) || 0,
      notes_frais_motif: ficheInitiale.notes_frais_motif || '',
      notes_frais_compte: ficheInitiale.notes_frais_compte || '625',
      indemnite_logement: Number(ficheInitiale.indemnite_logement) || 0,
      indemnite_carburant: Number(ficheInitiale.indemnite_carburant) || 0,
      indemnite_ecolage: Number(ficheInitiale.indemnite_ecolage) || 0,
      indemnite_telephone: Number(ficheInitiale.indemnite_telephone) || 0,
      indemnite_autre: Number(ficheInitiale.indemnite_autre) || 0,
      avantage_nature_logement: Number(ficheInitiale.avantage_nature_logement) || 0,
      avantage_nature_vehicule: Number(ficheInitiale.avantage_nature_vehicule) || 0,
      avantage_nature_autre: Number(ficheInitiale.avantage_nature_autre) || 0,
      solde_conge_precedent: Number(ficheInitiale.solde_conge_precedent) || 0
    } : {})
  });

  // Pré-remplit l'avance avec la retenue due pour le salarié et le mois choisis (création uniquement)
  useEffect(() => {
    if (modeEdition) return undefined;
    let actif = true;
    chargerRetenues(entreprise.id, form.mois, form.annee).then(map => { if (actif) setRetenues(map); });
    return () => { actif = false; };
  }, [form.mois, form.annee]);

  useEffect(() => {
    if (modeEdition) return;
    setForm(f => ({ ...f, avance_sur_salaire: retenues[f.salarie_id]?.montant || 0 }));
  }, [retenues, form.salarie_id]);

  // Création : le solde de départ proposé est le solde restant de la fiche du mois précédent (modifiable)
  useEffect(() => {
    if (modeEdition || !form.salarie_id) { setSoldeSuggere(null); return undefined; }
    let actif = true;
    fetch(`${API_URL}/api/rh/solde-conge/${entreprise.id}/${form.salarie_id}?mois=${encodeURIComponent(form.mois)}&annee=${form.annee}`,
      { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then(r => r.json())
      .then(d => {
        if (!actif || !d.success) return;
        const valeur = d.data?.solde_precedent;
        setSoldeSuggere(valeur);
        setForm(f => (f.solde_conge_manuel ? f : { ...f, solde_conge_precedent: valeur ?? 0 }));
      })
      .catch(() => {});
    return () => { actif = false; };
  }, [form.salarie_id, form.mois, form.annee]);

  // Création : les congés (onglet Congés) et les absences justifiées (onglet Absences justifiées)
  // du mois sont repris automatiquement
  useEffect(() => {
    if (modeEdition || !form.salarie_id) return undefined;
    let actif = true;
    Promise.all([
      chargerCongesValides(entreprise.id, form.mois, form.annee),
      chargerAbsencesJustifiees(entreprise.id, form.mois, form.annee)
    ]).then(([conges, justifiees]) => {
      if (!actif) return;
      const conge = Number(conges[form.salarie_id]) || 0;
      const justifiee = Number(justifiees[form.salarie_id]) || 0;
      setForm(f => {
        if (f.salarie_id !== form.salarie_id) return f;
        const sal = salaries.find(x => x.id === f.salarie_id);
        return { ...f, nb_jours_conge: conge, nb_jours_absence_justifiee: justifiee,
          nb_jours_travailles: joursTravailles(sal?.nb_jours_mois, conge, f.nb_jours_absence, justifiee) };
      });
    });
    return () => { actif = false; };
  }, [form.salarie_id, form.mois, form.annee]);

  const salarieSelectionne = salaries.find(s => s.id === form.salarie_id);
  const estStage = salarieSelectionne?.type_contrat === 'STAGE';

  function handleSalarieChange(e) {
    const s = salaries.find(sal => sal.id === e.target.value);
    // Les indemnités et avantages prévus sur la fiche du cadre sont repris automatiquement
    const defautsCadre = {};
    ['indemnite_logement', 'indemnite_carburant', 'indemnite_ecolage', 'indemnite_telephone', 'indemnite_autre',
      'avantage_nature_logement', 'avantage_nature_vehicule', 'avantage_nature_autre']
      .forEach(k => { defautsCadre[k] = Number(s?.[k]) || 0; });
    setForm({
      ...form,
      salarie_id: e.target.value,
      nb_jours_travailles: s?.nb_jours_mois || 30,
      solde_conge_manuel: false, // nouveau salarié : on repart du solde proposé
      ...defautsCadre
    });
  }

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, maxWidth: '700px' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          {modeEdition ? '✏️ Modifier la fiche de paie (brouillon)' : (cadre ? '📝 Fiche cadre' : '📝 Fiche individuelle')}
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
          {/* Salarié */}
          <div style={{ gridColumn: 'span 2' }}>
            <label style={styles.label}>{cadre && !modeEdition ? 'Cadre *' : 'Salarié *'}</label>
            <select style={styles.input} value={form.salarie_id} onChange={handleSalarieChange}
              disabled={modeEdition}>
              <option value="">{cadre && !modeEdition ? 'Sélectionner un cadre' : 'Sélectionner un salarié'}</option>
              {salaries
                .filter(s => s.actif && s.statut_emploi !== 'SORTI' && (modeEdition || (cadre ? s.est_cadre : !s.est_cadre)))
                .map(s => (
                  <option key={s.id} value={s.id}>
                    {s.matricule} — {[s.nom, s.prenom].filter(Boolean).join(' ')} ({s.type_contrat})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label style={styles.label}>Mois *</label>
            <select style={styles.input} value={form.mois} disabled={modeEdition}
              onChange={e => setForm({ ...form, mois: e.target.value })}>
              {moisListe.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label style={styles.label}>Année *</label>
            <input style={styles.input} type="number" value={form.annee} disabled={modeEdition}
              onChange={e => setForm({ ...form, annee: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Date de paiement</label>
            <input style={styles.input} type="date" value={form.date_paiement}
              onChange={e => setForm({ ...form, date_paiement: e.target.value })} />
          </div>
        

          {/* Variables communes */}
          <div>
            <label style={styles.label}>Jours travaillés</label>
            <input style={styles.input} type="number" step="0.5" value={form.nb_jours_travailles}
              onChange={e => setForm({ ...form, nb_jours_travailles: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Jours d'absence</label>
            <input style={styles.input} type="number" step="0.5" value={form.nb_jours_absence}
              onChange={e => {
              const abs = Number(e.target.value) || 0;
              const sal = salaries.find(x => x.id === form.salarie_id);
              const jMois = Number(sal?.nb_jours_mois) || 30;
              setForm({ ...form, nb_jours_absence: abs, nb_jours_travailles: joursTravailles(jMois, form.nb_jours_conge, abs, form.nb_jours_absence_justifiee) });
            }} />
          </div>
          {!estStage && (
            <div>
              <label style={styles.label}>Jours d'absence justifiée</label>
              <input style={styles.input} type="number" step="0.5" min="0" value={form.nb_jours_absence_justifiee}
                onChange={e => {
                  const just = Number(e.target.value) || 0;
                  const sal = salaries.find(x => x.id === form.salarie_id);
                  setForm({ ...form, nb_jours_absence_justifiee: just,
                    nb_jours_travailles: joursTravailles(sal?.nb_jours_mois, form.nb_jours_conge, form.nb_jours_absence, just) });
                }} />
              <span style={{ fontSize: '11px', color: '#666' }}>
                Reprise de l'onglet Absences justifiées. Payée au taux journalier, sur sa propre ligne ; sans effet sur le solde de congé.
              </span>
            </div>
          )}
          <div>
            <label style={styles.label}>Panier repas (nb jours)</label>
            <input style={styles.input} type="number" step="0.5" value={form.nb_jours_panier_repas}
              onChange={e => setForm({ ...form, nb_jours_panier_repas: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Transport (nb jours)</label>
            <input style={styles.input} type="number" step="0.5" value={form.nb_jours_transport}
              onChange={e => setForm({ ...form, nb_jours_transport: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Autre indemnité (Ar)</label>
            <input style={styles.input} type="number" value={form.autre_indemnite}
              onChange={e => setForm({ ...form, autre_indemnite: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Acompte (Ar)</label>
            <input style={styles.input} type="number" value={form.acompte}
              onChange={e => setForm({ ...form, acompte: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Retenue (Ar)</label>
            <input style={styles.input} type="number" value={form.retenue}
              onChange={e => setForm({ ...form, retenue: Number(e.target.value) })} />
          </div>
          <div>
            <label style={styles.label}>Avance (Ar)</label>
            <input style={styles.input} type="number" value={form.avance_sur_salaire}
              onChange={e => setForm({ ...form, avance_sur_salaire: Number(e.target.value) })} />
            {!modeEdition && retenues[form.salarie_id] && (
              <div style={{ fontSize: '11px', color: '#2e7d32', marginTop: '4px' }}>
                Retenue prévue : {retenues[form.salarie_id].avances.map(a => a.numero).join(', ')}
              </div>
            )}
          </div>

          {/* Variables non-stage */}
          {!estStage && (
            <>
              <div>
                <label style={styles.label}>Solde congé précédent (jours)</label>
                <input style={styles.input} type="number" step="0.01" value={form.solde_conge_precedent}
                  onChange={e => setForm({ ...form, solde_conge_precedent: Number(e.target.value), solde_conge_manuel: true })} />
                <span style={{ fontSize: '11px', color: '#666' }}>
                  {modeEdition
                    ? 'Modifiable : le solde restant est recalculé (précédent − congés pris + 2,5 j).'
                    : soldeSuggere !== null
                      ? `Repris du solde restant du mois précédent (${soldeSuggere} j). Modifiable.`
                      : 'Aucune fiche précédente : saisis le solde de départ du salarié.'}
                </span>
              </div>
              <div>
                <label style={styles.label}>Congés payés (nb jours)</label>
                <input style={styles.input} type="number" step="0.5" value={form.nb_jours_conge}
                  onChange={e => {
                    const conge = Number(e.target.value) || 0;
                    const sal = salaries.find(x => x.id === form.salarie_id);
                    const jMois = Number(sal?.nb_jours_mois) || 30;
                    setForm({ ...form, nb_jours_conge: conge, nb_jours_travailles: joursTravailles(jMois, conge, form.nb_jours_absence, form.nb_jours_absence_justifiee) });
                  }} />
              </div>
              <div style={{ gridColumn: '1 / -1', background: '#f5fafb', border: '1px solid #cfe3e6', borderRadius: '8px', padding: '10px 12px' }}>
                <label style={styles.label}>Heures supplémentaires par semaine (facultatif)</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  {semainesHs.map((v, i) => (
                    <div key={i} style={{ width: '84px' }}>
                      <div style={{ fontSize: '11px', color: Number(v) > HS_MAX_PAR_SEMAINE ? '#c62828' : '#666' }}>Semaine {i + 1}</div>
                      <input style={{ ...styles.input, borderColor: Number(v) > HS_MAX_PAR_SEMAINE ? '#c62828' : undefined }}
                        type="number" min="0" step="0.5" value={v} placeholder="0"
                        onChange={e => {
                          const nouvelles = semainesHs.map((x, j) => (j === i ? e.target.value : x));
                          setSemainesHs(nouvelles);
                          const r = repartirParSemaines(nouvelles);
                          setForm({ ...form, nb_heures_sup_130: r.h130, nb_heures_sup_150: r.h150 });
                        }} />
                    </div>
                  ))}
                </div>
                {repartirParSemaines(semainesHs).semainesInterdites.length > 0 && (
                  <div style={{ color: '#c62828', fontSize: '12px', marginTop: '6px' }}>
                    Semaine {repartirParSemaines(semainesHs).semainesInterdites.join(', ')} : plus de {HS_MAX_PAR_SEMAINE} h supplémentaires, non autorisé.
                  </div>
                )}
                <div style={{ fontSize: '11px', color: '#666', marginTop: '6px' }}>
                  De la 1re à la 8e heure de la semaine : +30 %. De la 9e à la 20e : +50 %. Au-delà de {HS_MAX_PAR_SEMAINE} h par semaine : non autorisé.
                  Les cases 130 % et 150 % ci-dessous se remplissent seules ; tu peux aussi les saisir directement.
                  Les {20} premières heures sup du mois ne sont pas imposables à l'IRSA
                  {heuresExonereesIrsa(form.nb_heures_sup_130, form.nb_heures_sup_150) > 0
                    ? ` (ici : ${heuresExonereesIrsa(form.nb_heures_sup_130, form.nb_heures_sup_150)} h exonérées).` : '.'}
                </div>
              </div>
              <div>
                <label style={styles.label}>H.sup 130% (nb heures)</label>
                <input style={styles.input} type="number" step="0.5" value={form.nb_heures_sup_130}
                  onChange={e => setForm({ ...form, nb_heures_sup_130: Number(e.target.value) })} />
              </div>
              <div>
                <label style={styles.label}>H.sup 150% (nb heures)</label>
                <input style={styles.input} type="number" step="0.5" value={form.nb_heures_sup_150}
                  onChange={e => setForm({ ...form, nb_heures_sup_150: Number(e.target.value) })} />
              </div>
              <div>
                <label style={styles.label}>H.férié travaillé (nb heures)</label>
                <input style={styles.input} type="number" step="0.5" value={form.nb_heures_ferie}
                  onChange={e => setForm({ ...form, nb_heures_ferie: Number(e.target.value) })} />
              </div>
              <div>
                <label style={styles.label}>Prime (Ar)</label>
                <input style={styles.input} type="number" value={form.prime}
                  onChange={e => setForm({ ...form, prime: Number(e.target.value) })} />
              </div>
              <div>
                <label style={styles.label}>Prime exceptionnelle (Ar)</label>
                <input style={styles.input} type="number" value={form.prime_exceptionnelle}
                  onChange={e => setForm({ ...form, prime_exceptionnelle: Number(e.target.value) })} />
              </div>
              <LigneRegulation titre="Régulation brute (avant impôts)"
                aide="Entre dans le brut : CNaPS, OSTIE et IRSA sont recalculés."
                valeur={form.regulation_brute} motif={form.regulation_brute_motif}
                onChange={(v, m) => setForm({ ...form, regulation_brute: v, regulation_brute_motif: m })} />
              <LigneRegulation titre="Régulation nette (après impôts)"
                aide="Ajoutée ou retirée du net à payer, sans effet sur les cotisations ni l'IRSA."
                valeur={form.regulation_nette} motif={form.regulation_nette_motif}
                onChange={(v, m) => setForm({ ...form, regulation_nette: v, regulation_nette_motif: m })} />
              {/* Les notes de frais se saisissent dans l'onglet « Note de frais ». Le champ reste visible seulement pour une
                  ancienne fiche qui en contient déjà, pour ne pas les effacer à la modification. */}
              {ficheInitiale && Number(ficheInitiale.notes_frais) > 0 && (
                <LigneNotesFrais valeur={form.notes_frais} motif={form.notes_frais_motif} compte={form.notes_frais_compte}
                  onChange={(champs) => setForm({ ...form, ...champs })} />
              )}

              {/* Indemnités cadres : uniquement pour un cadre (pas pour la fiche individuelle d'un salarié non cadre) */}
              {(cadre || salarieSelectionne?.est_cadre) && (
              <div style={{ gridColumn: 'span 2' }}>
                <div style={{ background: '#e3f2fd', borderRadius: '8px', padding: '12px', marginTop: '10px' }}>
                  <strong style={{ color: '#1565c0' }}>💼 Indemnités cadres</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
                    {[
                      { key: 'indemnite_logement', label: 'Indemnité logement (Ar)' },
                      { key: 'indemnite_carburant', label: 'Indemnité carburant (Ar)' },
                      { key: 'indemnite_ecolage', label: 'Indemnité écolage (Ar)' },
                      { key: 'indemnite_telephone', label: 'Indemnité téléphone (Ar)' },
                      { key: 'indemnite_autre', label: 'Autre indemnité cadre (Ar)' }
                    ].map(f => (
                      <div key={f.key}>
                        <label style={{ ...styles.label, fontSize: '12px' }}>{f.label}</label>
                        <input style={{ ...styles.input, padding: '6px' }} type="number"
                          value={form[f.key]}
                          onChange={e => setForm({ ...form, [f.key]: Number(e.target.value) })} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              )}

              <div style={{ gridColumn: 'span 2' }}>
                <div style={{ background: '#fff3e0', borderRadius: '8px', padding: '12px' }}>
                  <strong style={{ color: '#e65100' }}>🏠 Avantages en nature</strong>
                  <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 10px 0' }}>
                    Ces montants sont inclus dans le brut mais soustraits du net (fournis en nature, pas en argent)
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                    {[
                      { key: 'avantage_nature_logement', label: 'Logement (Ar)' },
                      { key: 'avantage_nature_vehicule', label: 'Véhicule (Ar)' },
                      { key: 'avantage_nature_autre', label: 'Autre (Ar)' }
                    ].map(f => (
                      <div key={f.key}>
                        <label style={{ ...styles.label, fontSize: '12px' }}>{f.label}</label>
                        <input style={{ ...styles.input, padding: '6px' }} type="number"
                          value={form[f.key]}
                          onChange={e => setForm({ ...form, [f.key]: Number(e.target.value) })} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
          <button 
            style={{ ...styles.boutonPrimaire, opacity: enCours ? 0.6 : 1 }}
            disabled={enCours}
            onClick={async () => {
             const hs = repartirParSemaines(semainesHs);
             if (hs.semainesInterdites.length > 0) {
               toast.error(`Semaine ${hs.semainesInterdites.join(', ')} : plus de ${HS_MAX_PAR_SEMAINE} h supplémentaires, non autorisé.`);
               return;
             }
             setEnCours(true);
             await onSave(form);
             setEnCours(false);
            }}
          >
            {enCours ? (modeEdition ? '⏳ Enregistrement...' : '⏳ Création en cours...') : (modeEdition ? 'Enregistrer les modifications' : 'Créer la fiche de paie')}
          </button>
        </div>
      </div>
    </div>
  );
}
function ModalPaiementFiche({ fiches, onSave, onCancel }) {
  const [enCours, setEnCours] = useState(false);
  const [form, setForm] = useState({
    type_paiement: '421 - Personnel - rémunérations dues',
    date_paiement: new Date().toISOString().split('T')[0]
  });
  const [fichierJustificatif, setFichierJustificatif] = useState(null);
  const estUnique = fiches.length === 1; // ← vérifier si une seule fiche

  const typesPaiement = [
    '421 - Personnel - rémunérations dues',
    '425 - Personnel - avances et acomptes accordés',
    '422 - Personnel - œuvres sociales',
    '426 - Personnel - dépôts reçus',
    '427 - Personnel - opposition',
    '428 - Personnel - charges à payer et produits à recevoir'
  ];

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '500px' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          💰 Marquer comme payée — {fiches.length} fiche(s)
        </h3>

        <div style={{
          background: '#e3f2fd', borderRadius: '8px',
          padding: '10px', marginBottom: '15px', fontSize: '13px'
        }}>
          ℹ️ Cette action va marquer les fiches comme payées,
          générer les PDF avec tampon, envoyer les mails aux salariés
          et écrire les opérations dans le journal.
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={styles.label}>Type de paiement (compte comptable)</label>
            <select style={styles.input} value={form.type_paiement}
              onChange={e => setForm({ ...form, type_paiement: e.target.value })}>
              {typesPaiement.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={styles.label}>Date de paiement</label>
            <input style={styles.input} type="date"
              value={form.date_paiement}
              onChange={e => setForm({ ...form, date_paiement: e.target.value })} />
          </div>
        </div>

        {/* Liste des fiches concernées */}
        <div style={{ marginTop: '15px' }}>
          <label style={styles.label}>Fiches concernées :</label>
          <div style={{ maxHeight: '150px', overflowY: 'auto',
            border: '1px solid #e0e0e0', borderRadius: '6px', padding: '8px' }}>
            {fiches.map(f => (
              <div key={f.id} style={{
                padding: '4px 0', fontSize: '12px',
                borderBottom: '1px solid #f0f0f0'
              }}>
                {f.matricule} — {f.nom_salarie} — {f.mois} {f.annee}
              </div>
            ))}
          </div>
        </div>
        {/* PJ seulement pour paiement unique */}
        {estUnique && (
        <div>
          <label style={styles.label}>📎 Justificatif de paiement (optionnel)</label>
          <input style={styles.input} type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={e => setFichierJustificatif(e.target.files[0])} />
          {fichierJustificatif && (
            <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 0 0' }}>
              {fichierJustificatif.name}
            </p>
          )}
        </div>
        )}

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
          <button
            style={{ ...styles.boutonPrimaire, opacity: enCours ? 0.6 : 1 }}
            disabled={enCours}
            onClick={async () => {
              setEnCours(true);
              await onSave(form, estUnique ? fichierJustificatif : null);
              setEnCours(false);
            }}
            >
            {enCours ? '⏳ Traitement en cours...' : '✅ Confirmer le paiement'}
  
          </button>
        </div>
      </div>
    </div>
  );
}
function ModalAjouterPJFiche({ fiche, onClose, onUpload }) {
  const [fichier, setFichier] = useState(null);
  const [loading, setLoading] = useState(false);

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '450px' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          📎 Ajouter justificatif — {fiche.matricule} {fiche.mois} {fiche.annee}
        </h3>
        <div>
          <label style={styles.label}>Sélectionner un fichier (PDF ou image)</label>
          <input style={styles.input} type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={e => setFichier(e.target.files[0])} />
          {fichier && (
            <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 0 0' }}>
              {fichier.name}
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onClose}>Annuler</button>
          <button style={styles.boutonPrimaire}
            disabled={!fichier || loading}
            onClick={async () => {
              setLoading(true);
              await onUpload(fichier);
              setLoading(false);
            }}>
            {loading ? 'Upload...' : '📤 Uploader'}
          </button>
        </div>
      </div>
    </div>
  );
}


// Bandeau fixe : avancement + consigne de rester sur la page quand c'est nécessaire
function BandeauOperation({ operation: op }) {
  const total = op.total || 0;
  const fait = op.phase === 'PDF et mails aux salariés' ? (op.pdf_faits || 0) : (op.traitees || 0);
  const base = op.phase === 'PDF et mails aux salariés' ? (op.total_pdf || 0) : total;
  const pct = base ? Math.min(100, Math.round((fait / base) * 100)) : 0;
  return (
    <div style={{ position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 3000, width: 'min(560px, 92vw)',
      background: '#fff', border: '2px solid #2e7d32', borderRadius: 10, padding: '12px 16px', boxShadow: '0 4px 18px rgba(0,0,0,.25)' }}>
      <div style={{ fontWeight: 'bold', color: '#1b5e20' }}>
        {op.libelle} — {op.phase ? `${op.phase} : ` : ''}{fait} / {base || '…'}
      </div>
      <div style={{ height: 8, background: '#e0e0e0', borderRadius: 4, margin: '8px 0' }}>
        <div style={{ height: 8, width: `${pct}%`, background: '#2e7d32', borderRadius: 4, transition: 'width .4s' }} />
      </div>
      <div style={{ fontSize: 13, color: op.cote_serveur ? '#37474f' : '#c62828', fontWeight: op.cote_serveur ? 'normal' : 'bold' }}>
        {op.cote_serveur
          ? '⏳ Le traitement se poursuit sur le serveur. Reste sur cette page pour suivre l’avancement et voir le bilan (si tu quittes, le traitement continue mais tu ne verras pas le bilan).'
          : '⚠️ Ne quitte pas cette page et ne ferme pas l’onglet : le traitement est en cours et s’arrêterait.'}
      </div>
      {(op.erreurs > 0) && <div style={{ fontSize: 12, color: '#c62828', marginTop: 4 }}>{op.erreurs} fiche(s) en erreur jusqu’ici.</div>}
    </div>
  );
}

// Paiement en masse des brouillons : le moyen de paiement est celui enregistré sur la fiche salarié
function ModalPaiementMasse({ fiches, salaries, onSave, onCancel }) {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [enCours, setEnCours] = useState(false);
  const modeDe = (f) => f.mode_paiement || salaries.find(s => s.id === f.salarie_id)?.mode_paiement || '';
  const sansMode = fiches.filter(f => !modeDe(f));
  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '520px' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>💰 Payer {fiches.length} fiche(s) en brouillon</h3>
        <div style={{ background: '#e3f2fd', borderRadius: 8, padding: 10, fontSize: 13, marginBottom: 12 }}>
          Chaque fiche est payée avec le moyen de paiement enregistré dans la fiche du salarié. Les PDF avec tampon sont générés
          et envoyés par mail au fil de l’eau, après le paiement. Reste sur la page pendant le traitement.
        </div>
        {sansMode.length > 0 && (
          <div style={{ background: '#fff3e0', borderRadius: 8, padding: 10, fontSize: 13, marginBottom: 12 }}>
            ⚠️ {sansMode.length} fiche(s) sans moyen de paiement seront laissées en brouillon :{' '}
            {sansMode.slice(0, 5).map(f => f.matricule).join(', ')}{sansMode.length > 5 ? '…' : ''}
          </div>
        )}
        <label style={styles.label}>Date de paiement</label>
        <input style={styles.input} type="date" value={date} onChange={e => setDate(e.target.value)} />
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <button style={styles.boutonSecondaire} onClick={onCancel} disabled={enCours}>Annuler</button>
          <button style={{ ...styles.boutonPrimaire, opacity: enCours ? 0.6 : 1 }} disabled={enCours || fiches.length === 0}
            onClick={async () => { setEnCours(true); await onSave(date, fiches.map(f => f.id)); setEnCours(false); }}>
            {enCours ? '⏳ Démarrage…' : `✅ Payer ${fiches.length} fiche(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
// Page principale
export default function ListeFichesPaie() {
  const { entreprise, moduleActif } = useAuth();
  const importExcelActif = moduleActif('import_excel_rh'); // option création/paiement en masse
  // Opération en cours : { type, libelle, etat, total, traitees, ..., cote_serveur }
  const [operation, setOperation] = useState(null);
  const [modalPaiementMasse, setModalPaiementMasse] = useState(false);
  useAvertirAvantQuitter(!!operation && operation.etat === 'EN_COURS');
  const [fiches, setFiches] = useState([]);
  const [salaries, setSalaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtreMois, setFiltreMois] = useState('');
  const [filtreAnnee, setFiltreAnnee] = useState(new Date().getFullYear());
  const [recherche, setRecherche] = useState('');
  const [filtreSalarie, setFiltreSalarie] = useState('');
  const [filtreStatut, setFiltreStatut] = useState('TOUS');
  const [selection, setSelection] = useState([]);
  const [tri, setTri] = useState({ cle: null, sens: 'asc' });
  const [modalOuvert, setModalOuvert] = useState(null);
  const [ficheSelectionnee, setFicheSelectionnee] = useState(null);
  const [modalPaiement, setModalPaiement] = useState(false);
  const [fichierJustificatif, setFichierJustificatif] = useState(null);
  const [modalAjouterPJ, setModalAjouterPJ] = useState(false);
  const [ficheEnEdition, setFicheEnEdition] = useState(null);

  useEffect(() => { chargerDonnees(); }, []);

  async function chargerDonnees() {
    try {
      const [fichesRes, salariesRes] = await Promise.all([
        fetch(`${API_URL}/api/rh/fiches-paie/${entreprise.id}`,
          { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }),
        fetch(`${API_URL}/api/rh/salaries/${entreprise.id}`,
          { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      ]);
      const fichesData = await fichesRes.json();
      const salariesData = await salariesRes.json();
      setFiches(fichesData.data || []);
      setSalaries(salariesData.data || []);
    } catch (err) {
      toast.error('Erreur chargement.');
    } finally {
      setLoading(false);
    }
  }

  async function creerFicheUnique(form) {
    try {
      const res = await fetch(`${API_URL}/api/rh/fiches-paie`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ ...form, entreprise_id: entreprise.id })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      toast.success('Fiche de paie créée !');
      setModalOuvert(null);
      chargerDonnees();
    } catch (err) {
      toast.error(err.message || 'Erreur création.');
    }
  }

  async function modifierFiche(form) {
    try {
      const res = await fetch(`${API_URL}/api/rh/fiches-paie/${ficheEnEdition.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ ...form, entreprise_id: entreprise.id })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      toast.success('Fiche de paie modifiée !');
      setFicheEnEdition(null);
      chargerDonnees();
    } catch (err) {
      toast.error(err.message || 'Erreur modification.');
    }
  }

  const enteteAuth = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` });

  // Suit une tâche de fond du serveur (toutes les 1,5 s) jusqu'à sa fin ; renvoie son dernier état.
  async function suivreTache(tache_id, type, libelle) {
    setOperation({ type, libelle, etat: 'EN_COURS', cote_serveur: true, total: 0, traitees: 0 });
    for (;;) {
      await new Promise(r => setTimeout(r, 1500));
      let data;
      try {
        const res = await fetch(`${API_URL}/api/rh/taches/${tache_id}?entreprise_id=${entreprise.id}`, { headers: enteteAuth() });
        data = await res.json();
      } catch { continue; } // coupure réseau brève : on réessaie
      if (!data.success) { setOperation(null); throw new Error(data.message || 'Suivi introuvable.'); }
      setOperation({ type, libelle, cote_serveur: true, ...data });
      if (data.etat !== 'EN_COURS') { setOperation(null); return data; }
    }
  }

  async function creerFichesMasseServeur(config, lignes) {
    const res = await fetch(`${API_URL}/api/rh/fiches-paie/masse/demarrer`, {
      method: 'POST', headers: enteteAuth(),
      body: JSON.stringify({ entreprise_id: entreprise.id, mois: config.mois, annee: config.annee, date_paiement: config.date_paiement, mode_paiement: config.mode_paiement, fiches: lignes })
    });
    if (res.status === 404) return null; // serveur pas encore à jour : ancienne méthode
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Impossible de démarrer la création.');
    if (data.deja_en_cours) toast.info('Une création en masse était déjà en cours : voici son avancement.');
    const fin = await suivreTache(data.tache_id, 'CREATION', '🧾 Création des fiches de paie');
    if (fin.etat === 'ECHEC') throw new Error(fin.message || 'La création a échoué.');
    const r = fin.resultats || {};
    return { creees: r.creees?.length || 0, ignorees: r.ignorees?.length || 0, erreurs: r.erreurs || [] };
  }

  async function payerBrouillonsMasse(date_paiement, ids) {
    try {
      const res = await fetch(`${API_URL}/api/rh/fiches-paie/payer-masse/demarrer`, {
        method: 'POST', headers: enteteAuth(),
        body: JSON.stringify({ entreprise_id: entreprise.id, fiche_ids: ids, date_paiement })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Impossible de démarrer le paiement.');
      setModalPaiementMasse(false);
      setSelection([]);
      const fin = await suivreTache(data.tache_id, 'PAIEMENT', '💰 Paiement des fiches');
      if (fin.etat === 'ECHEC') throw new Error(fin.message || 'Le paiement a échoué.');
      const r = fin.resultats || {};
      toast.success(`${r.payees?.length || 0} fiche(s) payée(s).`);
      if (r.ignorees?.length) toast.info(`${r.ignorees.length} fiche(s) ignorée(s) (non brouillon).`);
      if (r.erreurs?.length) toast.error(`${r.erreurs.length} fiche(s) laissée(s) en brouillon : ${r.erreurs.slice(0, 3).map(e => `${e.fiche} (${e.raison})`).join(' ; ')}${r.erreurs.length > 3 ? '…' : ''}`, { autoClose: false });
      if (r.pdf_erreurs?.length) toast.warn(`${r.pdf_erreurs.length} PDF/mail à refaire (le paiement est bien enregistré) : ouvre la fiche et régénère le PDF.`, { autoClose: false });
      chargerDonnees();
    } catch (err) {
      toast.error(err.message || 'Erreur paiement en masse.');
      chargerDonnees();
    }
  }

  async function creerFichesMasse(config, lignes) {
    try {
      if (importExcelActif) {
        const bilan = await creerFichesMasseServeur(config, lignes);
        if (bilan) {
          toast.success(`${bilan.creees} fiche(s) créée(s) !`);
          if (bilan.ignorees > 0) toast.info(`${bilan.ignorees} ignorée(s) (déjà existantes).`);
          if (bilan.erreurs.length > 0) toast.error(`${bilan.erreurs.length} erreur(s) : ${bilan.erreurs.slice(0, 3).map(e => e.salarie).join(', ')}${bilan.erreurs.length > 3 ? '…' : ''}`);
          setModalOuvert(null);
          chargerDonnees();
          return;
        }
      }
      // Par paquets de 40 : une grosse entreprise (centaines de salariés) ne dépasse pas le délai d'une requête
      const TAILLE = 40;
      const total = { creees: 0, ignorees: 0, erreurs: [] };
      const idToast = lignes.length > TAILLE ? toast.loading(`Création des fiches : 0 / ${lignes.length}`) : null;
      if (lignes.length > TAILLE) setOperation({ type: 'CREATION', libelle: '🧾 Création des fiches de paie', etat: 'EN_COURS', cote_serveur: false, total: lignes.length, traitees: 0 });
      for (let i = 0; i < lignes.length; i += TAILLE) {
        const res = await fetch(`${API_URL}/api/rh/fiches-paie/masse`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify({
            entreprise_id: entreprise.id,
            mois: config.mois,
            annee: config.annee,
            date_paiement: config.date_paiement,
            mode_paiement: config.mode_paiement,
            fiches: lignes.slice(i, i + TAILLE)
          })
        });
        const data = await res.json();
        if (!data.success) {
          if (idToast) toast.dismiss(idToast);
          setOperation(null);
          throw new Error(`${data.message || 'Erreur création en masse.'}${i > 0 ? ` (${total.creees} fiche(s) déjà créée(s) : relance pour les autres, les fiches existantes sont ignorées)` : ''}`);
        }
        const r = data.resultats;
        total.creees += r.creees?.length || 0;
        total.ignorees += r.ignorees?.length || 0;
        total.erreurs.push(...(r.erreurs || []));
        if (idToast) toast.update(idToast, { render: `Création des fiches : ${Math.min(i + TAILLE, lignes.length)} / ${lignes.length}` });
        setOperation(op => op && { ...op, traitees: Math.min(i + TAILLE, lignes.length) });
      }
      setOperation(null);
      if (idToast) toast.dismiss(idToast);
      toast.success(`${total.creees} fiche(s) créée(s) !`);
      if (total.ignorees > 0) toast.info(`${total.ignorees} ignorée(s) (déjà existantes).`);
      if (total.erreurs.length > 0) toast.error(`${total.erreurs.length} erreur(s) : ${total.erreurs.slice(0, 3).map(e => e.salarie).join(', ')}${total.erreurs.length > 3 ? '…' : ''}`);
      setModalOuvert(null);
      chargerDonnees();
    } catch (err) {
      setOperation(null);
      toast.error(err.message || 'Erreur création en masse.');
    }
  }

  async function payerFichesSelectionnees(form, fichierJustificatif) {
  try {
    const fichesAPayer = ficheSelectionnee && !selection.includes(ficheSelectionnee.id)
      ? [ficheSelectionnee]
      : fiches.filter(f => selection.includes(f.id));

    let nb = 0;
    const erreurs = [];

    for (const fiche of fichesAPayer) {
      try {
        const res = await fetch(
          `${API_URL}/api/rh/fiches-paie/${fiche.id}/statut`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
              statut: 'PAYEE',
              sous_categorie_journal: form.type_paiement,
              date_paiement: form.date_paiement
            })
          }
        );
        const data = await res.json();
        if (!data.success) throw new Error(data.message);

        // Upload justificatif seulement pour fiche unique
        if (fichierJustificatif) {
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(fichierJustificatif);
          });

          await fetch(
            `${API_URL}/api/rh/fiches-paie/${fiche.id}/upload-justificatif`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${localStorage.getItem('token')}`
              },
              body: JSON.stringify({
                fichier_base64: base64,
                nom_fichier: fichierJustificatif.name,
                type_mime: fichierJustificatif.type
              })
            }
          );
        }

        nb++;
      } catch (err) {
        erreurs.push(`${fiche.matricule}: ${err.message}`);
      }
    }

    toast.success(`${nb} fiche(s) marquée(s) comme payée(s) !`);
    if (erreurs.length > 0) toast.error(`${erreurs.length} erreur(s).`);
    setModalPaiement(false);
    setFicheSelectionnee(null);
    setSelection([]);
    chargerDonnees();
  } catch (err) {
    toast.error('Erreur paiement.');
  }
}
  async function changerStatutFiche(fiche, statut) {
    if (statut === 'PAYEE') {
    // Ouvrir le modal questionnaire
    setFicheSelectionnee(fiche);
    setModalPaiement(true);
    return;
  }
  // Si ANNULEE, pas de questionnaire
    try {
      const res = await fetch(`${API_URL}/api/rh/fiches-paie/${fiche.id}/statut`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ statut: 'ANNULEE' })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      toast.success('Fiche annulée !');
      chargerDonnees();
    } catch (err) {
      toast.error('Erreur.');
    }
  }

  async function visualiserFiche(fiche) {
      // Fiche importée — pas de PDF disponible
      if (!fiche.pdf_url && fiche.statut === 'PAYEE') {
       toast.info('📄 PDF non disponible — cette fiche de paie a été importée et n\'est pas stockée sur la plateforme.');
       return;
    }
    // Onglet ouvert tout de suite (clic de l'utilisateur) : sinon le navigateur bloque le popup après l'attente du PDF
    const onglet = window.open('', '_blank');
    if (onglet) onglet.document.write('<p style="font-family:Arial;padding:20px">Chargement de la fiche de paie...</p>');
    try {
      const res = await fetch(
        `${API_URL}/api/rh/fiches-paie/${fiche.id}/pdf`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify({ entreprise_id: entreprise.id })
        }
      );
      if (!res.ok) { if (onglet) onglet.close(); toast.error('Erreur génération PDF.'); return; }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      if (onglet) onglet.location.href = url;
      else toast.warn('Autorise les popups pour ouvrir la fiche de paie.');
    } catch (err) {
      if (onglet) onglet.close();
      toast.error('Erreur visualisation.');
    }
  }

  async function telechargerSelection() {
    for (const id of selection) {
      const fiche = fiches.find(f => f.id === id);
      if (!fiche) continue;
      const res = await fetch(`${API_URL}/api/rh/fiches-paie/${id}/pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ entreprise_id: entreprise.id })
      });
      if (!res.ok) continue;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nomFichierFiche(fiche);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }
    setSelection([]);
    toast.success('Téléchargement terminé !');
  }

  async function imprimerSelection() {
    for (const id of selection) {
      const res = await fetch(`${API_URL}/api/rh/fiches-paie/${id}/pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ entreprise_id: entreprise.id })
      });
      if (!res.ok) continue;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = url;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        iframe.contentWindow.print();
        setTimeout(() => {
          document.body.removeChild(iframe);
          window.URL.revokeObjectURL(url);
        }, 1000);
      };
    }
    setSelection([]);
  }

  function exporterExcel() {
    const XLSX = require('xlsx');
    const donnees = fichesFiltrees.map(f => ({
      'Matricule': f.matricule,
      'Nom': f.nom_salarie,
      'Fonction': f.fonction || '',
      'Mois': f.mois,
      'Année': f.annee,
      'Date paiement': f.date_paiement || '',
      'Mode paiement': f.mode_paiement || '',
      'Salaire base': f.salaire_base || 0,
      'Jours travaillés': f.nb_jours_travailles || 0,
      'Congés': f.nb_jours_conge || 0,
      'Absences': f.nb_jours_absence || 0,
      'Abs. justifiées': f.nb_jours_absence_justifiee || 0,
      'Salaire brut': f.salaire_brut || 0,
      'CNAPS salarial': f.cnaps_salarial || 0,
      'OSTIE salarial': f.ostie_salarial || 0,
      'FMFP salarial': f.fmfp_salarial || 0,
      'CNAPS patronal': f.cnaps_patronal || 0,
      'OSTIE patronal': f.ostie_patronal || 0,
      'FMFP patronal': f.fmfp_patronal || 0,
      'Brut imposable': f.brut_imposable || 0,
      'IRSA': f.irsa_final || 0,
      'Salaire net': f.salaire_net || 0,
      'Statut': f.statut || ''
    }));
    const ws = XLSX.utils.json_to_sheet(donnees);
    formater2Decimales(ws);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Fiches de paie');
    XLSX.writeFile(wb, `FichesPaie_${filtreMois || 'tous'}_${filtreAnnee}.xlsx`);
    toast.success('Export Excel téléchargé !');
  }

  function couleurStatut(statut) {
    const c = {
      BROUILLON: { bg: '#f5f5f5', color: '#616161', label: '📝 Brouillon' },
      VALIDEE: { bg: '#e3f2fd', color: '#1565c0', label: '✅ Validée' },
      PAYEE: { bg: '#e8f5e9', color: '#2e7d32', label: '💰 Payée' },
      ANNULEE: { bg: '#ffebee', color: '#c62828', label: '❌ Annulée' }
    };
    return c[statut] || { bg: '#f5f5f5', color: '#666', label: statut };
  }

  const fichesFiltrees = fiches.filter(f => {
    const matchMois = !filtreMois || f.mois === filtreMois;
    const matchAnnee = !filtreAnnee || f.annee === filtreAnnee;
    const matchStatut = filtreStatut === 'TOUS' || f.statut === filtreStatut;
    const matchSalarie = !filtreSalarie || f.salarie_id === filtreSalarie;
    const q = recherche.trim().toLowerCase();
    const matchRecherche = !q || [f.matricule, f.nom_salarie, f.prenom_salarie, f.fonction]
      .some(v => String(v || '').toLowerCase().includes(q));
    return matchMois && matchAnnee && matchStatut && matchSalarie && matchRecherche;
  });
  const COLONNES_TRI = {
    'Matricule': f => String(f.matricule || ''),
    'Nom': f => String(f.nom_salarie || ''),
    'Fonction': f => String(f.fonction || ''),
    'Mois/Année': f => Number(f.annee || 0) * 100 + moisListe.indexOf(f.mois),
    'Sal. base': f => Number(f.salaire_base || 0),
    'Sal. net': f => Number(f.salaire_net || 0),
    'Statut': f => String(f.statut || '')
  };
  if (tri.cle && COLONNES_TRI[tri.cle]) {
    const val = COLONNES_TRI[tri.cle];
    const dir = tri.sens === 'asc' ? 1 : -1;
    fichesFiltrees.sort((x, y) => {
      const a = val(x), b = val(y);
      return (typeof a === 'number' ? a - b : String(a).localeCompare(String(b), 'fr', { numeric: true })) * dir;
    });
  }
  function changerTri(cle) {
    setTri(t => t.cle === cle ? { cle, sens: t.sens === 'asc' ? 'desc' : 'asc' } : { cle, sens: 'asc' });
  }

  const pg = usePagination(fichesFiltrees);
  if (loading) return <div style={{ textAlign: 'center', padding: '50px' }}>Chargement...</div>;

  return (
    <div>
      {modalOuvert === 'individuelle' && (
        <FormulaireUnique
          salaries={salaries}
          onSave={creerFicheUnique}
          onCancel={() => setModalOuvert(null)}
        />
      )}
      {modalOuvert === 'unique' && (
        <FormulaireUnique
          cadre
          salaries={salaries}
          onSave={creerFicheUnique}
          onCancel={() => setModalOuvert(null)}
        />
      )}
      {ficheEnEdition && (
        <FormulaireUnique
          salaries={salaries}
          ficheInitiale={ficheEnEdition}
          onSave={modifierFiche}
          onCancel={() => setFicheEnEdition(null)}
        />
      )}
      {modalOuvert === 'masse' && (
        <FormulaireMasse
          salaries={salaries}
          onSave={creerFichesMasse}
          onCancel={() => setModalOuvert(null)}
        />
      )}
      {modalPaiementMasse && (
        <ModalPaiementMasse
          fiches={fiches.filter(f => selection.includes(f.id) && f.statut === 'BROUILLON')}
          salaries={salaries}
          onSave={payerBrouillonsMasse}
          onCancel={() => setModalPaiementMasse(false)}
        />
      )}
      {operation && <BandeauOperation operation={operation} />}
      {modalPaiement && (
        <ModalPaiementFiche
          fiches={
            ficheSelectionnee && selection.length === 0
             ? [ficheSelectionnee]
             : fiches.filter(f => selection.includes(f.id))
          }
          onSave={payerFichesSelectionnees}
          onCancel={() => { setModalPaiement(false); setFicheSelectionnee(null); }}
        />
    )}
      {modalAjouterPJ && ficheSelectionnee && (
  <ModalAjouterPJFiche
    fiche={ficheSelectionnee}
    onClose={() => { setModalAjouterPJ(false); setFicheSelectionnee(null); }}
    onUpload={async (fichier) => {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(fichier);
      });
      await fetch(
        `${API_URL}/api/rh/fiches-paie/${ficheSelectionnee.id}/upload-justificatif`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify({
            fichier_base64: base64,
            nom_fichier: fichier.name,
            type_mime: fichier.type
          })
        }
      );
      toast.success('Justificatif ajouté !');
      setModalAjouterPJ(false);
      setFicheSelectionnee(null);
      chargerDonnees();
    }}
  />
)}

      {/* En-tête */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#004d5a' }}>📋 Fiches de paie</h2>
          <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
            {fiches.length} fiche(s) au total
          </p>
        </div>
        
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {selection.length > 0 && (
            <>
              <button style={{ ...styles.boutonSecondaire, color: '#1565c0', borderColor: '#1565c0' }}
                onClick={telechargerSelection}>
                📥 Télécharger ({selection.length})
              </button>
              <button style={{ ...styles.boutonSecondaire, color: '#e65100', borderColor: '#e65100' }}
                onClick={imprimerSelection}>
                🖨️ Imprimer ({selection.length})
              </button>
            </>
          )}
          {selection.length > 0 && (
            <>
              <button
                style={{ ...styles.boutonSecondaire, color: '#2e7d32', borderColor: '#2e7d32' }}
                onClick={() => setModalPaiement(true)}
            >
                ✅ Payer ({selection.length})
              </button>
              {/* boutons télécharger et imprimer existants */}
            </>
    )}
          {importExcelActif && (
            <>
              <button style={styles.boutonSecondaire}
                onClick={() => setSelection(fichesFiltrees.filter(f => f.statut === 'BROUILLON').map(f => f.id))}>
                ☑️ Tous les brouillons ({fichesFiltrees.filter(f => f.statut === 'BROUILLON').length})
              </button>
              {selection.some(id => fiches.find(f => f.id === id)?.statut === 'BROUILLON') && (
                <button style={{ ...styles.boutonSecondaire, color: '#2e7d32', borderColor: '#2e7d32', fontWeight: 'bold' }}
                  onClick={() => setModalPaiementMasse(true)}>
                  💰 Payer les brouillons ({selection.filter(id => fiches.find(f => f.id === id)?.statut === 'BROUILLON').length})
                </button>
              )}
            </>
          )}
          <button style={{ ...styles.boutonSecondaire, color: '#2e7d32', borderColor: '#2e7d32' }}
            onClick={exporterExcel}>📊 Excel</button>
          <button style={styles.boutonSecondaire}
            onClick={() => setModalOuvert('masse')}>
            📋 Fiches en masse
          </button>
          <button style={styles.boutonSecondaire}
            onClick={() => setModalOuvert('individuelle')}>
            + Fiche individuelle
          </button>
          <button style={styles.boutonPrimaire}
            onClick={() => setModalOuvert('unique')}>
            + Fiche cadre
          </button>
        </div>
      </div>

      {/* Filtres (même présentation que la liste des factures clients) */}
      <div style={styles.card}>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <label style={styles.label}>Rechercher</label>
            <input
              style={{ ...styles.input, width: '250px' }}
              placeholder="Matricule, nom du salarié..."
              value={recherche}
              onChange={e => setRecherche(e.target.value)}
            />
          </div>
          <div>
            <label style={styles.label}>Salarié</label>
            <select
              style={{ ...styles.input, width: '200px' }}
              value={filtreSalarie}
              onChange={e => setFiltreSalarie(e.target.value)}
            >
              <option value="">Tous les salariés</option>
              {salaries.map(sa => (
                <option key={sa.id} value={sa.id}>{sa.nom} {sa.prenom || ''}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={styles.label}>Mois</label>
            <select
              style={{ ...styles.input, width: '150px' }}
              value={filtreMois}
              onChange={e => setFiltreMois(e.target.value)}
            >
              <option value="">Tous les mois</option>
              {moisListe.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label style={styles.label}>Année</label>
            <input style={{ ...styles.input, width: '100px' }} type="number"
              value={filtreAnnee}
              onChange={e => setFiltreAnnee(Number(e.target.value))} />
          </div>
        </div>

        {/* Filtres statut */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '15px', flexWrap: 'wrap' }}>
          {['TOUS', 'BROUILLON', 'VALIDEE', 'PAYEE', 'ANNULEE'].map(st => {
            const info = couleurStatut(st);
            return (
              <button
                key={st}
                onClick={() => setFiltreStatut(st)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '20px',
                  border: 'none',
                  cursor: 'pointer',
                  background: filtreStatut === st ? '#004d5a' : '#e0e0e0',
                  color: filtreStatut === st ? 'white' : '#333',
                  fontSize: '12px',
                  fontWeight: 'bold'
                }}
              >
                {st === 'TOUS' ? 'Toutes' : info.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tableau */}
      <div style={styles.card}>
        {fichesFiltrees.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
            Aucune fiche de paie trouvée.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f5f5f5' }}>
                <th style={{ padding: '12px', width: '40px' }}>
                  <input type="checkbox"
                    checked={selection.length === fichesFiltrees.length && fichesFiltrees.length > 0}
                    onChange={() => {
                      if (selection.length === fichesFiltrees.length) setSelection([]);
                      else setSelection(fichesFiltrees.map(f => f.id));
                    }} />
                </th>
                {['Matricule', 'Nom', 'Fonction', 'Mois/Année', 'Sal. base', 'Sal. net', 'Statut', 'Actions'].map(h => (
                  <th key={h} onClick={COLONNES_TRI[h] ? () => changerTri(h) : undefined}
                    title={COLONNES_TRI[h] ? 'Trier par cette colonne' : undefined}
                    style={{ padding: '12px', textAlign: 'left', fontSize: '13px',
                    color: '#555', borderBottom: '2px solid #e0e0e0',
                    cursor: COLONNES_TRI[h] ? 'pointer' : 'default', userSelect: 'none', whiteSpace: 'nowrap' }}>
                    {h}{tri.cle === h ? (tri.sens === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pg.items.map((f, i) => {
                const statut = couleurStatut(f.statut);
                const estSelectionnee = selection.includes(f.id);
                return (
                  <tr key={f.id} style={{
                    background: estSelectionnee ? '#e3f2fd' : (i % 2 === 0 ? 'white' : '#fafafa'),
                    borderBottom: '1px solid #f0f0f0'
                  }}>
                    <td style={{ padding: '10px', textAlign: 'center' }}>
                      <input type="checkbox" checked={estSelectionnee}
                        onChange={() => setSelection(prev =>
                          prev.includes(f.id) ? prev.filter(id => id !== f.id) : [...prev, f.id]
                        )} />
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px', fontWeight: 'bold', color: '#004d5a' }}>
                      {f.matricule}
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px' }}>{f.nom_salarie}</td>
                    <td style={{ padding: '10px', fontSize: '13px', color: '#666' }}>
                      {f.fonction || '—'}
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px', color: '#666' }}>
                      {f.mois} {f.annee}
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px', fontWeight: 'bold' }}>
                      {Number(f.salaire_base || 0).toLocaleString('fr-FR')} Ar
                    </td>
                    <td style={{ padding: '10px', fontSize: '13px', fontWeight: 'bold', color: '#2e7d32' }}>
                      {Number(f.salaire_net || 0).toLocaleString('fr-FR')} Ar
                    </td>
                    <td style={{ padding: '10px' }}>
                      <span style={{ padding: '4px 10px', borderRadius: '20px', fontSize: '11px',
                        fontWeight: 'bold', background: statut.bg, color: statut.color }}>
                        {statut.label}
                      </span>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button style={{ ...styles.boutonSecondaire, padding: '4px 8px' }}
                          onClick={() => visualiserFiche(f)} title="Voir fiche">👁️</button>
                        {f.statut === 'BROUILLON' && (
                          <button style={{ ...styles.boutonSecondaire, padding: '4px 8px' }}
                            onClick={() => setFicheEnEdition(f)}
                            title="Modifier la fiche (brouillon)">✏️</button>
                        )}
                        {/* Voir justificatif existant */}
                        {f.justificatif_url && (
                          <a href={f.justificatif_url} target="_blank" rel="noreferrer"
                            style={{ ...styles.boutonSecondaire, padding: '4px 8px', textDecoration: 'none' }}
                            title="Voir justificatif">📎</a>
         )}

                        {/* Ajouter justificatif — toujours visible */}
                        <button
                          style={{ ...styles.boutonSecondaire, padding: '4px 8px' }}
                          onClick={() => { setFicheSelectionnee(f); setModalAjouterPJ(true); }}
                          title="Ajouter justificatif">
                         ➕📎
                        </button>  
                        {f.statut !== 'ANNULEE' && f.statut !== 'PAYEE' && (
                          <>
                            <button style={{ ...styles.boutonSecondaire, padding: '4px 8px',
                              color: '#2e7d32', borderColor: '#2e7d32' }}
                              onClick={() => changerStatutFiche(f, 'PAYEE')}
                              title="Marquer payée">✅</button>
                            <button style={{ ...styles.boutonDanger, padding: '4px 8px' }}
                              onClick={() => changerStatutFiche(f, 'ANNULEE')}
                              title="Annuler">❌</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
          <BarrePagination p={pg} />
      </div>
    </div>
  );
}