import React, { useState, useEffect } from 'react';

// Affichage par pages d'une longue liste (le tri et les filtres restent faits avant, sur toute la liste).
export function usePagination(liste, parPage = 50) {
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(parPage);
  const nb = (liste || []).length;
  const total = Math.max(1, Math.ceil(nb / taille));
  const pageEff = Math.min(page, total);
  // Un filtre qui change le nombre de lignes ramène à la première page
  useEffect(() => { setPage(1); }, [nb, taille]);
  const items = (liste || []).slice((pageEff - 1) * taille, pageEff * taille);
  return { items, page: pageEff, setPage, total, nb, taille, setTaille };
}

export function BarrePagination({ p }) {
  if (!p || p.nb <= 20) return null; // rien à paginer pour une petite liste
  const debut = (p.page - 1) * p.taille + 1;
  const fin = Math.min(p.nb, p.page * p.taille);
  const bouton = (actif, desactive) => ({
    padding: '6px 12px', borderRadius: '6px', border: 'none', cursor: desactive ? 'default' : 'pointer',
    background: actif ? '#004d5a' : '#e0e0e0', color: actif ? 'white' : '#333', fontWeight: 'bold', fontSize: '13px',
    opacity: desactive ? 0.5 : 1
  });
  const pages = Array.from({ length: p.total }, (_, i) => i + 1)
    .filter(n => n === 1 || n === p.total || Math.abs(n - p.page) <= 2);
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', margin: '16px 0', flexWrap: 'wrap' }}>
      <span style={{ fontSize: '13px', color: '#666' }}>{debut}–{fin} sur {p.nb}</span>
      <button style={bouton(false, p.page === 1)} disabled={p.page === 1} onClick={() => p.setPage(p.page - 1)}>← Précédent</button>
      {pages.map((n, i) => (
        <React.Fragment key={n}>
          {i > 0 && pages[i - 1] !== n - 1 && <span style={{ color: '#666' }}>...</span>}
          <button style={bouton(p.page === n, false)} onClick={() => p.setPage(n)}>{n}</button>
        </React.Fragment>
      ))}
      <button style={bouton(false, p.page === p.total)} disabled={p.page === p.total} onClick={() => p.setPage(p.page + 1)}>Suivant →</button>
      <select value={p.taille} onChange={e => p.setTaille(Number(e.target.value))} style={{ padding: '5px', borderRadius: '6px', border: '1px solid #ccc' }}>
        {[20, 50, 100, 200].map(n => <option key={n} value={n}>{n} par page</option>)}
      </select>
    </div>
  );
}
