import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, type UserRole } from './context/AuthContext.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { MiCongresoPage } from './pages/MiCongresoPage.tsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.tsx';
import { AppInicioPage } from './pages/app/AppInicioPage.tsx';
import { MiCuentaPage } from './pages/app/MiCuentaPage.tsx';
import { MisResumenesPage } from './pages/app/MisResumenesPage.tsx';
import { ResumenWizardPage } from './pages/app/ResumenWizardPage.tsx';
import { PagosPage } from './pages/app/PagosPage.tsx';
import { AdminInicioPage } from './pages/admin/AdminInicioPage.tsx';
import { AdminResumenesPage } from './pages/admin/AdminResumenesPage.tsx';
import { AdminSolicitudesPage } from './pages/admin/AdminSolicitudesPage.tsx';
import { AdminPagosPage } from './pages/admin/AdminPagosPage.tsx';
import { AdminEmailsPage } from './pages/admin/AdminEmailsPage.tsx';

function RequireSession({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando sesión...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: UserRole[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Verificando permisos...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/app/inicio" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Módulo A: Sitio Público Institucional */}
          <Route path="/" element={<LandingPage />} />

          {/* Módulo B: Portal de Entrada y Dashboard del Congresista */}
          <Route path="/mi-congreso" element={<MiCongresoPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/registro" element={<RegisterPage />} />

          <Route path="/app" element={<Navigate to="/app/inicio" replace />} />
          <Route path="/app/inicio" element={<RequireSession><AppInicioPage /></RequireSession>} />
          <Route path="/app/cuenta" element={<RequireSession><MiCuentaPage /></RequireSession>} />
          <Route path="/app/resumenes" element={<RequireSession><MisResumenesPage /></RequireSession>} />
          <Route path="/app/resumenes/crear" element={<RequireSession><ResumenWizardPage /></RequireSession>} />
          <Route path="/app/resumenes/:id/editar" element={<RequireSession><ResumenWizardPage /></RequireSession>} />
          <Route path="/app/pagos" element={<RequireSession><PagosPage /></RequireSession>} />

          {/* Módulo C: Backoffice Administrativo y Comité Científico */}
          <Route path="/admin" element={<Navigate to="/admin/inicio" replace />} />
          <Route
            path="/admin/inicio"
            element={
              <RequireRole roles={['evaluador', 'tesoreria', 'super_admin']}>
                <AdminInicioPage />
              </RequireRole>
            }
          />
          <Route
            path="/admin/resumenes"
            element={
              <RequireRole roles={['evaluador', 'super_admin']}>
                <AdminResumenesPage />
              </RequireRole>
            }
          />
          <Route
            path="/admin/solicitudes"
            element={
              <RequireRole roles={['tesoreria', 'super_admin']}>
                <AdminSolicitudesPage />
              </RequireRole>
            }
          />
          <Route
            path="/admin/pagos"
            element={
              <RequireRole roles={['tesoreria', 'super_admin']}>
                <AdminPagosPage />
              </RequireRole>
            }
          />
          <Route
            path="/admin/correos"
            element={
              <RequireRole roles={['super_admin']}>
                <AdminEmailsPage />
              </RequireRole>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
export default App;
