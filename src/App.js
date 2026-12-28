import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import MiseAJourAuto from './components/MiseAJourAuto';
import InscriptionPage from './pages/InscriptionPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Navigation from './components/Navigation';
import Clients from './pages/Clients';
import Factures from './pages/Factures';
import ClientsPage from './pages/ClientsPage';
import FournisseursPage from './pages/FournisseursPage';
import TiersPage from './pages/TiersPage';
import RHPage from './pages/RHPage';
import StocksPage from './pages/StocksPage';
import ProductionPage from './pages/ProductionPage';
import ImmobilisationsPage from './pages/ImmobilisationsPage';
import JournalPage from './pages/JournalPage';
import DevisesPage from './pages/DevisesPage';
import DashboardPage from './pages/DashboardPage';
import ModuleProtege from './components/ModuleProtege';
import SuperAdminEntreprises from './pages/superadmin/SuperAdminEntreprises';
import ProfilPage from './pages/ProfilPage';
import SuperAdminForfaits from './pages/superadmin/SuperAdminForfaits';
import NavigationAdmin from './components/NavigationAdmin';
import SuperAdminTemplates from './pages/superadmin/SuperAdminTemplates';
import SuperAdminTickets from './pages/superadmin/SuperAdminTickets';
import SuperAdminAbonnements from './pages/superadmin/SuperAdminAbonnements';
import SuperAdminCabinets from './pages/superadmin/SuperAdminCabinets';
import CabinetPage from './pages/CabinetPage';
import SuperAdminCorrections from './pages/superadmin/SuperAdminCorrections';
import SuperAdminImport from './pages/superadmin/SuperAdminImport';
import SuperAdminDemandes from './pages/superadmin/SuperAdminDemandes';
import SuperAdminSecurite from './pages/superadmin/SuperAdminSecurite';
import SuperAdminSaisieCompta from './pages/superadmin/SuperAdminSaisieCompta';
import ComptabiliteResultatPage from './pages/ComptabiliteResultatPage';
import BilanPage from './pages/BilanPage';
import GrandLivrePage from './pages/GrandLivrePage';
import DeclarationTvaPage from './pages/DeclarationTvaPage';
import RegularisationsPage from './pages/RegularisationsPage';
import ChangementMotDePasse from './pages/ChangementMotDePasse';
import { menuItems } from './components/Navigation';
import ComptabiliteResultatFonctionPage from './pages/ComptabiliteResultatFonctionPage';
import CompteCourantAssociesPage from './pages/CompteCourantAssociesPage';
import FluxTresoreriePage from './pages/FluxTresoreriePage';


function RouteAdmin({ children }) {
  const { token, isAdmin } = useAuth();
  if (!token) return <Navigate to="/login" />;
  if (!isAdmin) return <Navigate to="/dashboard" />;
  return <NavigationAdmin>{children}</NavigationAdmin>;
}
// Route protégée entreprise
function RouteProtegee({ children }) {
  const { token, isAdmin, utilisateur, ongletAutorise, cabinet } = useAuth();
  const location = useLocation();
  if (!token) return <Navigate to={cabinet ? '/cabinet' : '/login'} />;
  if (isAdmin) return <Navigate to="/admin" />;
  // Utilisateur de l'entreprise : on ne montre que les onglets cochés (accès direct par l'adresse compris)
  if (utilisateur && utilisateur.doit_changer_mdp) return <ChangementMotDePasse />;
  if (utilisateur) {
    const chemin = location.pathname;
    if (!ongletAutorise(chemin)) {
      const premier = menuItems.find((m) => !m.proprietaire && ongletAutorise(m.path));
      if (premier && premier.path !== chemin) return <Navigate to={premier.path} replace />;
      return <Navigation><div style={{ padding: '30px', color: '#666' }}>Aucun onglet n'est activé pour votre compte. Contactez le responsable de votre entreprise.</div></Navigation>;
    }
  }
  return <Navigation>{children}</Navigation>;
}

function App() {
  return (
    <AuthProvider>
      <MiseAJourAuto />
      <BrowserRouter>
        <ToastContainer
          position="top-right"
          autoClose={3000}
          hideProgressBar={false}
        />
        <Routes>
          {/* Page publique inscription */}
          <Route path="/inscription" element={<InscriptionPage />} /> 
        
        
          {/* Page login */}
          <Route path="/login" element={<Login />} />

          {/* Espace cabinet : liste des entreprises du cabinet */}
          <Route path="/cabinet" element={<CabinetPage />} />

          {/* Redirection par défaut */}
          <Route path="/" element={<Navigate to="/login" />} />

          {/* Pages entreprise */}
          <Route path="/dashboard" element={
           <RouteProtegee>
             <ModuleProtege module="dashboard">
              <DashboardPage />
             </ModuleProtege>
           </RouteProtegee>
          } />
          <Route path="/clients" element={
           <RouteProtegee>
             <ModuleProtege module="clients">
              <ClientsPage />
             </ModuleProtege>
          </RouteProtegee>
          } />
          <Route path="/paiements" element={
            <RouteProtegee>
              <ModuleProtege module="paiements">
                <TiersPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/fournisseurs" element={
            <RouteProtegee>
              <ModuleProtege module="fournisseurs">
                <FournisseursPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/compte-courant" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <CompteCourantAssociesPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/stocks" element={
            <RouteProtegee>
              <ModuleProtege module="stocks">
                <StocksPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/production" element={
            <RouteProtegee>
              <ModuleProtege module="production">
                <ProductionPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/immobilisations" element={
            <RouteProtegee>
              <ModuleProtege module="immobilisations">
                <ImmobilisationsPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/rh" element={
            <RouteProtegee>
              <ModuleProtege module="rh">
                <RHPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          
          <Route path="/devises" element={
            <RouteProtegee>
              <ModuleProtege module="devises">
                <DevisesPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/journal" element={
            <RouteProtegee>
              <ModuleProtege module="journal">
                <JournalPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/resultat" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <ComptabiliteResultatPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
           <Route path="/comptabilite/resultat-fonction" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <ComptabiliteResultatFonctionPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/flux-tresorerie" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <FluxTresoreriePage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/bilan" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <BilanPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/tva" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <DeclarationTvaPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/regularisations" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <RegularisationsPage />
              </ModuleProtege>
            </RouteProtegee>
          } />
          <Route path="/comptabilite/grand-livre" element={
            <RouteProtegee>
              <ModuleProtege module="comptabilite">
                <GrandLivrePage />
              </ModuleProtege>
            </RouteProtegee>
          } />
         
          <Route path="/profil" element={
            <RouteProtegee>
              <ProfilPage />
            </RouteProtegee>
          } />

          {/* Pages admin */}
          <Route path="/superadmin/demandes" element={
            <RouteAdmin><SuperAdminDemandes /></RouteAdmin>
          } />
          <Route path="/admin/entreprises" element={
            <RouteAdmin>
              <SuperAdminEntreprises />
            </RouteAdmin>
          } />
          <Route path="/admin/forfaits" element={
            <RouteAdmin>
              <SuperAdminForfaits />
            </RouteAdmin>
          } />
          <Route path="/admin/templates" element={
            <RouteAdmin>
              <SuperAdminTemplates />
            </RouteAdmin>
          } />
          <Route path="/admin/tickets" element={
            <RouteAdmin>
              <SuperAdminTickets />
            </RouteAdmin>
          } />
          <Route path="/admin/abonnements" element={
            <RouteAdmin>
              <SuperAdminAbonnements />
            </RouteAdmin>
          } />
          <Route path="/admin/securite" element={
            <RouteAdmin>
              <SuperAdminSecurite />
            </RouteAdmin>
          } />
          <Route path="/admin/cabinets" element={
            <RouteAdmin>
              <SuperAdminCabinets />
            </RouteAdmin>
          } />
          <Route path="/admin/corrections" element={
            <RouteAdmin>
              <SuperAdminCorrections />
            </RouteAdmin>
          } />
          <Route path="/admin/import" element={
            <RouteAdmin>
              <SuperAdminImport />
            </RouteAdmin>
          } />
          <Route path="/admin/saisie-comptable" element={
            <RouteAdmin>
              <SuperAdminSaisieCompta />
            </RouteAdmin>
          } />
          <Route path="/admin" element={<Navigate to="/admin/entreprises" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;