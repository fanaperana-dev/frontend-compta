import React from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { styles, fmt } from '../pages/EtatsCommuns';
import { categoriesDepenses } from '../pages/FacturesFournisseurs';
import { categoriesEtSousCategories } from '../utils/categoriesComptables';
import { partsParAnnee, libelleMois, r2 } from '../utils/repartitionFacture';
import { ChoixMois } from './RepartitionFactures';

const filtrer = (o, re) => Object.fromEntries(Object.entries(o).filter(([c]) => re.test(c)));
const codeDe = (t) => (String(t || '').match(/^\s*(\d{2,6})/) || [])[1] || '';

const CAS = {
  CAP: {
    titre: "Une dépense dont la facture n'est pas arrivée",
    exemple: 'Ex. électricité de décembre, honoraires du comptable.',
    categories: filtrer(categoriesDepenses, /^6/), mot: 'charges',
  },
  PAR: {
    titre: 'Un travail fait mais pas encore facturé',
    exemple: 'Ex. prestation terminée en décembre, facturée en janvier.',
    categories: filtrer(categoriesEtSousCategories, /^7/), mot: 'produits',
  },
};
const NOMS = { CCA: "Charge constatée d'avance", CAP: 'Charge à payer', PCA: "Produit constaté d'avance", PAR: 'Produit à recevoir' };
const formVide = (type = 'CAP') => ({ type, intitule: '', montant: '', categorie: '', sous_categorie: '', mois: [], id: null });

/** Catégorie et sous-catégorie d'un compte enregistré (pour le bouton Modifier). */
function categorieDuCompte(categories, compte) {
  for (const [c, sous] of Object.entries(categories)) {
    const s = sous.find((x) => codeDe(x) === compte);
    if (s) return { categorie: c, sous_categorie: s };
    if (codeDe(c) === compte) return { categorie: c, sous_categorie: '' };
  }
  return { categorie: '', sous_categorie: '' };
}

export default function SaisieSansFacture({ entrepriseId, annee, saisies, clos, recharger, candidates = [] }) {
  const [form, setForm] = React.useState(formVide());
  const [enCours, setEnCours] = React.useState(false);
  React.useEffect(() => { setForm(formVide()); }, [entrepriseId, annee]);

  const cas = CAS[form.type];
  const sous = cas.categories[form.categorie] || [];
  const compte = codeDe(form.sous_categorie) || (sous.length ? '' : codeDe(form.categorie));
  const total = Number(form.montant) || 0;
  const part = total > 0 ? r2(partsParAnnee({ montant: total, mois: form.mois }, annee)[annee] || 0) : 0;
  const complet = form.intitule.trim() && total > 0 && compte && part > 0;
  const maj = (champs) => setForm((f) => ({ ...f, ...champs }));

  const message = (e) => (e.response && e.response.data && e.response.data.message) || 'Erreur.';

  async function enregistrer() {
    setEnCours(true);
    try {
      await api.post('/comptabilite/etats/regularisations', {
        entreprise_id: entrepriseId, annee, type: form.type, libelle: form.intitule.trim(), compte,
        montant: part, detail: { montant_total: total, mois: form.mois },
      });
      // modification : l'ancienne ligne n'est retirée qu'une fois la nouvelle enregistrée
      if (form.id) await api.delete(`/comptabilite/etats/regularisations/${form.id}`);
      toast.success('Enregistré. Les états financiers se mettent à jour dans quelques instants.');
      setForm(formVide(form.type));
    } catch (e) { toast.error(message(e)); }
    await recharger();
    setEnCours(false);
  }

  function modifier(g) {
    const d = g.detail || {};
    setForm({ type: g.type, id: g.id, intitule: g.libelle || '', montant: String(d.montant_total || g.montant), mois: d.mois || [],
      ...categorieDuCompte(CAS[g.type].categories, g.compte) });
  }

  async function supprimer(g) {
    if (!window.confirm(`Supprimer « ${g.libelle || NOMS[g.type]} » (${fmt(g.montant)} Ar) ?`)) return;
    try {
      await api.delete(`/comptabilite/etats/regularisations/${g.id}`);
      toast.success('Supprimé.');
      if (form.id === g.id) setForm(formVide());
      await recharger();
    } catch (e) { toast.error(message(e)); }
  }

  // Rattache une charge à payer à la facture reçue (ou la détache) : la charge à payer est soldée à la date de la facture
  async function rattacher(g, factureId) {
    try {
      await api.post(`/comptabilite/etats/regularisations/${g.id}/facture`, { facture_id: factureId || null });
      toast.success(factureId ? 'Facture rattachée : la charge à payer est soldée par elle.' : 'Facture détachée.');
      await recharger();
    } catch (e) { toast.error(message(e)); }
  }

  const label = { fontSize: '12px', color: '#666', display: 'block', marginBottom: '4px' };
  return (
    <details style={{ ...styles.card, padding: '12px 16px' }}>
      <summary style={{ cursor: 'pointer', color: '#004d5a', fontWeight: 'bold', fontSize: '14px' }}>
        Pas encore de facture ? Saisir ici{saisies.length ? ` (${saisies.length})` : ''}
      </summary>

      {!clos && (
        <>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', margin: '12px 0' }}>
            {Object.entries(CAS).map(([type, c]) => (
              <button type="button" key={type} onClick={() => setForm(formVide(type))}
                style={{ ...styles.boutonPrimaire, flex: 1, minWidth: '230px', textAlign: 'left', padding: '10px 14px', fontSize: '13px',
                  background: form.type === type ? '#e0f2f1' : 'white', borderWidth: form.type === type ? '3px' : '2px' }}>
                <b>{c.titre}</b>
                <div style={{ fontSize: '12px', color: '#666' }}>{c.exemple}</div>
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', alignItems: 'start' }}>
            <div>
              <label style={label}>Intitulé</label>
              <input style={styles.input} maxLength={120} value={form.intitule} onChange={(e) => maj({ intitule: e.target.value })} />
            </div>
            <div>
              <label style={label}>Montant total prévu (Ar)</label>
              <input style={styles.input} type="number" min="0" value={form.montant} onChange={(e) => maj({ montant: e.target.value })} />
            </div>
            <div>
              <label style={label}>Catégorie</label>
              <select style={styles.input} value={form.categorie} onChange={(e) => maj({ categorie: e.target.value, sous_categorie: '' })}>
                <option value="">Sélectionner</option>
                {Object.keys(cas.categories).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label style={label}>Sous-catégorie</label>
              <select style={styles.input} disabled={!sous.length} value={form.sous_categorie} onChange={(e) => maj({ sous_categorie: e.target.value })}>
                <option value="">{sous.length ? 'Sélectionner' : '—'}</option>
                {sous.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label style={label}>Mois concernés (vide = tout sur {annee})</label>
              <ChoixMois valeur={form.mois} annee={annee} onChange={(mois) => maj({ mois })} />
            </div>
          </div>
          {total > 0 && (
            <div style={{ fontSize: '13px', margin: '10px 0', color: part > 0 ? '#2e7d32' : '#c62828' }}>
              {part > 0
                ? <>Ajouté aux {cas.mot} de {annee} : <b>{fmt(part)} Ar</b>{part !== total && ` (le reste, ${fmt(r2(total - part))} Ar, comptera à l'arrivée de la facture)`}</>
                : `Aucun des mois choisis n'est en ${annee} ou avant : rien à ajouter.`}
            </div>
          )}
          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <button type="button" disabled={enCours || !complet} onClick={enregistrer}
              style={{ ...styles.boutonPrimaire, background: '#004d5a', color: 'white', opacity: enCours || !complet ? 0.5 : 1 }}>
              {form.id ? 'Enregistrer la modification' : 'Enregistrer'}
            </button>
            {form.id && <button type="button" style={styles.boutonPrimaire} onClick={() => setForm(formVide(form.type))}>Annuler</button>}
          </div>
          <div style={{ fontSize: '12px', color: '#888', marginTop: '8px' }}>Quand la facture arrive, saisis-la normalement puis rattache-la à la charge à payer ci-dessous : seul l'écart avec ta prévision reste en charge. Sans rattachement, la charge à payer est annulée au 01/01.</div>
        </>
      )}

      {saisies.map((g) => (
        <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid #eee', padding: '10px 0', marginTop: '8px', fontSize: '13px' }}>
          <div>
            <b>{g.libelle || '—'}</b> · {fmt(g.montant)} Ar
            <div style={{ fontSize: '12px', color: '#666' }}>
              {NOMS[g.type] || g.type} · compte {g.compte}{g.detail && g.detail.mois && g.detail.mois.length ? ` · ${g.detail.mois.map(libelleMois).join(', ')}` : ''}
            </div>
            {g.type === 'CAP' && g.facture && (
              <div style={{ fontSize: '12px', color: '#2e7d32', marginTop: '4px' }}>
                ✅ Soldée par la facture {g.facture.numero || ''} du {String(g.facture.date).split('-').reverse().join('/')} ({fmt(g.facture.montant_ht)} Ar HT) :{' '}
                {Math.abs(g.ecart) < 0.01 ? 'aucun écart.' : <>écart de <b style={{ color: g.ecart > 0 ? '#c62828' : '#2e7d32' }}>{g.ecart > 0 ? '+' : ''}{fmt(g.ecart)} Ar</b> en charge{g.ecart < 0 ? ' (en moins)' : ''}.</>}
                {!clos && <>{' '}<button type="button" style={{ ...styles.boutonPrimaire, padding: '2px 8px', fontSize: '11px' }} onClick={() => rattacher(g, null)}>Détacher</button></>}
              </div>
            )}
            {g.type === 'CAP' && !g.facture && !clos && candidates.length > 0 && (
              <div style={{ marginTop: '4px' }}>
                <select style={{ ...styles.input, fontSize: '12px', maxWidth: '360px' }} value="" onChange={(e) => e.target.value && rattacher(g, e.target.value)}>
                  <option value="">La facture est arrivée ? La rattacher…</option>
                  {candidates.map((f) => <option key={f.id} value={f.id}>{f.fournisseur} – {f.numero || 'facture'} du {String(f.date).split('-').reverse().join('/')} ({fmt(f.montant_ht)} Ar HT)</option>)}
                </select>
              </div>
            )}
          </div>
          {!clos && (
            <div>
              {CAS[g.type] && <><button type="button" style={styles.boutonPrimaire} onClick={() => modifier(g)}>Modifier</button>{' '}</>}
              <button type="button" style={{ ...styles.boutonPrimaire, color: '#c62828', borderColor: '#c62828' }} onClick={() => supprimer(g)}>Supprimer</button>
            </div>
          )}
        </div>
      ))}
    </details>
  );
}
