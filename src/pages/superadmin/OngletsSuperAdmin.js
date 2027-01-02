import React from 'react';

// Onglets en haut d'une page du superadmin : [[clé, libellé], ...]
export default function OngletsSuperAdmin({ onglets, actif, choisir }) {
  return (
    <div role="tablist" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', padding: '20px 24px 0' }}>
      {onglets.map(([cle, libelle]) => (
        <button key={cle} type="button" role="tab" aria-selected={actif === cle} onClick={() => choisir(cle)}
          style={{ background: actif === cle ? '#004d5a' : 'white', color: actif === cle ? 'white' : '#004d5a', border: '2px solid #004d5a', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}>
          {libelle}
        </button>
      ))}
    </div>
  );
}
