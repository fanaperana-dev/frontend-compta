import React, { useState, useEffect } from 'react';
import { stockService } from '../services/api';

// Totaux d'une facture en cours de saisie : entreprise assujettie à la TVA → HT / TVA / TTC ;
// sinon le montant à payer directement, avec la mention « non assujettie ».
export function BlocTotauxFacture({ total, tva, appliquerIs, setAppliquerIs, unite = 'Ar' }) {
  const fr = n => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const ligne = { display: 'flex', justifyContent: 'flex-end', gap: '30px' };
  if (tva?.assujettie) {
    const ht = Number(total) || 0;
    const montantTva = Math.round(ht * (Number(tva.taux) || 0)) / 100;
    return (
      <div style={{ textAlign: 'right', marginTop: '10px', color: '#004d5a' }}>
        <div style={ligne}><span>TOTAL HT</span><strong>{fr(ht)} {unite}</strong></div>
        <div style={ligne}><span>TVA ({fr(tva.taux)} %)</span><strong>{fr(montantTva)} {unite}</strong></div>
        <div style={{ ...ligne, fontSize: '16px', fontWeight: 'bold', borderTop: '2px solid #004d5a', marginTop: '4px', paddingTop: '4px' }}>
          <span>TOTAL TTC</span><span>{fr(ht + montantTva)} {unite}</span>
        </div>
        <div style={{ fontSize: '11px', color: '#888' }}>Les prix saisis sont hors taxes (HT).</div>
      </div>
    );
  }
  // Entreprise non assujettie : ligne IS (5 %) en option, affichée sur le PDF à titre d'information.
  // Elle ne change rien au calcul : le montant à payer reste le total.
  const totalPrestation = Number(total) || 0;
  const montantIs = Math.round(totalPrestation * 5) / 100;
  return (
    <div style={{ textAlign: 'right', marginTop: '10px', color: '#004d5a' }}>
      {setAppliquerIs && (
        <div style={{ marginBottom: '6px' }}>
          <button type="button" onClick={() => setAppliquerIs(!appliquerIs)}
            style={{ background: 'none', border: 'none', color: appliquerIs ? '#c62828' : '#0097a7', cursor: 'pointer', fontSize: '12px', textDecoration: 'underline', padding: 0 }}>
            {appliquerIs ? "Ne pas afficher la ligne IS" : 'Afficher la ligne IS (5 %)'}
          </button>
        </div>
      )}
      {appliquerIs && (
        <div style={{ ...ligne, color: '#666' }}><span>IS (5 %) — à titre d'information</span><span>{fr(montantIs)} {unite}</span></div>
      )}
      <div style={{ fontSize: '16px', fontWeight: 'bold' }}>MONTANT À PAYER : {fr(totalPrestation)} {unite}</div>
      <div style={{ fontSize: '11px', color: '#888' }}>Entreprise non assujettie à la TVA</div>
    </div>
  );
}

// Ventes de biens (701 produits finis, 702 intermédiaires, 703 résiduels, 707 marchandises) : les lignes peuvent sortir un article du stock
export const estVenteDeBiens = (sousCategorie) => /^\s*(701|702|703|707)\b/.test(String(sousCategorie || ''));

// Articles actifs du stock, chargés seulement pour une vente de biens
export function useArticlesStock(entreprise_id, actif) {
  const [articles, setArticles] = useState([]);
  useEffect(() => {
    if (!actif || !entreprise_id) return undefined;
    let annule = false;
    stockService.getArticles(entreprise_id)
      .then(res => { if (!annule) setArticles((res.data?.data || []).filter(a => a.actif !== false)); })
      .catch(() => { if (!annule) setArticles([]); });
    return () => { annule = true; };
  }, [entreprise_id, actif]);
  return articles;
}

// Choix de l'article du stock pour une ligne. Le prix de vente reste celui saisi sur la facture (indépendant du stock).
export function SelecteurArticleLigne({ ligne, articles, onChoisir }) {
  const article = articles.find(a => a.id === ligne.article_id);
  const qte = Number(ligne.quantite) || 0;
  const insuffisant = article && qte > Number(article.stock_actuel);
  return (
    <div style={{ marginTop: '4px' }}>
      <select value={ligne.article_id || ''} onChange={e => onChoisir(articles.find(a => a.id === e.target.value) || null)}
        style={{ width: '100%', padding: '4px', fontSize: '12px', borderRadius: '4px', border: '1px solid #ccc' }}>
        <option value="">— Aucun article du stock (pas de sortie de stock) —</option>
        {articles.map(a => (
          <option key={a.id} value={a.id}>{a.designation} (stock : {Number(a.stock_actuel).toLocaleString('fr-FR')} {a.unite || ''})</option>
        ))}
      </select>
      {article && (
        <div style={{ fontSize: '11px', color: insuffisant ? '#c62828' : '#2e7d32', marginTop: '2px' }}>
          {insuffisant
            ? `Stock insuffisant : ${Number(article.stock_actuel).toLocaleString('fr-FR')} ${article.unite || ''} disponible(s)`
            : `Sortira du stock : ${qte.toLocaleString('fr-FR')} ${article.unite || ''}`}
        </div>
      )}
    </div>
  );
}
