import React, { useState, useMemo } from 'react';
import { toast } from 'react-toastify';
import { categoriesEtSousCategories } from '../utils/categoriesComptables';
import { BlocTotauxFacture, estVenteDeBiens, useArticlesStock, SelecteurArticleLigne } from '../pages/factureClientCommun';
import { arrondi2, ligneNet, blocVide, ligneVide, blocsVersLignes, problemesFactureClient } from '../utils/factureClient';
import AnneeConcernee from './AnneeConcernee';

const fr = (n) => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

// Catégories d'une facture client : uniquement les comptes de produits (classe 7)
const CATEGORIES_CLIENT = Object.fromEntries(Object.entries(categoriesEtSousCategories).filter(([c]) => /^\s*7/.test(c)));

/**
 * Nouvelle facture client « intelligente » : une facture peut avoir plusieurs catégories (comptes 7x), chacune avec ses lignes
 * (description, quantité, prix, remise). La TVA est calculée sur le total HT pour une entreprise assujettie ; les ventes de biens
 * (701, 702, 703, 707) peuvent sortir un article du stock.
 *
 * Props : clients, entreprise_id, noteDefaut, tva ({assujettie, taux}), styles, onSave(payload), onCancel()
 */
export default function FormulaireFactureClient({ clients, entreprise_id, noteDefaut, tva, styles, onSave, onCancel, apiUrl }) {
  const [enCours, setEnCours] = useState(false);
  const [tropPercu, setTropPercu] = useState(0);
  const [form, setForm] = useState({
    client_id: '', type_facture: 'UNIQUE', mois: '', annee_concernee: '', date_facture: new Date().toISOString().split('T')[0],
    delai_paiement: 30, note: noteDefaut || '', appliquer_is: false, blocs: [blocVide()]
  });
  const unBlocVendBiens = form.blocs.some((b) => estVenteDeBiens(b.sous_categorie));
  const articlesStock = useArticlesStock(entreprise_id, unBlocVendBiens);

  const total = useMemo(() => arrondi2(form.blocs.reduce((s, b) => s + b.lignes.reduce((t, l) => t + ligneNet(l), 0), 0)), [form.blocs]);
  const liste = problemesFactureClient(form, CATEGORIES_CLIENT);

  const maj = (patch) => setForm((f) => ({ ...f, ...patch }));
  const majBloc = (i, patch) => setForm((f) => ({ ...f, blocs: f.blocs.map((b, k) => (k === i ? { ...b, ...patch } : b)) }));
  const majLigne = (i, j, patch) => setForm((f) => ({
    ...f, blocs: f.blocs.map((b, k) => (k !== i ? b : { ...b, lignes: b.lignes.map((l, m) => (m === j ? { ...l, ...patch } : l)) }))
  }));

  async function changerClient(e) {
    const id = e.target.value;
    const client = clients.find((c) => c.id === id);
    maj({ client_id: id, delai_paiement: client?.delai_paiement || 30 });
    setTropPercu(0);
    if (!id) return;
    try {
      const res = await fetch(`${apiUrl}/api/paiements/credit/${entreprise_id}/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      const data = await res.json();
      setTropPercu(data.credit || 0);
    } catch (err) { setTropPercu(0); }
  }

  // Choix d'un article du stock : la désignation se remplit si elle est vide, le prix de vente par défaut est proposé s'il n'a pas été saisi
  function choisirArticle(i, j, article) {
    const l = form.blocs[i].lignes[j];
    const ancien = articlesStock.find((a) => a.id === l.article_id);
    const prixActuel = Number(l.prix_unitaire) || 0;
    const proposer = article && Number(article.prix_vente_defaut) > 0 && (prixActuel === 0 || (ancien && prixActuel === Number(ancien.prix_vente_defaut)));
    majLigne(i, j, {
      article_id: article ? article.id : null,
      ...(article && !String(l.description || '').trim() ? { description: article.designation } : {}),
      ...(proposer ? { prix_unitaire: Number(article.prix_vente_defaut) } : {})
    });
  }

  async function enregistrer() {
    if (liste.length) { toast.error(liste[0]); return; }
    setEnCours(true);
    const lignes = blocsVersLignes(form.blocs);
    const premier = form.blocs.find((b) => b.categorie) || form.blocs[0];
    await onSave({
      entreprise_id, client_id: form.client_id, type_facture: form.type_facture, mois: form.mois, annee_concernee: form.annee_concernee,
      date_facture: form.date_facture, delai_paiement: form.delai_paiement, note: form.note, appliquer_is: form.appliquer_is,
      categorie: premier.categorie, sous_categorie: premier.sous_categorie, lignes
    });
    setEnCours(false);
  }

  const th = { textAlign: 'left', fontSize: '11px', color: '#666', padding: '2px 4px' };
  const petit = { ...styles.input, padding: '7px', fontSize: '13px' };
  const ht = tva?.assujettie;

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, width: '960px', maxWidth: '96vw' }}>
        <h3 style={{ color: '#004d5a', marginTop: 0 }}>🧾 Nouvelle facture</h3>
        <p style={{ fontSize: '12px', color: '#666', marginTop: '-8px' }}>
          Une facture peut avoir plusieurs catégories de produits (comptes 70 à 78) : ajoute un bloc par catégorie, avec ses lignes.
          {ht && <> Les prix sont saisis <strong>hors taxes</strong> : la TVA de {fr(tva.taux)} % est calculée sur le total.</>}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr', gap: '12px' }}>
          <div>
            <label style={styles.label}>Client *</label>
            <select style={styles.input} value={form.client_id} onChange={changerClient}>
              <option value="">Sélectionner un client</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.nom} {c.societe ? `(${c.societe})` : ''}{c.actif === 'NON' ? ' — inactif' : ''}</option>)}
            </select>
          </div>
          <div>
            <label style={styles.label}>Type facture</label>
            <select style={styles.input} value={form.type_facture} onChange={(e) => maj({ type_facture: e.target.value })}>
              <option value="UNIQUE">Unique</option>
              <option value="MENSUELLE">Mensuelle</option>
            </select>
          </div>
          <div>
            <label style={styles.label}>Mois</label>
            <select style={styles.input} value={form.mois} onChange={(e) => maj({ mois: e.target.value })}>
              <option value="">Sélectionner</option>
              {MOIS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <AnneeConcernee dateFacture={form.date_facture} value={form.annee_concernee} styles={styles}
            onChange={(a) => maj({ annee_concernee: a })} />
          <div>
            <label style={styles.label}>Date facture</label>
            <input style={styles.input} type="date" value={form.date_facture} onChange={(e) => maj({ date_facture: e.target.value })} />
          </div>
          <div>
            <label style={styles.label}>Délai (jours)</label>
            <input style={styles.input} type="number" min="0" value={form.delai_paiement} onChange={(e) => maj({ delai_paiement: Number(e.target.value) })} />
          </div>
        </div>

        {form.blocs.map((b, i) => {
          const sous = CATEGORIES_CLIENT[b.categorie] || [];
          const biens = estVenteDeBiens(b.sous_categorie);
          const totalBloc = arrondi2(b.lignes.reduce((s, l) => s + ligneNet(l), 0));
          return (
            <div key={i} style={{ border: '2px solid #e0e0e0', borderRadius: '10px', padding: '12px', marginTop: '14px', background: '#fafcfc' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '220px' }}>
                  <label style={styles.label}>Catégorie {i + 1} *</label>
                  <select style={styles.input} value={b.categorie} onChange={(e) => majBloc(i, { categorie: e.target.value, sous_categorie: '' })}>
                    <option value="">Sélectionner une catégorie</option>
                    {Object.keys(CATEGORIES_CLIENT).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                {sous.length > 0 && (
                  <div style={{ flex: 1, minWidth: '220px' }}>
                    <label style={styles.label}>Sous-catégorie *</label>
                    <select style={styles.input} value={b.sous_categorie} onChange={(e) => majBloc(i, { sous_categorie: e.target.value })}>
                      <option value="">Sélectionner</option>
                      {sous.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                )}
                {form.blocs.length > 1 && (
                  <button type="button" style={styles.boutonDanger} onClick={() => setForm((f) => ({ ...f, blocs: f.blocs.filter((_, k) => k !== i) }))}>Retirer</button>
                )}
              </div>
              {biens && <div style={{ fontSize: '11px', color: '#2e7d32', marginTop: '6px' }}>📦 Vente de biens : tu peux choisir pour chaque ligne l'article du stock qui sort.</div>}

              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '8px' }}>
                <thead>
                  <tr>
                    <th style={th}>Description</th><th style={{ ...th, width: '70px' }}>Qté</th>
                    <th style={{ ...th, width: '120px' }}>{ht ? 'Prix unitaire HT' : 'Prix unitaire'}</th>
                    <th style={{ ...th, width: '70px' }}>Remise %</th><th style={{ ...th, width: '110px', textAlign: 'right' }}>{ht ? 'Total HT' : 'Total'}</th>
                    <th style={{ width: '30px' }} />
                  </tr>
                </thead>
                <tbody>
                  {b.lignes.map((l, j) => (
                    <tr key={j}>
                      <td style={{ padding: '3px' }}>
                        <input style={petit} value={l.description} placeholder="Description" onChange={(e) => majLigne(i, j, { description: e.target.value })} />
                        {biens && <SelecteurArticleLigne ligne={l} articles={articlesStock} onChoisir={(a) => choisirArticle(i, j, a)} />}
                      </td>
                      <td style={{ padding: '3px' }}><input style={petit} type="number" min="0" step="any" value={l.quantite} onChange={(e) => majLigne(i, j, { quantite: e.target.value })} /></td>
                      <td style={{ padding: '3px' }}><input style={petit} type="number" min="0" step="any" value={l.prix_unitaire} onChange={(e) => majLigne(i, j, { prix_unitaire: e.target.value })} /></td>
                      <td style={{ padding: '3px' }}><input style={petit} type="number" min="0" max="100" step="any" value={l.remise_pourcent} onChange={(e) => majLigne(i, j, { remise_pourcent: e.target.value })} /></td>
                      <td style={{ padding: '3px', textAlign: 'right', fontWeight: 'bold', fontSize: '13px' }}>{fr(ligneNet(l))} Ar</td>
                      <td style={{ padding: '3px' }}>
                        {b.lignes.length > 1 && (
                          <button type="button" title="Retirer la ligne" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#c62828', fontSize: '16px' }}
                            onClick={() => majBloc(i, { lignes: b.lignes.filter((_, m) => m !== j) })}>✕</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                <button type="button" style={styles.boutonSecondaire} onClick={() => majBloc(i, { lignes: [...b.lignes, ligneVide()] })}>+ Ajouter une ligne</button>
                <span style={{ fontSize: '13px' }}>Total de cette catégorie : <strong>{fr(totalBloc)} Ar</strong></span>
              </div>
            </div>
          );
        })}
        <div style={{ marginTop: '10px' }}>
          <button type="button" style={styles.boutonSecondaire} onClick={() => setForm((f) => ({ ...f, blocs: [...f.blocs, blocVide()] }))}>+ Ajouter une autre catégorie</button>
        </div>

        <BlocTotauxFacture total={total} tva={tva} appliquerIs={form.appliquer_is} setAppliquerIs={(v) => maj({ appliquer_is: v })} />

        <div style={{ margin: '14px 0' }}>
          <label style={styles.label}>📝 Note (affichée sur la facture — laisse vide pour ne pas l'afficher)</label>
          <textarea style={{ ...styles.input, height: '60px', resize: 'vertical' }} value={form.note} onChange={(e) => maj({ note: e.target.value })} />
        </div>

        {tropPercu > 0 && (
          <div style={{ background: '#e8f5e9', border: '1px solid #2e7d32', borderRadius: '8px', padding: '12px', marginBottom: '12px', fontSize: '13px', color: '#2e7d32' }}>
            ℹ️ Ce client a un crédit de <strong>{fr(tropPercu)} Ar</strong> qui sera automatiquement déduit de cette facture.
          </div>
        )}
        {liste.length > 0 && (
          <ul style={{ fontSize: '12px', color: '#c62828', margin: '0 0 10px', paddingLeft: '18px' }}>
            {liste.slice(0, 5).map((m, k) => <li key={k}>{m}</li>)}
            {liste.length > 5 && <li>… et {liste.length - 5} autre(s)</li>}
          </ul>
        )}
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button style={styles.boutonSecondaire} onClick={onCancel} disabled={enCours}>Annuler</button>
          <button style={{ ...styles.boutonPrimaire, opacity: enCours || liste.length ? 0.5 : 1 }} disabled={enCours || liste.length > 0} onClick={enregistrer}>
            {enCours ? '⏳ Création en cours...' : 'Créer la facture'}
          </button>
        </div>
      </div>
    </div>
  );
}
