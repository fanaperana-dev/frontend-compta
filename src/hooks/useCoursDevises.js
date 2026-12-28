import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

const API_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
const entetes = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` });

export const SYMBOLES = { MGA: 'Ar', EUR: '€', USD: '$' };

/** Cours proposés (Ariary pour 1 unité de devise) pour une date : { EUR: {taux, date, source, exact}, USD: {...} }.
 *  Vide tant que l'option « Devises » n'est pas activée pour l'entreprise. */
export function useCoursDevises(date) {
  const { entreprise, moduleActif } = useAuth() || {}; // pas de contexte (tests) : option inactive
  const actif = !!entreprise && !!moduleActif && moduleActif('devises');
  const [cours, setCours] = useState({});
  useEffect(() => {
    if (!actif) { setCours({}); return undefined; }
    let annule = false;
    const q = date ? `?date=${String(date).slice(0, 10)}` : '';
    fetch(`${API_URL}/api/devises/cours/${entreprise.id}${q}`, { headers: entetes() })
      .then((r) => r.json()).then((d) => { if (!annule && d.success) setCours(d.data || {}); }).catch(() => {});
    return () => { annule = true; };
  }, [actif, entreprise && entreprise.id, date]);
  return { actif, cours };
}

export { API_URL, entetes };
