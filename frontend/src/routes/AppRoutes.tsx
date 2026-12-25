import {
  createBrowserRouter,
  createRoutesFromElements,
  Route,
  Navigate,
} from 'react-router-dom';
import { MainLayout } from '../components/layout/MainLayout';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { LoginPage } from '../pages/Auth/LoginPage';
import { DashboardPage } from '../pages/Dashboard/DashboardPage';
import { ParticipantsPage } from '../pages/Participants/ParticipantsPage';
import { EventsPage } from '../pages/Events/EventsPage';
import { PairFormationPage } from '../pages/PairFormation/PairFormationPage';
import { HistoryPage } from '../pages/History/HistoryPage';
import { GraphicsPage } from '../pages/Graphics/GraphicsPage';
import { PublicRegistrationPage } from '../pages/PublicRegistration/PublicRegistrationPage';
import { SelfRegistrationPage } from '../pages/SelfRegistration/SelfRegistrationPage';

export const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      {/* Public Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro/:token" element={<PublicRegistrationPage />} />

      {/* Protected Routes inside MainLayout */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="participantes" element={<ParticipantsPage />} />
        <Route path="autocadastro" element={<SelfRegistrationPage />} />
        <Route path="eventos" element={<EventsPage />} />
        <Route path="duplas" element={<PairFormationPage />} />
        <Route path="graficos" element={<GraphicsPage />} />
        <Route path="historico" element={<HistoryPage />} />
      </Route>

      {/* Fallback to root */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </>
  )
);
