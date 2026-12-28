import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ArivotekIcon from './ArivotekIcon';

export const menuItems = [
  { path: '/dashboard', icon: '📈', label: 'Dashboard', module: 'dashboard' },
  { path: '/clients', icon: '🧑‍💼', label: 'Clients', module: 'factures' },
  { path: '/fournisseurs', icon: '🏢', label: 'Fournisseurs', module: 'fournisseurs' },
  { path: '/paiements', icon: '💵', label: 'Divers', module: 'factures' },
  { path: '/rh', icon: '🧑‍🤝‍🧑', label: 'Ressources Humaines', module: 'rh' },
  { path: '/stocks', icon: '📦', label: 'Stocks', module: 'stocks' },
  { path: '/production', icon: '🏭', label: 'Production', module: 'production' },
  { path: '/immobilisations', icon: '🏗️', label: 'Immobilisations', module: 'immobilisations' },
  { path: '/comptabilite/compte-courant', icon: '🤝', label: 'Compte courant associés', module: 'comptabilite' },
  { path: '/devises', icon: '€$', label: 'Devises', module: 'devises' },
  { path: '/journal', icon: '🔢', label: 'Journal', module: 'journal' },
  { path: '/comptabilite/resultat', icon: '📑', label: 'Compte de résultat', module: 'comptabilite' },
  { path: '/comptabilite/resultat-fonction', icon: '🧮', label: 'Résultat par fonction', module: 'comptabilite' },
  { path: '/comptabilite/flux-tresorerie', icon: '💹', label: 'Flux de trésorerie', module: 'comptabilite' },
  { path: '/comptabilite/bilan', icon: '⚖️', label: 'Bilan', module: 'comptabilite' },
  { path: '/comptabilite/regularisations', icon: '🗓️', label: 'Régularisations de fin d\'année', module: 'comptabilite' },
  { path: '/comptabilite/grand-livre', icon: '📒', label: 'Grand Livre', module: 'comptabilite' },
  { path: '/comptabilite/tva', icon: '🧾', label: 'Déclaration de TVA', module: 'comptabilite', tva: true },
  { path: '/profil', icon: '⚙️', label: 'Mon profil', module: null, proprietaire: true },
];
const menuItemsAdmin = [
  { path: '/admin/entreprises', icon: '🏢', label: 'Entreprises' },
  { path: '/admin/forfaits', icon: '📦', label: 'Forfaits' },
  
];

export default function Navigation({ children }) {
  const { entreprise, deconnexion, moduleActif, isAdmin, utilisateur, ongletAutorise, changerEntreprise } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOuvert, setMenuOuvert] = useState(true);

  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      overflow: 'hidden',
      fontFamily: 'Arial, sans-serif'
    }}>

      {/* Menu latéral */}
      <div style={{
        width: menuOuvert ? '250px' : '60px',
        background: '#004d5a',
        color: 'white',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.3s',
        overflowX: 'hidden',
        overflowY: 'auto',
        flexShrink: 0
      }}>

        {/* Logo */}
        <div style={{
          padding: '20px 15px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
        <div style={{
          width: '40px',
          height: '40px',
          background: 'white',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}>
          <ArivotekIcon variant="symbol" height={24} />
        </div>
        {menuOuvert && (
        <div>
          <div style={{ fontWeight: 'bold', fontSize: '19px' }}>
             ARIVOTEK
          </div>
          <div style={{
             fontSize: '11px',
             opacity: 0.7,
             overflow: 'hidden',
             textOverflow: 'ellipsis',
             whiteSpace: 'nowrap',
             maxWidth: '170px'
           }}>
             by E&T Automatisation
          </div>
        </div>
        )}
       </div>

        {/* Bouton réduire menu */}
        <button
          onClick={() => setMenuOuvert(!menuOuvert)}
          style={{
            background: 'none',
            border: 'none',
            color: 'white',
            padding: '10px 15px',
            cursor: 'pointer',
            textAlign: menuOuvert ? 'right' : 'center',
            fontSize: '16px'
          }}
        >
          {menuOuvert ? '◀' : '▶'}
        </button>

        {/* Items du menu */}
        <nav style={{ flex: 1, padding: '10px 0' }}>
          {menuItems.map(item => {
            if (item.module && !moduleActif(item.module)) return null;
            if (item.tva && !entreprise?.assujettie_tva) return null; // visible seulement pour une entreprise assujettie
            if (item.proprietaire && utilisateur) return null; // réservé au compte principal
            if (!item.proprietaire && !ongletAutorise(item.path)) return null; // onglet non coché pour cet utilisateur

            const actif = location.pathname === item.path;

            return (
              <div
                key={item.path}
                onClick={() => navigate(item.path)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 15px',
                  cursor: 'pointer',
                  background: actif
                    ? 'rgba(255,255,255,0.2)'
                    : 'transparent',
                  borderLeft: actif
                    ? '4px solid white'
                    : '4px solid transparent',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
                onMouseEnter={e => {
                  if (!actif) e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                }}
                onMouseLeave={e => {
                  if (!actif) e.currentTarget.style.background = 'transparent';
                }}
              >
                <span style={{ fontSize: '18px', flexShrink: 0 }}>
                  {item.icon}
                </span>
                {menuOuvert && (
                  <span style={{ fontSize: '14px' }}>
                    {item.label}
                  </span>
                )}
              </div>
            );
          })}
          {isAdmin && (
            <>
              <div style={{
                padding: '15px 15px 5px 15px',
                fontSize: '11px',
                opacity: 0.6,
                textTransform: 'uppercase',
                borderTop: '1px solid rgba(255,255,255,0.1)',
                marginTop: '10px'
           }}>
                {menuOuvert && 'Administration'}
              </div>
              {menuItemsAdmin.map(item => {
                const actif = location.pathname === item.path;
                return (
                 <div
                   key={item.path}
                   onClick={() => navigate(item.path)}
                   style={{
                     display: 'flex', alignItems: 'center', gap: '12px',
                     padding: '12px 15px', cursor: 'pointer',
                     background: actif ? 'rgba(255,255,255,0.2)' : 'transparent',
                     borderLeft: actif ? '4px solid white' : '4px solid transparent',
                     transition: 'all 0.2s', whiteSpace: 'nowrap'
                }}
                onMouseEnter={e => { if (!actif) e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
                onMouseLeave={e => { if (!actif) e.currentTarget.style.background = 'transparent'; }}
             >
                <span style={{ fontSize: '18px', flexShrink: 0 }}>{item.icon}</span>
                {menuOuvert && <span style={{ fontSize: '14px' }}>{item.label}</span>}
               </div>
            );
          })}
          </>
         )}
        </nav>

      </div>

      {/* Contenu principal */}
      <div style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#d9e2e4',
        overflow: 'hidden'
      }}>

        {/* Barre du haut */}
        <div style={{
          background: 'white',
          padding: '15px 25px',
          borderBottom: '1px solid #e0e0e0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
        }}>
          <h2 style={{
            margin: 0,
            color: '#004d5a',
            fontSize: '18px'
          }}>
            {menuItems.find(m => m.path === location.pathname)?.label || 'E&T Automatisation'}
          </h2>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '15px'
          }}>
            <div style={{
              fontSize: '14px',
              color: '#666'
            }}>
              👋 {utilisateur ? `${utilisateur.nom} — ${entreprise?.nom}` : entreprise?.nom}
            </div>
            {utilisateur?.cabinet && (
              <button
                onClick={() => { changerEntreprise(); navigate('/cabinet'); }}
                title="Revenir à la liste des entreprises du cabinet"
                style={{ background: '#004d5a', border: '1px solid #004d5a', color: 'white', borderRadius: '6px', padding: '6px 12px', fontSize: '13px', cursor: 'pointer' }}
              >
                🔄 Changer d'entreprise
              </button>
            )}
            <button
              onClick={deconnexion}
              title="Déconnexion"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'white',
                border: '1px solid #004d5a',
                color: '#004d5a',
                borderRadius: '6px',
                padding: '6px 12px',
                fontSize: '13px',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#004d5a'; e.currentTarget.style.color = 'white'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'white'; e.currentTarget.style.color = '#004d5a'; }}
            >
              🚪 Déconnexion
            </button>
          </div>
        </div>

        {/* Contenu de la page : défilement horizontal + vertical, barres toujours visibles à l'écran */}
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          <div style={{ padding: '25px' }}>
            {children}
          </div>
        </div>

      </div>
    </div>
  );
}