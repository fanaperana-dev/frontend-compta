import React from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { styles, fmt } from '../pages/EtatsCommuns';
import { categoriesDepenses } from '../pages/FacturesFournisseurs';
import { categoriesEtSousCategories } from '../utils/categoriesComptables';
import { totaux, partsParAnnee, libelleMois, NOMS_MOIS, r2 } from '../utils/repartitionFacture';

const categoriesCharges = Object.fromEntries(Object.entries(categoriesDepenses).filter(([c]) => /^6/.test(c)));
const categoriesProduits = Object.fromEntries(Object.entries(categoriesEtSousCategories).filter(([c]) => /^7/.test(c)));
const TYPES = { CLIENT: 'Client', FOURNISSEUR: 'Fournisseur', TIERS: 'Divers' };
const cle = (f) => `${f.source}:${f.id}`;
const petit = { ...styles.input, padding: '7px', fontSize: '13px' };
const th = { padding: '8px', textAlign: 'left', fontSize: '12px' };
const td = { padding: '8px', fontSize: '13px', borderBottom: '1px solid #f0f0f0', verticalAlign: 'top' };
const dateFr = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
const ligneVide = (montant = '') => ({ intitule: '', montant, categorie: '', sous_categorie: '', mois: [], affectation: 'ANNEE' });
const copier = (l) => ({ ...ligneVide(), ...l, mois: l.mois || [], affectation: l.affectation || 'ANNEE' });

/** Choix de plusieurs mois, sur plusieurs années. */
export function ChoixMois({ valeur, annee, onChange, verrouille }) {
  const [ouvert, setOuvert] = React.useState(false);
  const [vue, setVue] = React.useState(annee);
  const basculer = (m) => onChange(valeur.includes(m) ? valeur.filter((x) => x !== m) : [...valeur, m].sort());
  return (
    <div>
      <button type="button" disabled={verrouille} style={{ ...petit, cursor: 'pointer', background: 'white', textAlign: 'left' }} onClick={() => setOuvert((o) => !o)}>
        {valeur.length ? valeur.map(libelleMois).join(', ') : 'Aucun mois'} ▾
      </button>
      {ouvert && !verrouille && (
        <div style={{ border: '2px solid #e0e0e0', borderRadius: '8px', padding: '8px', marginTop: '4px', background: 'white', minWidth: '210px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <button type="button" style={styles.boutonPrimaire} disabled={vue <= annee - 1} onClick={() => setVue(vue - 1)}>◀</button>
            <b>{vue}</b>
            <button type="button" style={styles.boutonPrimaire} disabled={vue >= annee + 5} onClick={() => setVue(vue + 1)}>▶</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
            {NOMS_MOIS.map((nom, i) => {
              const m = `${vue}-${String(i + 1).padStart(2, '0')}`;
              const choisi = valeur.includes(m);
              return (
                <button type="button" key={m} onClick={() => basculer(m)}
                  style={{ ...styles.boutonPrimaire, background: choisi ? '#004d5a' : 'white', color: choisi ? 'white' : '#004d5a' }}>{nom}</button>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
            <button type="button" style={styles.boutonPrimaire} onClick={() => onChange([])}>Effacer</button>
            <button type="button" style={styles.boutonPrimaire} onClick={() => setOuvert(false)}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RepartitionFactures({ entrepriseId, annee }) {
  const [donnees, setDonnees] = React.useState({ factures: [], cloture: false });
  const [recherche, setRecherche] = React.useState('');
  const [choisie, setChoisie] = React.useState('');
  const [type, setType] = React.useState('');
  const [lignes, setLignes] = React.useState([]);
  const [enCours, setEnCours] = React.useState(false);

  const charger = React.useCallback(async () => {
    try {
      const res = await api.get(`/comptabilite/etats/repartitions/${entrepriseId}/${annee}`);
      setDonnees(res.data);
    } catch (e) { toast.error('Erreur chargement des factures.'); }
  }, [entrepriseId, annee]);
  React.useEffect(() => { setChoisie(''); setLignes([]); setDonnees({ factures: [], cloture: false }); charger(); }, [charger]);

  const facture = donnees.factures.find((f) => cle(f) === choisie);
  const produit = facture && facture.sens === 'PRODUIT';
  const categoriesListe = produit ? categoriesProduits : categoriesCharges;
  const mot = produit ? 'Produits' : 'Charges';
  const clos = donnees.cloture;
  const nom = (f) => `${TYPES[f.source]} · ${dateFr(f.date_facture)} · ${f.nom}${f.numero ? ' · ' + f.numero : ''} · ${fmt(f.montant)} Ar`;
  const filtre = recherche.trim().toLowerCase();
  const proposees = donnees.factures.filter((f) => cle(f) === choisie || ((!type || f.source === type) && (!filtre || nom(f).toLowerCase().includes(filtre))));
  const reparties = donnees.factures.filter((f) => f.repartition);

  function choisir(id) {
    const f = donnees.factures.find((x) => cle(x) === id);
    setChoisie(id);
    setLignes(f ? (f.repartition || f.lignes_proposees).map(copier) : []);
  }
  const maj = (i, champs) => setLignes((ls) => ls.map((l, k) => (k === i ? { ...l, ...champs } : l)));
  const t = facture ? totaux(lignes, annee, facture.montant_a_repartir) : null;
  const complet = lignes.length > 0 && lignes.every((l) => l.intitule.trim() && Number(l.montant) > 0 && l.categorie
    && (l.sous_categorie || !(categoriesListe[l.categorie] || []).length));

  async function appeler(action, succes) {
    setEnCours(true);
    try {
      await action();
      toast.success(succes);
      await charger();
    } catch (e) {
      toast.error((e.response && e.response.data && e.response.data.message) || 'Erreur.');
    } finally { setEnCours(false); }
  }
  const enregistrer = () => appeler(() => api.put(`/comptabilite/etats/repartitions/${facture.source}/${facture.id}`, { lignes: lignes.map((l) => ({ ...l, montant: Number(l.montant) })) }),
    'Répartition enregistrée. Les états financiers se mettent à jour dans quelques instants.');
  function supprimer(f) {
    if (!window.confirm(`Supprimer la répartition de la facture ${nom(f)} ? La facture elle-même n'est pas touchée.`)) return;
    appeler(async () => {
      await api.delete(`/comptabilite/etats/repartitions/${f.source}/${f.id}`);
      if (cle(f) === choisie) { setChoisie(''); setLignes([]); }
    }, 'Répartition supprimée.');
  }

  return (
    <>
      <div style={styles.card}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>Répartir une facture de {annee}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '150px minmax(160px, 1fr) 3fr', gap: '10px' }}>
          <select style={styles.input} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Toutes</option>
            <option value="CLIENT">Clients</option>
            <option value="FOURNISSEUR">Fournisseurs</option>
            <option value="TIERS">Divers</option>
          </select>
          <input style={styles.input} placeholder="Rechercher (nom, numéro, montant)" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
          <select style={styles.input} value={choisie} onChange={(e) => choisir(e.target.value)}>
            <option value="">Sélectionner une facture ({proposees.length})</option>
            {proposees.map((f) => <option key={cle(f)} value={cle(f)}>{f.repartition ? '✔ ' : ''}{nom(f)}</option>)}
          </select>
        </div>

        {facture && (
          <>
            <div style={{ fontSize: '13px', color: '#444', margin: '12px 0 8px' }}>
              Montant à répartir : <b>{fmt(facture.montant_a_repartir)} Ar</b>
              {r2(facture.montant) !== r2(facture.montant_a_repartir) && ` (facture de ${fmt(facture.montant)} Ar, hors TVA et immobilisations)`}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '980px' }}>
                <thead>
                  <tr style={{ background: '#004d5a', color: 'white' }}>
                    <th style={th}>Intitulé</th><th style={th}>Montant (Ar)</th><th style={th}>Catégorie</th><th style={th}>Sous-catégorie</th>
                    <th style={th}>Mois concernés</th><th style={th}>Résultat</th><th style={th}></th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l, i) => {
                    const sous = categoriesListe[l.categorie] || [];
                    // une valeur ancienne absente de la liste reste affichée
                    const cats = l.categorie && !categoriesListe[l.categorie] ? [l.categorie, ...Object.keys(categoriesListe)] : Object.keys(categoriesListe);
                    const sousListe = l.sous_categorie && !sous.includes(l.sous_categorie) ? [l.sous_categorie, ...sous] : sous;
                    return (
                      <tr key={i}>
                        <td style={td}><input style={petit} disabled={clos} maxLength={120} value={l.intitule} onChange={(e) => maj(i, { intitule: e.target.value })} /></td>
                        <td style={{ ...td, width: '120px' }}><input style={petit} disabled={clos} type="number" min="0" value={l.montant} onChange={(e) => maj(i, { montant: e.target.value })} /></td>
                        <td style={{ ...td, width: '180px' }}>
                          <select style={petit} disabled={clos} value={l.categorie} onChange={(e) => maj(i, { categorie: e.target.value, sous_categorie: '' })}>
                            <option value="">Sélectionner</option>
                            {cats.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </td>
                        <td style={{ ...td, width: '180px' }}>
                          <select style={petit} disabled={clos || !sousListe.length} value={l.sous_categorie} onChange={(e) => maj(i, { sous_categorie: e.target.value })}>
                            <option value="">{sousListe.length ? 'Sélectionner' : '—'}</option>
                            {sousListe.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td style={{ ...td, width: '210px' }}>
                          <ChoixMois valeur={l.mois} annee={annee} verrouille={clos} onChange={(mois) => maj(i, { mois })} />
                          {!l.mois.length && (
                            <select style={{ ...petit, marginTop: '4px' }} disabled={clos} value={l.affectation} onChange={(e) => maj(i, { affectation: e.target.value })}>
                              <option value="ANNEE">{produit ? 'Acquis' : 'Dépensé'} en {annee}</option>
                              <option value="REPORT">Solde restant, reporté sur {annee + 1}</option>
                            </select>
                          )}
                        </td>
                        <td style={{ ...td, whiteSpace: 'nowrap' }}>
                          {Number(l.montant) > 0 && Object.entries(partsParAnnee(l, annee)).map(([y, m]) => (
                            <div key={y} style={{ color: Number(y) === annee ? '#2e7d32' : '#e65100' }}>{y} : {fmt(m)}</div>
                          ))}
                        </td>
                        <td style={td}>{!clos && lignes.length > 1 && <button type="button" title="Retirer la ligne" style={{ ...styles.boutonPrimaire, color: '#c62828', borderColor: '#c62828' }} onClick={() => setLignes((ls) => ls.filter((_, k) => k !== i))}>✕</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', fontSize: '13px', margin: '12px 0' }}>
              <span style={{ color: '#2e7d32' }}>{mot} de {annee} : <b>{fmt(t.deN)} Ar</b></span>
              <span style={{ color: '#e65100' }}>Constaté d'avance (reporté) : <b>{fmt(t.reporte)} Ar</b></span>
              <span style={{ color: t.reste === 0 ? '#666' : '#c62828' }}>Reste à répartir : <b>{fmt(t.reste)} Ar</b></span>
            </div>
            {!clos && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" style={styles.boutonPrimaire} onClick={() => setLignes((ls) => [...ls, { ...ligneVide(t.reste > 0 ? t.reste : ''), categorie: ls.length ? ls[ls.length - 1].categorie : '', sous_categorie: ls.length ? ls[ls.length - 1].sous_categorie : '' }])}>+ Ajouter une ligne</button>
                <button type="button" disabled={enCours || t.reste !== 0 || !complet} onClick={enregistrer}
                  style={{ ...styles.boutonPrimaire, background: '#004d5a', color: 'white', opacity: enCours || t.reste !== 0 || !complet ? 0.5 : 1 }}>Enregistrer la répartition</button>
              </div>
            )}
          </>
        )}
      </div>

      {reparties.length > 0 && (
        <div style={{ ...styles.card, padding: '10px', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#004d5a', color: 'white' }}>
              <th style={th}>Factures réparties</th><th style={th}>Part {annee}</th><th style={th}>Reporté</th><th style={th}></th>
            </tr></thead>
            <tbody>
              {reparties.map((f) => {
                const s = totaux(f.repartition, annee, f.montant_a_repartir);
                return (
                  <tr key={cle(f)}>
                    <td style={td}>{nom(f)}{s.reste !== 0 && <div style={{ color: '#c62828' }}>⚠️ La facture a changé : ouvre-la et refais la répartition.</div>}</td>
                    <td style={td}>{fmt(s.deN)}</td><td style={td}>{fmt(s.reporte)}</td>
                    <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" style={styles.boutonPrimaire} onClick={() => choisir(cle(f))}>{clos ? 'Voir' : 'Modifier'}</button>{' '}
                      {!clos && <button type="button" disabled={enCours} style={{ ...styles.boutonPrimaire, color: '#c62828', borderColor: '#c62828' }} onClick={() => supprimer(f)}>Supprimer</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
