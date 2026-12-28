import { formater2Decimales } from '../utils/excel2Decimales';
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { immobilisationService } from '../services/api';
import * as XLSX from 'xlsx';
import useSoumission from '../hooks/useSoumission';
import { TYPES_BIEN, typeBien, devinerTypeBien, ajouterAnnees } from '../utils/dureesAmortissement';
import { usePagination, BarrePagination } from '../components/Pagination';

// Tous les montants affichés avec 2 décimales
const FMT2 = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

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
    width: '750px', maxHeight: '90vh', overflow: 'auto',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
  }
};

const comptesImmobilisations = {
  '20 - Immobilisations incorporelles': [
    '203 - Frais de développement immobilisés',
    '204 - Logiciels informatiques et assimilés',
    '205 - Concessions et droits similaires, brevets, licences, marques',
    '207 - Fonds commercial',
    '208 - Autres immobilisations incorporelles'
  ],
  '21 - Immobilisations corporelles': [
    '211 - Terrains',
    '212 - Agencements et aménagements de terrain',
    '213 - Constructions',
    '215 - Installations techniques',
    '218 - Autres immobilisations corporelles'
  ],
  '22 - Immobilisations mises en concession': [
    '221 - Terrains en concession',
    '222 - Agencements et aménagements de terrain en concession',
    '223 - Constructions en concession',
    '225 - Installations techniques en concession',
    '228 - Autres immobilisations corporelles en concession',
    '229 - Droits du concédant'
  ],
  '23 - Immobilisations en cours': [
    '232 - Immobilisations corporelles en cours',
    '237 - Immobilisations incorporelles en cours',
    '238 - Avances et acomptes versés sur commandes d\'immobilisations'
  ],
  '26 - Participations et créances rattachées à des participations': [
    '261 - Titres de participation',
    '262 - Autres formes de participations',
    '265 - Titres de participation évalués par équivalence',
    '266 - Créances rattachées à des participations groupe',
    '267 - Créances rattachées à des participations hors groupe',
    '268 - Créances rattachées à des sociétés en participation',
    '269 - Versements restant à effectuer sur titres de participation non libérés'
  ],
  '27 - Autres immobilisations financières': [
    '271 - Titres immobilisés autres que les titres immobilisés de l\'activité de portefeuille',
    '272 - Titres représentatifs de droit de créance',
    '273 - Titres immobilisés de l\'activité de portefeuille',
    '274 - Prêts',
    '275 - Dépôts et cautionnements versés',
    '276 - Autres créances immobilisées',
    '277 - Actions propres',
    '279 - Versements restant à effectuer sur titres immobilisés non libérés'
  ]
};

// Prochaine référence libre au format des existantes (IMM-033 après IMM-032)
export function prochaineReferenceImmobilisation(liste) {
  const numeros = (liste || []).map(i => /^IMM-(\d+)$/.exec(String(i.reference || ''))).filter(Boolean).map(m => Number(m[1]));
  return `IMM-${String((numeros.length ? Math.max(...numeros) : 0) + 1).padStart(3, '0')}`;
}

// `immo` : immobilisation à modifier. `initial` : valeurs de départ d'une NOUVELLE immobilisation (ex. reprises d'une facture fournisseur).
// `bandeau` : message affiché en haut du formulaire. `onSave` peut renvoyer false pour garder le formulaire ouvert (erreur).
export function FormulaireImmobilisation({ immo, initial, bandeau, onSave, onCancel }) {
  const src = immo || initial;
  const [form, setForm] = useState({
    reference: src?.reference || '',
    designation: src?.designation || '',
    categorie: src?.categorie || '',
    // categorie = la catégorie principale (ex: '20 - Immobilisations incorporelles')
    numero_compte: src?.numero_compte || '',
    // numero_compte = la sous-catégorie (ex: '203 - Frais de développement')
    date_acquisition: src?.date_acquisition || '',
    date_debut_amortissement: src?.date_debut_amortissement || '',
    date_fin_amortissement: src?.date_fin_amortissement || '',
    valeur_acquisition: src?.valeur_acquisition || 0,
    mode_amortissement: src?.mode_amortissement || 'LINEAIRE',
    fournisseur: src?.fournisseur || '',
    numero_facture: src?.numero_facture || '',
    localisation: src?.localisation || '',
    type_immobilisation_detail: src?.type_immobilisation_detail || ''
  });
  const [enCours, setEnCours] = useState(false);
  // Calcul automatique durée et taux
  const dureeJours = form.date_debut_amortissement && form.date_fin_amortissement
    ? Math.round((new Date(form.date_fin_amortissement) - new Date(form.date_debut_amortissement)) / (1000 * 60 * 60 * 24))
    : 0;
  const tauxJournalier = dureeJours > 0
    ? (Number(form.valeur_acquisition) / dureeJours).toFixed(4)
    : 0;



  return (
    <div style={styles.modal}>
      <div style={styles.modalContent}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          {immo ? '✏️ Modifier immobilisation' : '➕ Nouvelle immobilisation'}
        </h3>
        {bandeau && (
          <div style={{ background: '#e8f5e9', border: '1px solid #2e7d32', borderRadius: '8px', padding: '10px', marginBottom: '15px', fontSize: '13px', color: '#1b5e20' }}>
            {bandeau}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
          <div>
            <label style={styles.label}>Référence *</label>
            <input style={styles.input} value={form.reference}
              onChange={e => setForm({ ...form, reference: e.target.value })}
              disabled={!!immo} />
          </div>
          <div>
            <label style={styles.label}>Désignation *</label>
            <input style={styles.input} value={form.designation}
              onChange={e => setForm({ ...form, designation: e.target.value })} />
          </div>
          <div>
            
            <label style={styles.label}>Catégorie *</label>
            <select style={styles.input} value={form.categorie}
              onChange={e => setForm({
                ...form,
                categorie: e.target.value,
                numero_compte: '' // reset sous-catégorie
             })}>
             <option value="">Sélectionner une catégorie</option>
              {Object.keys(comptesImmobilisations).map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {form.categorie && comptesImmobilisations[form.categorie]?.length > 0 && (
            <div>
              <label style={styles.label}>Sous-catégorie *</label>
              <select style={styles.input} value={form.numero_compte}
                onChange={e => setForm({ ...form, numero_compte: e.target.value })}>
                <option value="">Sélectionner une sous-catégorie</option>
                {comptesImmobilisations[form.categorie].map(sc => (
                  <option key={sc} value={sc.split(' - ')[0]}>{sc}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label style={styles.label}>Date acquisition *</label>
            <input style={styles.input} type="date" value={form.date_acquisition}
              onChange={e => setForm({ ...form, date_acquisition: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Valeur acquisition (Ar) *</label>
            <input style={styles.input} type="number" value={form.valeur_acquisition}
              onChange={e => setForm({ ...form, valeur_acquisition: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Date début amortissement *</label>
            <input style={styles.input} type="date" value={form.date_debut_amortissement}
              onChange={e => {
                const debut = e.target.value;
                const t = typeBien(form.type_immobilisation_detail);
                // un type de bien est choisi et la fin n'est pas encore saisie : on la déduit de la durée proposée
                setForm({ ...form, date_debut_amortissement: debut, ...(t && !form.date_fin_amortissement ? { date_fin_amortissement: ajouterAnnees(debut, t.ans) } : {}) });
              }} />
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={styles.label}>Type de bien (durée d'amortissement proposée)</label>
            <select style={styles.input} value={typeBien(form.type_immobilisation_detail) ? form.type_immobilisation_detail : ''}
              onChange={e => {
                const t = typeBien(e.target.value);
                setForm({ ...form, type_immobilisation_detail: e.target.value,
                  ...(t && form.date_debut_amortissement ? { date_fin_amortissement: ajouterAnnees(form.date_debut_amortissement, t.ans) } : {}) });
              }}>
              <option value="">Autre bien : saisir la date de fin</option>
              {TYPES_BIEN.map(t => <option key={t.cle} value={t.cle}>{t.libelle} : {t.ans} ans</option>)}
            </select>
            {!typeBien(form.type_immobilisation_detail) && devinerTypeBien(form.designation) && (
              <div style={{ fontSize: '11px', color: '#1565c0', marginTop: '3px' }}>
                Type suggéré d'après la désignation : {typeBien(devinerTypeBien(form.designation)).libelle} ({typeBien(devinerTypeBien(form.designation)).ans} ans).
              </div>
            )}
            <div style={{ fontSize: '11px', color: '#666', marginTop: '3px' }}>La date de fin reste modifiable à la main.</div>
          </div>
          <div>
            <label style={styles.label}>Date fin amortissement *</label>
            <input style={styles.input} type="date" value={form.date_fin_amortissement}
              onChange={e => setForm({ ...form, date_fin_amortissement: e.target.value })} />
          </div>

          {/* Calcul automatique */}
          {dureeJours > 0 && (
            <div style={{ gridColumn: 'span 2', background: '#e3f2fd',
              borderRadius: '8px', padding: '12px' }}>
              <div style={{ display: 'flex', gap: '30px', fontSize: '13px' }}>
                <span><strong>Durée :</strong> {dureeJours} jours</span>
                <span><strong>Taux journalier :</strong> {Number(tauxJournalier).toLocaleString('fr-FR', FMT2)} Ar/jour</span>
              </div>
            </div>
          )}

          
          <div>
            <label style={styles.label}>Mode amortissement</label>
            <select style={styles.input} value={form.mode_amortissement}
              onChange={e => setForm({ ...form, mode_amortissement: e.target.value })}>
              <option value="LINEAIRE">Linéaire</option>
            </select>
          </div>
          <div>
            <label style={styles.label}>Fournisseur</label>
            <input style={styles.input} value={form.fournisseur}
              onChange={e => setForm({ ...form, fournisseur: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>N° facture</label>
            <input style={styles.input} value={form.numero_facture}
              onChange={e => setForm({ ...form, numero_facture: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Localisation</label>
            <input style={styles.input} value={form.localisation}
              onChange={e => setForm({ ...form, localisation: e.target.value })} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
            <button
             style={{ ...styles.boutonPrimaire, opacity: enCours ? 0.6 : 1 }}
             disabled={enCours}
             onClick={async () => {
              setEnCours(true);
              const reussi = await onSave(form);
              setEnCours(false);
              if (reussi !== false) onCancel();
             }}>

             {enCours ? '⏳...' : immo ? 'Modifier' : 'Créer'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ModalSortie({ immo, onSave, onCancel }) {
  const { enCours: envoiEnCours, soumettre } = useSoumission();
  const [form, setForm] = useState({
    date_cession: new Date().toISOString().split('T')[0],
    valeur_cession: 0,
    motif_sortie: ''
  });

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '450px' }}>
        <h3 style={{ color: '#c62828', marginTop: 0 }}>🔴 Sortie immobilisation</h3>
        <p style={{ color: '#666', fontSize: '13px' }}>
          <strong>{immo.designation}</strong>
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={styles.label}>Date de cession</label>
            <input style={styles.input} type="date" value={form.date_cession}
              onChange={e => setForm({ ...form, date_cession: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Valeur de cession (Ar)</label>
            <input style={styles.input} type="number" value={form.valeur_cession}
              onChange={e => setForm({ ...form, valeur_cession: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Motif de sortie</label>
            <input style={styles.input} value={form.motif_sortie}
              onChange={e => setForm({ ...form, motif_sortie: e.target.value })}
              placeholder="Vente, mise au rebut, vol..." />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
          <button style={{ ...styles.boutonDanger, opacity: envoiEnCours ? 0.6 : 1 }} onClick={() => soumettre(() => onSave(form))} disabled={envoiEnCours}>
            {envoiEnCours ? '⏳ Patientez...' : 'Confirmer la sortie'}
          </button>
        </div>
      </div>
    </div>
  );
}
function ModalDotation({ dotation, onSave, onCancel }) {
  const [form, setForm] = useState({
    acquisitions_exercice: dotation?.acquisitions_exercice || 0,
    cessions_exercice: dotation?.cessions_exercice || 0
  });
  const [enCours, setEnCours] = useState(false);

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '500px' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>
          ✏️ Modifier dotation {dotation?.annee}
        </h3>
        <p style={{ fontSize: '13px', color: '#666' }}>
          <strong>{dotation?.immobilisations?.designation}</strong>
        </p>

        <div style={{ background: '#e3f2fd', borderRadius: '8px',
          padding: '12px', marginBottom: '15px', fontSize: '12px', color: '#1565c0' }}>
          <strong>ℹ️ Explications :</strong><br/>
          <strong>Acquisitions exercice</strong> : Valeur des améliorations ou ajouts
          effectués sur ce bien pendant l'année {dotation?.annee}.<br/>
          Ex : Installation d'un équipement supplémentaire sur un véhicule.<br/><br/>
          <strong>Cessions exercice</strong> : Valeur d'une partie du bien vendue
          ou retirée pendant l'année {dotation?.annee}.<br/>
          Ex : Vente d'une machine faisant partie d'un groupe.
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={styles.label}>Acquisitions exercice (Ar)</label>
            <input style={styles.input} type="number"
              value={form.acquisitions_exercice}
              onChange={e => setForm({ ...form, acquisitions_exercice: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Cessions exercice (Ar)</label>
            <input style={styles.input} type="number"
              value={form.cessions_exercice}
              onChange={e => setForm({ ...form, cessions_exercice: e.target.value })} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel}>Annuler</button>
          <button
            style={{ ...styles.boutonPrimaire, opacity: enCours ? 0.6 : 1 }}
            disabled={enCours}
            onClick={async () => {
              setEnCours(true);
              await onSave(form);
              setEnCours(false);
            }}>
            {enCours ? '⏳ Enregistrement...' : '💾 Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  );
}
// jj/mm/aaaa (ou tiret si pas de date)
// Largeurs fixes partagées par tous les tableaux d'amortissement et la ligne Total général (alignement des colonnes)
const LARGEURS_AMORT = [15, 8, 7, 7, 6, 8, 6, 8, 8, 7, 8, 8, 4];
const stylesTableAmort = { width: '100%', minWidth: '1150px', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '12px' };
function ColGroupAmort() {
  return (
    <colgroup>
      {LARGEURS_AMORT.map((l, i) => <col key={i} style={{ width: `${l}%` }} />)}
    </colgroup>
  );
}

function formaterDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt) ? '—' : dt.toLocaleDateString('fr-FR');
}

export default function ImmobilisationsPage() {
  const { entreprise } = useAuth();
  const [onglet, setOnglet] = useState('liste');
  const [immobilisations, setImmobilisations] = useState([]);
  const [tableau, setTableau] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalOuvert, setModalOuvert] = useState(null);
  const [immoSelectionnee, setImmoSelectionnee] = useState(null);
  const [anneeTableau, setAnneeTableau] = useState(new Date().getFullYear());
  const [dotationSelectionnee, setDotationSelectionnee] = useState(null);
const [loadingTableau, setLoadingTableau] = useState(false);

  useEffect(() => { chargerDonnees(); }, []);
  useEffect(() => {
    if (onglet === 'tableau') chargerTableau();
  }, [onglet, anneeTableau]);

  async function chargerDonnees() {
    try {
      const res = await immobilisationService.getAll(entreprise.id);
      setImmobilisations(res.data.data || []);
    } catch (err) {
      toast.error('Erreur chargement immobilisations.');
    } finally {
      setLoading(false);
    }
  }

  async function chargerTableau() {
  setLoadingTableau(true);
  try {
    const res = await immobilisationService.getTableau(entreprise.id, anneeTableau);
    setTableau(res.data);
  } catch (err) {
    toast.error('Erreur chargement tableau.');
  } finally {
    setLoadingTableau(false);
  }
}
  async function modifierDotation(form) {
  try {
    await immobilisationService.modifierDotation(
      dotationSelectionnee.immobilisation_id,
      dotationSelectionnee.annee,
      form
    );
    toast.success('Dotation mise à jour !');
    setModalOuvert(null);
    setDotationSelectionnee(null);
    chargerTableau();
  } catch (err) {
    toast.error('Erreur mise à jour dotation.');
  }
}
  async function creer(form) {
    try {
      await immobilisationService.creer({ ...form, entreprise_id: entreprise.id });
      toast.success('Immobilisation créée !');
      chargerDonnees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur création.');
    }
  }

  async function modifier(form) {
    try {
      await immobilisationService.modifier(immoSelectionnee.id, form);
      toast.success('Immobilisation modifiée !');
      setModalOuvert(null);
      setImmoSelectionnee(null);
      chargerDonnees();
    } catch (err) {
      toast.error('Erreur modification.');
    }
  }

  async function sortie(form) {
    try {
      await immobilisationService.sortie(immoSelectionnee.id, form);
      toast.success('Immobilisation sortie !');
      setModalOuvert(null);
      setImmoSelectionnee(null);
      chargerDonnees();
    } catch (err) {
      toast.error('Erreur sortie.');
    }
  }

  function exporterExcel() {
    if (!tableau) return;

    const wb = XLSX.utils.book_new();

    function lignesTableau(liste, titre) {
      const rows = [];
      rows.push([titre]);
      rows.push([
        'Désignation', 'Val. Acquisition', 'Début amort.', 'Fin amort.', 'Cessions',
        'Valeur Brute', 'Amort. Antérieurs', 'Amort. Exercice',
        'Amort. Cumulé', 'Valeur Résiduelle'
      ]);
      liste.forEach(d => {
        rows.push([
          d.immobilisations?.designation,
          d.immobilisations?.valeur_acquisition,
          formaterDate(d.immobilisations?.date_debut_amortissement),
          formaterDate(d.immobilisations?.date_fin_amortissement),
          d.immobilisations?.cessions_exercice,
          d.valeur_brute,
          d.amortissement_anterieur,
          d.dotation_exercice,
          d.amortissement_cumule,
          d.valeur_nette_comptable
        ]);
      });
      return rows;
    }

    const data = [
      [`TABLEAU D'AMORTISSEMENT AU 31/12/${anneeTableau}`],
      [],
      ...lignesTableau(tableau.incorporelles.lignes, 'IMMOBILISATIONS INCORPORELLES'),
      ['TOTAL INCORPORELLES', tableau.incorporelles.total.valeur_acquisition,
        '', '', tableau.incorporelles.total.cessions,
        tableau.incorporelles.total.valeur_brute, tableau.incorporelles.total.amortissement_anterieur,
        tableau.incorporelles.total.dotation_exercice, tableau.incorporelles.total.amortissement_cumule,
        tableau.incorporelles.total.valeur_nette_comptable],
      [],
      ...lignesTableau(tableau.corporelles.lignes, 'IMMOBILISATIONS CORPORELLES'),
      ['TOTAL CORPORELLES', tableau.corporelles.total.valeur_acquisition,
        '', '', tableau.corporelles.total.cessions,
        tableau.corporelles.total.valeur_brute, tableau.corporelles.total.amortissement_anterieur,
        tableau.corporelles.total.dotation_exercice, tableau.corporelles.total.amortissement_cumule,
        tableau.corporelles.total.valeur_nette_comptable],
      [],
      ['TOTAL GÉNÉRAL', tableau.total_general.valeur_acquisition,
        '', '', tableau.total_general.cessions,
        tableau.total_general.valeur_brute, tableau.total_general.amortissement_anterieur,
        tableau.total_general.dotation_exercice, tableau.total_general.amortissement_cumule,
        tableau.total_general.valeur_nette_comptable]
    ];

    const ws = XLSX.utils.aoa_to_sheet(data);

    formater2Decimales(ws, { tout: true });
    ws['!cols'] = Array(10).fill({ wch: 20 });
    XLSX.utils.book_append_sheet(wb, ws, `Amortissement ${anneeTableau}`);
    XLSX.writeFile(wb, `Tableau_Amortissement_${anneeTableau}.xlsx`);
    toast.success('Export Excel généré !');
  }

  const pg = usePagination(immobilisations);
  if (loading) return <div style={{ textAlign: 'center', padding: '50px' }}>Chargement...</div>;

  // Immobilisations sorties durant N-1 et N-2 : fin d'amortissement (valeur de sortie 0) ou cession / vente
  // (date et valeur de sortie saisies). Tri par date de sortie, du plus récent au plus ancien.
  // N = année choisie (même sélecteur que le tableau d'amortissement). Celles qui se terminent en N restent dans le tableau d'amortissement.
  const anneeCourante = anneeTableau;
  const sorties = immobilisations
    .map(i => {
      const cede = i.actif === false && i.date_cession;
      return {
        id: i.id,
        designation: i.designation,
        reference: i.reference,
        date: cede ? i.date_cession : i.date_fin_amortissement,
        valeur: cede ? Number(i.valeur_cession || 0) : 0,
        motif: cede ? 'Cession / vente' : 'Fin d\'amortissement'
      };
    })
    .filter(x => {
      if (!x.date) return false;
      const a = new Date(x.date).getFullYear();
      return a === anneeCourante - 1 || a === anneeCourante - 2;
    })
    .sort((x, y) => new Date(y.date) - new Date(x.date));

  const incorporelles = immobilisations.filter(i => i.type_immobilisation === 'INCORPORELLE');
  const corporelles = immobilisations.filter(i => i.type_immobilisation === 'CORPORELLE');

  return (
    <div>
      {modalOuvert === 'creer' && (
        <FormulaireImmobilisation onSave={creer} onCancel={() => setModalOuvert(null)} />
      )}
      {modalOuvert === 'modifier' && immoSelectionnee && (
        <FormulaireImmobilisation
          immo={immoSelectionnee}
          onSave={modifier}
          onCancel={() => { setModalOuvert(null); setImmoSelectionnee(null); }}
        />
      )}
      {modalOuvert === 'dotation' && dotationSelectionnee && (
        <ModalDotation
          dotation={dotationSelectionnee}
          onSave={modifierDotation}
          onCancel={() => { setModalOuvert(null); setDotationSelectionnee(null); }}
        />
      )}
      {modalOuvert === 'sortie' && immoSelectionnee && (
        <ModalSortie
          immo={immoSelectionnee}
          onSave={sortie}
          onCancel={() => { setModalOuvert(null); setImmoSelectionnee(null); }}
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ margin: 0, color: '#004d5a' }}>🏗️ Immobilisations</h2>
        <button style={styles.boutonPrimaire} onClick={() => setModalOuvert('creer')}>
          + Nouvelle immobilisation
        </button>
      </div>

      {/* Indicateurs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '20px' }}>
        <div style={{ ...styles.card, marginBottom: 0, borderLeft: '4px solid #004d5a' }}>
          <div style={{ fontSize: '13px', color: '#666' }}>🏗️ Total immobilisations</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#004d5a' }}>
            {immobilisations.filter(i => i.actif).length}
          </div>
        </div>
        <div style={{ ...styles.card, marginBottom: 0, borderLeft: '4px solid #1565c0' }}>
          <div style={{ fontSize: '13px', color: '#666' }}>📄 Incorporelles</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#1565c0' }}>
            {incorporelles.filter(i => i.actif).length}
          </div>
        </div>
        <div style={{ ...styles.card, marginBottom: 0, borderLeft: '4px solid #2e7d32' }}>
          <div style={{ fontSize: '13px', color: '#666' }}>🔧 Corporelles</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#2e7d32' }}>
            {corporelles.filter(i => i.actif).length}
          </div>
        </div>
      </div>

      {/* Onglets */}
      <div style={{ display: 'flex', gap: '0', marginBottom: '20px', borderBottom: '2px solid #e0e0e0' }}>
        {[
          { key: 'liste', label: '📋 Liste' },
          { key: 'tableau', label: '📊 Tableau d\'amortissement' },
          { key: 'sorties', label: '📤 Sorties N-1 / N-2' }
        ].map(o => (
          <button key={o.key} onClick={() => setOnglet(o.key)}
            style={{
              padding: '10px 16px', border: 'none', cursor: 'pointer',
              borderBottom: onglet === o.key ? '3px solid #004d5a' : '3px solid transparent',
              background: 'transparent', color: onglet === o.key ? '#004d5a' : '#666',
              fontWeight: onglet === o.key ? 'bold' : 'normal', fontSize: '13px'
            }}>
            {o.label}
          </button>
        ))}
      </div>

      {/* Onglet Liste */}
      {onglet === 'liste' && (
        <div style={styles.card}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f5f5f5' }}>
                {['Réf.', 'Désignation', 'Type', 'Compte', 'Date acq.',
                  'Valeur acq.', 'Début amort.', 'Fin amort.',
                  'Durée (j)', 'Taux/jour', 'Statut', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '10px', textAlign: 'left',
                    fontSize: '12px', color: '#555', borderBottom: '2px solid #e0e0e0' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pg.items.map((immo, i) => (
                <tr key={immo.id} style={{
                  background: !immo.actif ? '#fafafa' : i % 2 === 0 ? 'white' : '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                  opacity: immo.actif ? 1 : 0.6
                }}>
                  <td style={{ padding: '10px', fontSize: '12px', fontWeight: 'bold' }}>
                    {immo.reference}
                  </td>
                  <td style={{ padding: '10px', fontSize: '13px' }}>{immo.designation}</td>
                  <td style={{ padding: '10px' }}>
                    <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '11px',
                      background: immo.type_immobilisation === 'INCORPORELLE' ? '#e3f2fd' : '#e8f5e9',
                      color: immo.type_immobilisation === 'INCORPORELLE' ? '#1565c0' : '#2e7d32' }}>
                      {immo.type_immobilisation}
                    </span>
                  </td>
                  <td style={{ padding: '10px', fontSize: '12px' }}>{immo.numero_compte}</td>
                  <td style={{ padding: '10px', fontSize: '12px' }}>
                    {new Date(immo.date_acquisition).toLocaleDateString('fr-FR')}
                  </td>
                  <td style={{ padding: '10px', fontSize: '12px', fontWeight: 'bold' }}>
                    {Number(immo.valeur_acquisition).toLocaleString('fr-FR', FMT2)} Ar
                  </td>
                  <td style={{ padding: '10px', fontSize: '12px' }}>
                    {new Date(immo.date_debut_amortissement).toLocaleDateString('fr-FR')}
                  </td>
                  <td style={{ padding: '10px', fontSize: '12px' }}>
                    {new Date(immo.date_fin_amortissement).toLocaleDateString('fr-FR')}
                  </td>
                  <td style={{ padding: '10px', fontSize: '12px' }}>{immo.duree_jours} j</td>
                  <td style={{ padding: '10px', fontSize: '12px' }}>
                    {Number(immo.taux_journalier).toLocaleString('fr-FR', FMT2)} Ar
                  </td>
                  <td style={{ padding: '10px' }}>
                    <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '11px',
                      background: immo.actif ? '#e8f5e9' : '#ffebee',
                      color: immo.actif ? '#2e7d32' : '#c62828' }}>
                      {immo.actif ? 'Actif' : 'Sorti'}
                    </span>
                  </td>
                  <td style={{ padding: '10px' }}>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button style={styles.boutonSecondaire}
                        onClick={() => { setImmoSelectionnee(immo); setModalOuvert('modifier'); }}>
                        ✏️
                      </button>
                      {immo.actif && (
                        <button style={styles.boutonDanger}
                          onClick={() => { setImmoSelectionnee(immo); setModalOuvert('sortie'); }}>
                          🔴
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <BarrePagination p={pg} />
        </div>
      )}

      {/* Onglet Tableau d'amortissement */}
      {onglet === 'tableau' && (
        <div>
          <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <label style={styles.label}>Année</label>
              <select style={{ ...styles.input, width: '150px' }}
                value={anneeTableau}
                onChange={e => setAnneeTableau(Number(e.target.value))}>
                {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i).map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <button style={{ ...styles.boutonSecondaire, marginTop: '22px' }}
              onClick={exporterExcel}>
              📥 Export Excel
            </button>
          </div>
           {loadingTableau ? (
             <div style={{ textAlign: 'center', padding: '50px', color: '#666' }}>
               ⏳ Chargement du tableau...
             </div> 
            
           ) : tableau && (
            <div style={styles.card}>
              <h3 style={{ color: '#004d5a', marginTop: 0 }}>
                Tableau d'amortissement au 31/12/{anneeTableau}
              </h3>

              <div style={{ overflowX: 'auto' }}>
              {/* Table helper */}
              {[
                { titre: 'IMMOBILISATIONS INCORPORELLES', lignes: tableau.incorporelles.lignes, total: tableau.incorporelles.total },
                { titre: 'IMMOBILISATIONS CORPORELLES', lignes: tableau.corporelles.lignes, total: tableau.corporelles.total },
                { titre: 'IMMOBILISATIONS EN COURS', lignes: tableau.en_cours?.lignes || [], total: tableau.en_cours?.total },
                { titre: 'IMMOBILISATIONS FINANCIÈRES', lignes: tableau.financieres?.lignes || [], total: tableau.financieres?.total }
              ].filter(s => s.lignes.length > 0).map(section => (
                <div key={section.titre} style={{ marginBottom: '30px' }}>
                  <h4 style={{ color: '#004d5a', marginBottom: '10px' }}>{section.titre}</h4>
                  <table style={stylesTableAmort}>
                    <ColGroupAmort />
                    <thead>
                      <tr style={{ background: '#004d5a', color: 'white' }}>
                        <th style={{ padding: '8px', textAlign: 'left' }}>Désignation</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Val. Acq.</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Début amort.</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Fin amort.</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Cessions</th>
                        <th style={{ padding: '8px', textAlign: 'right', background: '#003d47' }}>Val. Brute</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Durée (j)</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Taux/jour</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Amort. Ant.</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Amort. Exo.</th>
                        <th style={{ padding: '8px', textAlign: 'right', background: '#003d47' }}>Cumul</th>
                        <th style={{ padding: '8px', textAlign: 'right', background: '#2e7d32' }}>VNC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {section.lignes.map((d, i) => (
                        <tr key={d.id} style={{ background: i % 2 === 0 ? 'white' : '#fafafa',
                          borderBottom: '1px solid #e0e0e0' }}>
                          <td style={{ padding: '8px' }}>{d.immobilisations?.designation}</td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {Number(d.immobilisations?.valeur_acquisition).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {formaterDate(d.immobilisations?.date_debut_amortissement)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {formaterDate(d.immobilisations?.date_fin_amortissement)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {Number(d.immobilisations?.cessions_exercice || 0).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: 'bold' }}>
                            {Number(d.valeur_brute).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {d.immobilisations?.duree_jours} j
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {Number(d.immobilisations?.taux_journalier).toLocaleString('fr-FR', FMT2)} Ar
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {Number(d.amortissement_anterieur).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {Number(d.dotation_exercice).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: 'bold' }}>
                            {Number(d.amortissement_cumule).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: 'bold', color: '#2e7d32' }}>
                            {Number(d.valeur_nette_comptable).toLocaleString('fr-FR', FMT2)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            <button style={{ ...styles.boutonSecondaire, fontSize: '11px', padding: '2px 6px' }}
                              onClick={() => {
                                setDotationSelectionnee(d);
                                setModalOuvert('dotation');
                            }}>
                              ✏️
                            </button>

                          </td>
                        </tr>
                      ))}
                      {/* Ligne total */}
                      <tr style={{ background: '#e8f5e9', fontWeight: 'bold', borderTop: '2px solid #004d5a' }}>
                        <td style={{ padding: '8px' }}>TOTAL {section.titre}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {Number(section.total.valeur_acquisition).toLocaleString('fr-FR', FMT2)}
                        </td>
                        <td style={{ padding: '8px' }}></td>
                        <td style={{ padding: '8px' }}></td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {Number(section.total.cessions).toLocaleString('fr-FR', FMT2)}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {Number(section.total.valeur_brute).toLocaleString('fr-FR', FMT2)}
                        </td>
                        <td style={{ padding: '8px' }}></td>
                        <td style={{ padding: '8px' }}></td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {Number(section.total.amortissement_anterieur).toLocaleString('fr-FR', FMT2)}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {Number(section.total.dotation_exercice).toLocaleString('fr-FR', FMT2)}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {Number(section.total.amortissement_cumule).toLocaleString('fr-FR', FMT2)}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right', color: '#2e7d32' }}>
                          {Number(section.total.valeur_nette_comptable).toLocaleString('fr-FR', FMT2)}
                        </td>
                      <td style={{ padding: '8px' }}></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ))}

              {/* Total général : même grille de colonnes que les tableaux */}
              <table style={{ ...stylesTableAmort, background: '#004d5a', color: 'white', borderRadius: '8px', fontWeight: 'bold' }}>
                <ColGroupAmort />
                <tbody>
                  <tr>
                    <td style={{ padding: '12px 8px' }}>TOTAL GÉNÉRAL</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.valeur_acquisition).toLocaleString('fr-FR', FMT2)}</td>
                    <td></td>
                    <td></td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.cessions).toLocaleString('fr-FR', FMT2)}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.valeur_brute).toLocaleString('fr-FR', FMT2)}</td>
                    <td></td>
                    <td></td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.amortissement_anterieur).toLocaleString('fr-FR', FMT2)}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.dotation_exercice).toLocaleString('fr-FR', FMT2)}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.amortissement_cumule).toLocaleString('fr-FR', FMT2)}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>{Number(tableau.total_general.valeur_nette_comptable).toLocaleString('fr-FR', FMT2)}</td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Onglet Sorties N-1 / N-2 */}
      {onglet === 'sorties' && (
        <div style={styles.card}>
          <div style={{ marginBottom: '15px' }}>
            <label style={styles.label}>Année N</label>
            <select style={{ ...styles.input, width: '150px' }}
              value={anneeTableau}
              onChange={e => setAnneeTableau(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i).map(a => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <h3 style={{ margin: '0 0 5px 0', color: '#004d5a' }}>
            Immobilisations sorties en {anneeCourante - 1} et {anneeCourante - 2}
          </h3>
          <p style={{ margin: '0 0 15px 0', color: '#666', fontSize: '13px' }}>
            Fin d'amortissement (valeur de sortie 0) ou cession / vente, du plus récent au plus ancien. Celles qui se terminent en {anneeCourante} figurent dans le tableau d'amortissement {anneeCourante}, pas ici.
          </p>
          {sorties.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
              Aucune immobilisation sortie en {anneeCourante - 1} ou {anneeCourante - 2}.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f5f5f5' }}>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Désignation</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Motif</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>Date de sortie d'amortissement</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>Valeur de sortie</th>
                </tr>
              </thead>
              <tbody>
                {sorties.map((x, i) => (
                  <tr key={x.id} style={{ background: i % 2 === 0 ? 'white' : '#fafafa', borderBottom: '1px solid #e0e0e0' }}>
                    <td style={{ padding: '10px' }}>{x.designation}</td>
                    <td style={{ padding: '10px', color: '#666' }}>{x.motif}</td>
                    <td style={{ padding: '10px', textAlign: 'right', whiteSpace: 'nowrap' }}>{formaterDate(x.date)}</td>
                    <td style={{ padding: '10px', textAlign: 'right', fontWeight: 'bold' }}>
                      {Number(x.valeur).toLocaleString('fr-FR', FMT2)} Ar
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )};
