import { useEffect } from 'react';

// Tant qu'une opération est en cours, le navigateur demande confirmation avant de fermer ou recharger la page.
export function useAvertirAvantQuitter(actif) {
  useEffect(() => {
    if (!actif) return undefined;
    const gestionnaire = (e) => { e.preventDefault(); e.returnValue = ''; return ''; };
    window.addEventListener('beforeunload', gestionnaire);
    return () => window.removeEventListener('beforeunload', gestionnaire);
  }, [actif]);
}
