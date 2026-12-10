// Logique pure du formulaire de facture client à plusieurs catégories (testée dans factureClient.test.js)
export const arrondi2 = (x) => Math.round((Number(x || 0) + Number.EPSILON) * 100) / 100;

export const ligneVide = () => ({ description: '', quantite: 1, prix_unitaire: '', remise_pourcent: 0, article_id: null });
export const blocVide = () => ({ categorie: '', sous_categorie: '', lignes: [ligneVide()] });

/** Total net d'une ligne (quantité × prix, remise déduite). */
export function ligneNet(l) {
  const brut = (Number(l.quantite) || 0) * (Number(l.prix_unitaire) || 0);
  return arrondi2(brut - arrondi2(brut * Math.min(100, Math.max(0, Number(l.remise_pourcent) || 0)) / 100));
}

const ligneRemplie = (l) => String(l.description || '').trim() !== '' || (Number(l.prix_unitaire) || 0) !== 0;

/** Lignes à envoyer au serveur : les lignes vides sont ignorées, chaque ligne porte la catégorie de son bloc. */
export function blocsVersLignes(blocs) {
  const lignes = [];
  for (const b of blocs) {
    for (const l of b.lignes) {
      if (!ligneRemplie(l)) continue;
      lignes.push({
        description: String(l.description || '').trim(),
        quantite: Number(l.quantite) || 0,
        prix_unitaire: Number(l.prix_unitaire) || 0,
        remise_pourcent: Number(l.remise_pourcent) || 0,
        ...(l.article_id ? { article_id: l.article_id } : {}),
        categorie: b.categorie || null,
        sous_categorie: b.sous_categorie || null
      });
    }
  }
  return lignes;
}

/** Liste des points à corriger avant d'enregistrer (vide = la facture peut être créée). */
export function problemesFactureClient(form, categories) {
  const p = [];
  if (!form.client_id) p.push('Choisis le client.');
  const lignes = blocsVersLignes(form.blocs);
  if (lignes.length === 0) p.push('Ajoute au moins une ligne avec une description et un prix.');
  form.blocs.forEach((b, i) => {
    if (!b.lignes.some(ligneRemplie)) return; // bloc sans ligne : ignoré
    if (!b.categorie) { p.push(`Catégorie ${i + 1} : choisis la catégorie.`); return; }
    if ((categories[b.categorie] || []).length > 0 && !b.sous_categorie) p.push(`Catégorie ${i + 1} : choisis la sous-catégorie.`);
    b.lignes.forEach((l, j) => {
      if (!ligneRemplie(l)) return;
      if (!String(l.description || '').trim()) p.push(`Catégorie ${i + 1}, ligne ${j + 1} : saisis la description.`);
      if (!((Number(l.quantite) || 0) > 0)) p.push(`Catégorie ${i + 1}, ligne ${j + 1} : la quantité doit être supérieure à 0.`);
      if (!((Number(l.prix_unitaire) || 0) > 0)) p.push(`Catégorie ${i + 1}, ligne ${j + 1} : saisis le prix.`);
    });
  });
  return p;
}
