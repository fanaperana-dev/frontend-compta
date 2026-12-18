// Même règle que le serveur : 8 caractères minimum avec au moins une lettre, un chiffre et un caractère spécial.
export const MESSAGE_MOT_DE_PASSE = 'Le mot de passe doit contenir au moins 8 caractères, avec au moins une lettre, un chiffre et un caractère spécial.';

export function erreurMotDePasse(mdp) {
  const s = String(mdp ?? '');
  const ok = s.length >= 8 && /[A-Za-zÀ-ÿ]/.test(s) && /\d/.test(s) && /[^A-Za-zÀ-ÿ0-9\s]/.test(s);
  return ok ? null : MESSAGE_MOT_DE_PASSE;
}
