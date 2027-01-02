import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import { cabinetExpertService } from '../../services/api';

const st = {
  card: { background: 'white', borderRadius: '10px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '20px' },
  input: { width: '100%', padding: '9px', border: '2px solid #e0e0e0', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box' },
  label: { display: 'block', marginBottom: '4px', fontWeight: 'bold', color: '#333', fontSize: '12px' },
  bouton: { background: 'white', color: '#004d5a', border: '2px solid #004d5a', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  boutonPlein: { background: '#004d5a', color: 'white', border: '2px solid #004d5a', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }
};
const fmt = (n) => Number(n || 0).toLocaleString('fr-FR');
const jour = (d) => new Date(d).toLocaleDateString('fr-FR');
const messageDe = (err) => err.response?.data?.message || 'Erreur. Réessaie.';

function etatAcces(a) {
  if (a.connecte) return 'mot de passe personnel';
  if (!a.provisoire_expire_le) return 'pas encore d\'accès';
  return new Date(a.provisoire_expire_le) < new Date() ? 'mot de passe provisoire expiré' : `mot de passe provisoire, valable jusqu'au ${jour(a.provisoire_expire_le)}`;
}

// Comptables et lecteurs du cabinet, affichés à la demande (les admins sont déjà dans la fiche).
function AutresMembres({ cabinet, enCours, reinitialiser }) {
  const [membres, setMembres] = useState(null);
  const [attente, setAttente] = useState(false);
  const ouvrir = async () => {
    setAttente(true);
    try { const r = await cabinetExpertService.listerMembres(cabinet.id); setMembres(r.data.data.filter((m) => m.role !== 'admin' || !m.actif)); }
    catch (err) { toast.error(messageDe(err)); }
    finally { setAttente(false); }
  };
  if (!membres) return <button style={{ ...st.bouton, marginRight: '8px' }} disabled={attente} onClick={ouvrir}>{attente ? 'Chargement…' : 'Voir les autres membres'}</button>;
  return (
    <div>
      {membres.length === 0 && <p style={{ color: '#888', fontSize: '13px', margin: '8px 0' }}>Aucun autre membre.</p>}
      {membres.map((m) => (
        <div key={m.id} style={{ borderTop: '1px solid #eee', padding: '8px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '13px' }}>
          <div><strong>{m.nom}</strong> · {m.courriel}<div style={{ color: '#666', fontSize: '12px' }}>{m.role}{!m.actif && ', suspendu par son cabinet'}</div></div>
          {cabinet.actif && m.actif && <button style={st.bouton} disabled={enCours} onClick={() => reinitialiser(cabinet, m)}>🔑 Réinitialiser</button>}
        </div>
      ))}
      <button style={{ ...st.bouton, marginRight: '8px' }} onClick={() => setMembres(null)}>Masquer</button>
    </div>
  );
}

// Superadmin : cabinets d'Arivotek Expert. On crée le cabinet et l'accès de son responsable ; le cabinet crée ensuite
// lui-même ses entreprises et ses autres membres dans Arivotek Expert.
export default function SuperAdminCabinetsExpert() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [nouveau, setNouveau] = useState(null);
  const [acces, setAcces] = useState(null); // { id, nom, email } : accès en cours de saisie
  const [envoye, setEnvoye] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(async () => {
    try { const r = await cabinetExpertService.lister(); setDonnees(r.data.data); setErreur(''); }
    catch (err) { setErreur(messageDe(err)); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function lancer(fn) {
    if (enCours) return;
    setEnCours(true);
    try { await fn(); await charger(); }
    catch (err) { toast.error(messageDe(err)); }
    finally { setEnCours(false); }
  }
  const creer = (e) => { e.preventDefault(); lancer(async () => {
    const { data } = await cabinetExpertService.creer(nouveau);
    setNouveau(null);
    setEnvoye(data.acces);
    if (data.message) toast.warning(data.message, { autoClose: false }); else toast.success('Cabinet créé.');
  }); };
  const envoyerAcces = (id, v) => lancer(async () => {
    const { data } = await cabinetExpertService.donnerAcces(id, v);
    setAcces(null);
    setEnvoye(data.acces);
  });
  const confirmer = (m) => window.confirm(`Envoyer un nouveau mot de passe provisoire à ${m.nom} (${m.courriel}) ? Son mot de passe actuel ne marchera plus, dans tous ses cabinets.`);
  const reinitialiser = (c, a) => { if (confirmer(a)) envoyerAcces(c.id, { nom: a.nom, email: a.courriel }); };
  const reinitialiserMembre = (c, m) => { if (confirmer(m)) lancer(async () => {
    const { data } = await cabinetExpertService.reinitialiserMembre(c.id, m.id);
    setEnvoye(data.acces);
  }); };
  const basculer = (c) => {
    if (!window.confirm(c.actif ? `Suspendre ${c.nom} ? Plus personne du cabinet ne pourra ouvrir ses données. Rien n'est effacé.` : `Réactiver ${c.nom} ?`)) return;
    lancer(() => cabinetExpertService.modifier(c.id, { actif: !c.actif }));
  };
  const renommer = (c) => {
    const nom = window.prompt('Nom du cabinet', c.nom);
    if (nom && nom.trim() && nom.trim() !== c.nom) lancer(() => cabinetExpertService.modifier(c.id, { nom: nom.trim() }));
  };

  return (
    <div style={{ padding: '24px', maxWidth: '1000px' }}>
      <h2 style={{ color: '#004d5a', marginTop: 0 }}>🏛️ Cabinets Arivotek Expert</h2>
      <p style={{ color: '#666', fontSize: '13px' }}>
        Tu crées le cabinet et l'accès de son responsable. Le cabinet crée ensuite lui-même ses entreprises dans Arivotek Expert : rien à relier ici.
        Tu vois ses quantités, jamais sa comptabilité.
      </p>

      {erreur && <div role="alert" style={{ ...st.card, color: '#c62828' }}>{erreur} <button style={st.bouton} onClick={charger}>Réessayer</button></div>}

      {envoye && (
        <div style={{ background: '#e8f5e9', border: '1px solid #2e7d32', borderRadius: '8px', padding: '12px', marginBottom: '20px', fontSize: '13px' }}>
          <strong>Accès de {envoye.nom} ({envoye.email})</strong>
          {envoye.mot_de_passe_provisoire
            ? <div style={{ marginTop: '6px' }}>Mot de passe provisoire : <code style={{ fontSize: '16px', background: 'white', padding: '2px 8px', borderRadius: '4px' }}>{envoye.mot_de_passe_provisoire}</code>, valable 7 jours, à changer à la première connexion.</div>
            : <div style={{ marginTop: '6px' }}>Cette personne a déjà un compte Arivotek Expert : elle garde son mot de passe.</div>}
          <div style={{ marginTop: '6px', color: envoye.mail_envoye ? '#2e7d32' : '#c62828' }}>
            {envoye.mail_envoye ? '✉️ E-mail envoyé à cette adresse.' : `⚠️ L'e-mail n'a pas pu être envoyé : transmets-lui toi-même ces informations et l'adresse ${donnees?.adresse || 'd\'Arivotek Expert'}.`}
          </div>
          <button style={{ ...st.bouton, marginTop: '8px' }} onClick={() => setEnvoye(null)}>J'ai noté, fermer</button>
        </div>
      )}

      <div style={st.card}>
        {!nouveau ? <button style={st.boutonPlein} onClick={() => setNouveau({ nom: '', responsable: '', email: '' })}>+ Nouveau cabinet</button> : (
          <form onSubmit={creer} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', alignItems: 'end' }}>
            <label style={st.label}>Nom du cabinet *<input style={st.input} value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} required autoFocus /></label>
            <label style={st.label}>Nom du responsable *<input style={st.input} value={nouveau.responsable} onChange={(e) => setNouveau({ ...nouveau, responsable: e.target.value })} required /></label>
            <label style={st.label}>E-mail de connexion *<input style={st.input} type="email" value={nouveau.email} onChange={(e) => setNouveau({ ...nouveau, email: e.target.value })} required /></label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" style={st.boutonPlein} disabled={enCours}>{enCours ? 'Création…' : 'Créer et envoyer l\'accès'}</button>
              <button type="button" style={st.bouton} onClick={() => setNouveau(null)}>Annuler</button>
            </div>
          </form>
        )}
      </div>

      {!donnees && !erreur && <p style={{ color: '#888' }}>Chargement… (Arivotek Expert peut mettre quelques secondes à se réveiller)</p>}
      {donnees?.cabinets.length === 0 && <p style={{ color: '#888' }}>Aucun cabinet pour le moment.</p>}
      {donnees?.cabinets.map((c) => (
        <div key={c.id} style={st.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ color: '#004d5a', margin: 0 }}>{c.nom}{!c.actif && <span style={{ color: '#c62828', marginLeft: '8px', fontSize: '13px' }}>(suspendu)</span>}</h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button style={st.bouton} disabled={enCours} onClick={() => renommer(c)}>Renommer</button>
              <button style={st.bouton} disabled={enCours} onClick={() => basculer(c)}>{c.actif ? 'Suspendre' : 'Réactiver'}</button>
            </div>
          </div>
          <div style={{ fontSize: '13px', color: '#333', margin: '8px 0' }}>
            Ce mois-ci : <strong>{fmt(c.fichiers)}</strong> fichier(s) lu(s) · <strong>{fmt(c.salaires)}</strong> ligne(s) de salaire · <strong>{fmt(c.ecritures)}</strong> écriture(s) à la main
            {c.audela > 0 && <span style={{ color: '#c62828' }}> (dont {fmt(c.audela)} au-delà des {fmt(donnees.comprises)} comprises)</span>}
          </div>
          {c.admins.length === 0 && <p style={{ color: '#c62828', fontSize: '13px', margin: '8px 0' }}>Aucun responsable : donne un accès pour que le cabinet puisse se connecter.</p>}
          {c.admins.map((a) => (
            <div key={a.courriel} style={{ borderTop: '1px solid #eee', padding: '8px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '13px' }}>
              <div><strong>{a.nom}</strong> · {a.courriel}<div style={{ color: '#666', fontSize: '12px' }}>{etatAcces(a)}</div></div>
              {c.actif && <button style={st.bouton} disabled={enCours} onClick={() => reinitialiser(c, a)}>🔑 Réinitialiser</button>}
            </div>
          ))}
          <AutresMembres cabinet={c} enCours={enCours} reinitialiser={reinitialiserMembre} />
          {c.actif && acces?.id !== c.id && <button style={st.bouton} onClick={() => setAcces({ id: c.id, nom: '', email: '' })}>Donner un accès</button>}
          {acces?.id === c.id && (
            <form onSubmit={(e) => { e.preventDefault(); envoyerAcces(c.id, { nom: acces.nom, email: acces.email }); }} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', alignItems: 'end', marginTop: '8px' }}>
              <label style={st.label}>Nom *<input style={st.input} value={acces.nom} onChange={(e) => setAcces({ ...acces, nom: e.target.value })} required autoFocus /></label>
              <label style={st.label}>E-mail de connexion *<input style={st.input} type="email" value={acces.email} onChange={(e) => setAcces({ ...acces, email: e.target.value })} required /></label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="submit" style={st.boutonPlein} disabled={enCours}>Envoyer l'accès</button>
                <button type="button" style={st.bouton} onClick={() => setAcces(null)}>Annuler</button>
              </div>
            </form>
          )}
        </div>
      ))}
    </div>
  );
}
