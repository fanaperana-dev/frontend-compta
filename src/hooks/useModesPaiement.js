import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

const API_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
const MODES_BANCAIRES = ['Virement bancaire', 'Carte bancaire', 'Chèque', 'Virement'];

// Cache par entreprise (une seule requête, partagée par tous les formulaires) ; vidé quand on modifie les banques
const cache = new Map();
export function viderCacheBanques() { cache.clear(); window.dispatchEvent(new Event('banques-modifiees')); }

export async function chargerBanques(entrepriseId) {
  if (!entrepriseId) return [];
  if (!cache.has(entrepriseId)) {
    cache.set(entrepriseId, fetch(`${API_URL}/api/comptes-bancaires/${entrepriseId}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    }).then((r) => r.json()).then((d) => (d.success ? d : { data: [], option_active: false })).catch(() => ({ data: [], option_active: false })));
  }
  const d = await cache.get(entrepriseId);
  return d.data || [];
}

/** L'option « Comptes bancaires multiples » est-elle activée pour l'entreprise ? (cochée par le superadmin) */
export async function optionBanquesActive(entrepriseId) {
  if (!entrepriseId) return false;
  await chargerBanques(entrepriseId);
  return !!(await cache.get(entrepriseId)).option_active;
}

/**
 * Applique les comptes bancaires à une liste de modes de paiement.
 * Une seule banque : la liste ne change pas. Plusieurs : « Virement bancaire / Carte bancaire / Chèque » sont remplacés
 * par un choix par banque (« Banque n°2 – BOA »). Les autres modes (espèces, mobile money…) ne changent pas.
 */
export function appliquerBanques(modes, banques) {
  const actives = (banques || []).filter((b) => b.actif !== false);
  if (actives.length < 2) return modes;
  const sortie = [];
  let insere = false;
  for (const m of modes) {
    if (MODES_BANCAIRES.includes(m)) {
      if (!insere) { actives.forEach((b) => sortie.push(b.mode_paiement)); insere = true; }
    } else sortie.push(m);
  }
  return sortie;
}

export default function useModesPaiement(modesDeBase) {
  const { entreprise } = useAuth();
  const [banques, setBanques] = useState([]);
  useEffect(() => {
    let actif = true;
    const charger = () => chargerBanques(entreprise?.id).then((b) => { if (actif) setBanques(b); });
    charger();
    window.addEventListener('banques-modifiees', charger);
    return () => { actif = false; window.removeEventListener('banques-modifiees', charger); };
  }, [entreprise?.id]);
  return appliquerBanques(modesDeBase, banques);
}

/** Comptes bancaires actifs de l'entreprise (liste vide tant qu'il n'y en a qu'une seule à gérer : rien ne change à l'écran) */
export function useBanques() {
  const { entreprise } = useAuth();
  const [banques, setBanques] = useState([]);
  useEffect(() => {
    let actif = true;
    const charger = () => chargerBanques(entreprise?.id).then((b) => { if (actif) setBanques((b || []).filter((x) => x.actif !== false)); });
    charger();
    window.addEventListener('banques-modifiees', charger);
    return () => { actif = false; window.removeEventListener('banques-modifiees', charger); };
  }, [entreprise?.id]);
  return banques.length >= 2 ? banques : [];
}

export function useOptionBanques() {
  const { entreprise } = useAuth();
  const [actif, setActif] = useState(false);
  useEffect(() => {
    let vivant = true;
    const charger = () => optionBanquesActive(entreprise?.id).then((a) => { if (vivant) setActif(a); });
    charger();
    window.addEventListener('banques-modifiees', charger);
    return () => { vivant = false; window.removeEventListener('banques-modifiees', charger); };
  }, [entreprise?.id]);
  return actif;
}
