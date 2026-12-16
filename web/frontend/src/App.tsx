import React, { Suspense } from 'react';
import { lazyPage } from './components/shell/lazyPage';
import { RouteFallback } from './components/ui/Skeleton';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/shell/AppShell';
import { Loader } from './components/common/Loader';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Admin Portal Imports
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AdminProtectedRoute } from './components/admin/AdminProtectedRoute';

// Code-splitting por rota: cada página vira um chunk próprio (admin isolado).
const HomePage = lazyPage(() => import('./pages/HomePage'), 'HomePage');
const StudentsTablePage = lazyPage(() => import('./pages/StudentsTablePage'), 'StudentsTablePage');
const LoginPage = lazyPage(() => import('./pages/LoginPage'), 'LoginPage');
const RegisterPage = lazyPage(() => import('./pages/RegisterPage'), 'RegisterPage');
const ForgotPasswordPage = lazyPage(() => import('./pages/ForgotPasswordPage'), 'ForgotPasswordPage');
const ConfirmAccountPage = lazyPage(() => import('./pages/ConfirmAccountPage'), 'ConfirmAccountPage');
const StudentDetailPage = lazyPage(() => import('./pages/StudentDetailPage'), 'StudentDetailPage');
const WorkoutsPage = lazyPage(() => import('./pages/WorkoutsPage'), 'WorkoutsPage');
const WorkoutEditorPage = lazyPage(() => import('./pages/WorkoutEditorPage'), 'WorkoutEditorPage');
const FeedbacksPage = lazyPage(() => import('./pages/FeedbacksPage'), 'FeedbacksPage');
const AssessmentsPage = lazyPage(() => import('./pages/AssessmentsPage'), 'AssessmentsPage');
const AssessmentComparePage = lazyPage(() => import('./pages/AssessmentComparePage'), 'AssessmentComparePage');
const AgendaPage = lazyPage(() => import('./pages/AgendaPage'), 'AgendaPage');
const ProtocolsPage = lazyPage(() => import('./pages/ProtocolsPage'), 'ProtocolsPage');
const EvolutionPage = lazyPage(() => import('./pages/EvolutionPage'), 'EvolutionPage');
const ExercisesPage = lazyPage(() => import('./pages/ExercisesPage'), 'ExercisesPage');
const MessagesPage = lazyPage(() => import('./pages/MessagesPage'), 'MessagesPage');
const NotificationsPage = lazyPage(() => import('./pages/NotificationsPage'), 'NotificationsPage');
const TutorialsPage = lazyPage(() => import('./pages/TutorialsPage'), 'TutorialsPage');
const SettingsPage = lazyPage(() => import('./pages/SettingsPage'), 'SettingsPage');
const FinancePage = lazyPage(() => import('./pages/FinancePage'), 'FinancePage');
const CheckinsPage = lazyPage(() => import('./pages/CheckinsPage'), 'CheckinsPage');
const RankingsPage = lazyPage(() => import('./pages/RankingsPage'), 'RankingsPage');
const MigrationPage = lazyPage(() => import('./pages/MigrationPage'), 'MigrationPage');
const DeleteAccountPage = lazyPage(() => import('./pages/DeleteAccountPage'), 'DeleteAccountPage');
const PrivacyPolicyPage = lazyPage(() => import('./pages/PrivacyPolicyPage'), 'PrivacyPolicyPage');
const TermsOfUsePage = lazyPage(() => import('./pages/TermsOfUsePage'), 'TermsOfUsePage');
const AdminLayout = lazyPage(() => import('./components/admin/AdminLayout'), 'AdminLayout');
const AdminLoginPage = lazyPage(() => import('./pages/admin/AdminLoginPage'), 'AdminLoginPage');
const AdminOverviewPage = lazyPage(() => import('./pages/admin/AdminOverviewPage'), 'AdminOverviewPage');
const AdminUsersPage = lazyPage(() => import('./pages/admin/AdminUsersPage'), 'AdminUsersPage');
const AdminUserDetailPage = lazyPage(() => import('./pages/admin/AdminUserDetailPage'), 'AdminUserDetailPage');
const AdminPersonalsPage = lazyPage(() => import('./pages/admin/AdminPersonalsPage'), 'AdminPersonalsPage');
const AdminStudentsPage = lazyPage(() => import('./pages/admin/AdminStudentsPage'), 'AdminStudentsPage');
const AdminLinksPage = lazyPage(() => import('./pages/admin/AdminLinksPage'), 'AdminLinksPage');
const AdminSubscriptionsPage = lazyPage(() => import('./pages/admin/AdminSubscriptionsPage'), 'AdminSubscriptionsPage');
const AdminNotificationsPage = lazyPage(() => import('./pages/admin/AdminNotificationsPage'), 'AdminNotificationsPage');
const AdminAuditPage = lazyPage(() => import('./pages/admin/AdminAuditPage'), 'AdminAuditPage');
const AdminSecurityPage = lazyPage(() => import('./pages/admin/AdminSecurityPage'), 'AdminSecurityPage');
const AdminSettingsPage = lazyPage(() => import('./pages/admin/AdminSettingsPage'), 'AdminSettingsPage');

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-app)' }}>
        <Loader text="Autenticando sessão..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AdminAuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Rotas Administrativas DragonCorp (/admin) */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <AdminProtectedRoute>
                    <AdminLayout />
                  </AdminProtectedRoute>
                }
              >
                <Route index element={<AdminOverviewPage />} />
                <Route path="overview" element={<AdminOverviewPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="users/:id" element={<AdminUserDetailPage />} />
                <Route path="personals" element={<AdminPersonalsPage />} />
                <Route path="students" element={<AdminStudentsPage />} />
                <Route path="links" element={<AdminLinksPage />} />
                <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
                <Route path="notifications" element={<AdminNotificationsPage />} />
                <Route path="audit" element={<AdminAuditPage />} />
                <Route path="security" element={<AdminSecurityPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>

              {/* Rotas Públicas do App Principal */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/cadastro" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
              <Route path="/confirm-account" element={<ConfirmAccountPage />} />
              <Route path="/confirmar-conta" element={<ConfirmAccountPage />} />
              <Route path="/delete-account" element={<DeleteAccountPage />} />
              <Route path="/exclusao-de-conta" element={<DeleteAccountPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/privacidade" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsOfUsePage />} />
              <Route path="/termos" element={<TermsOfUsePage />} />

              {/* Rotas Autenticadas do Aplicativo Personal/Aluno */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<HomePage />} />
                <Route path="alunos" element={<StudentsTablePage />} />
                <Route path="alunos/:id" element={<StudentDetailPage />} />
                <Route path="treinos" element={<WorkoutsPage />} />
                <Route path="treinos/novo" element={<WorkoutEditorPage />} />
                <Route path="treinos/:id/editar" element={<WorkoutEditorPage />} />
                <Route path="treinos/modelos/novo" element={<WorkoutEditorPage />} />
                <Route path="treinos/modelos/:templateId/editar" element={<WorkoutEditorPage />} />
                <Route path="feedbacks" element={<FeedbacksPage />} />
                <Route path="avaliacoes" element={<AssessmentsPage />} />
                <Route path="avaliacoes/comparativo" element={<AssessmentComparePage />} />
                <Route path="agenda" element={<AgendaPage />} />
                <Route path="protocolos" element={<ProtocolsPage />} />
                <Route path="evolucao" element={<EvolutionPage />} />
                <Route path="exercicios" element={<ExercisesPage />} />
                <Route path="mensagens" element={<MessagesPage />} />
                <Route path="notificacoes" element={<NotificationsPage />} />
                <Route path="migracao" element={<MigrationPage />} />
                <Route path="configuracoes" element={<SettingsPage />} />
                <Route path="tutoriais" element={<TutorialsPage />} />
                <Route path="financeiro" element={<FinancePage />} />
                <Route path="checkins" element={<CheckinsPage />} />
                <Route path="rankings" element={<RankingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
            </Suspense>
          </BrowserRouter>
        </AdminAuthProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
};

export default App;

