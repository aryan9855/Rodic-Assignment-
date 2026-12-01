import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { ToastProvider } from './components/ui';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { GrievancesListPage } from './pages/GrievancesListPage';
import { RaiseGrievancePage } from './pages/RaiseGrievancePage';
import { GrievanceDetailPage } from './pages/GrievanceDetailPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { CalendarPage } from './pages/CalendarPage';
import { AdminClockPage } from './pages/AdminClockPage';
import { AdminAuditPage } from './pages/AdminAuditPage';
import { AdminManagePage } from './pages/AdminManagePage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-road)] text-sm text-[var(--color-muted)]">
        Loading portal...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/grievances" element={<ProtectedRoute><GrievancesListPage /></ProtectedRoute>} />
            <Route path="/grievances/new" element={<ProtectedRoute><RaiseGrievancePage /></ProtectedRoute>} />
            <Route path="/grievances/:id" element={<ProtectedRoute><GrievanceDetailPage /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
            <Route path="/admin/clock" element={<ProtectedRoute><AdminClockPage /></ProtectedRoute>} />
            <Route path="/admin/audit" element={<ProtectedRoute><AdminAuditPage /></ProtectedRoute>} />
            <Route path="/admin/manage" element={<ProtectedRoute><AdminManagePage /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
};

export default App;
