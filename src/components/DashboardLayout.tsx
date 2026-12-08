import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  CreditCard,
  FilePlus2,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Receipt,
  ShieldCheck,
  UserCheck,
  UserCog,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export function DashboardLayout({
  mode,
  children
}: {
  mode: 'app' | 'admin';
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const validBadgeClass =
    user?.estatus_validacion === 'aprobado'
      ? 'badge-approved'
      : user?.estatus_validacion === 'rechazado'
        ? 'badge-rejected'
        : 'badge-pending';

  const catLabels: Record<string, string> = {
    estudiante: 'Estudiante',
    socio_activo: 'Socio Activo COLMEXEPI',
    aspirante_socio: 'Aspirante a Socio',
    profesional: 'Profesional'
  };

  const roleLabels: Record<string, string> = {
    asistente: 'Congresista',
    evaluador: 'Evaluador Científico',
    tesoreria: 'Tesorería / Admisión',
    super_admin: 'Super Administrador'
  };

  return (
    <div className="dashboard-shell">
      <aside className={`dashboard-sidebar${mobileOpen ? ' open-mobile' : ''}`} aria-label="Menú lateral">
        <div className="sidebar-brand">
          <img
            src="/images/logo.jpg"
            alt="COLMEXEPI 2027"
            width={62}
            height={36}
            style={{ borderRadius: '6px', border: '1px solid #B89D67', objectFit: 'cover' }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>COLMEXEPI 2027</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--gold-light)' }}>
              {mode === 'admin' ? 'Backoffice & Comité' : 'Portal del Congresista'}
            </div>
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'transparent', color: '#fff' }}
              onClick={() => setMobileOpen(false)}
              aria-label="Cerrar menú lateral"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav" aria-label={mode === 'admin' ? 'Navegación Backoffice' : 'Navegación Congresista'}>
          {mode === 'app' ? (
            <>
              <NavLink to="/app/inicio" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                <Home size={18} aria-hidden="true" /> Inicio
              </NavLink>

              <details className="sidebar-accordion" open>
                <summary>
                  <span>Propuestas</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className="sidebar-sublinks">
                  <NavLink to="/app/resumenes/crear" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <FilePlus2 size={16} aria-hidden="true" /> Enviar propuesta
                  </NavLink>
                  <NavLink to="/app/resumenes" end className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <FileText size={16} aria-hidden="true" /> Mis propuestas
                  </NavLink>
                </div>
              </details>

              <details className="sidebar-accordion" open>
                <summary>
                  <span>Pago</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className="sidebar-sublinks">
                  <NavLink to="/app/pagos?tab=resumenes" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <CreditCard size={16} aria-hidden="true" /> Pagar resúmenes
                  </NavLink>
                  <NavLink to="/app/pagos?tab=inscripcion" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <CreditCard size={16} aria-hidden="true" /> Pagar inscripción
                  </NavLink>
                  <NavLink to="/app/pagos?tab=sitio" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <Receipt size={16} aria-hidden="true" /> Pagar en sitio / SPEI
                  </NavLink>
                  <NavLink to="/app/pagos?tab=realizados" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <Receipt size={16} aria-hidden="true" /> Pagos realizados
                  </NavLink>
                </div>
              </details>

              <NavLink to="/app/cuenta" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                <UserCog size={18} aria-hidden="true" /> Mi cuenta
              </NavLink>
            </>
          ) : (
            <>
              <NavLink to="/admin/inicio" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                <LayoutDashboard size={18} aria-hidden="true" /> Dashboard Ejecutivo
              </NavLink>
              {user && ['evaluador', 'super_admin'].includes(user.role) && (
                <NavLink to="/admin/resumenes" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                  <ShieldCheck size={18} aria-hidden="true" /> Dictamen Doble Ciego
                </NavLink>
              )}
              {user && ['tesoreria', 'super_admin'].includes(user.role) && (
                <>
                  <NavLink to="/admin/solicitudes" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <UserCheck size={18} aria-hidden="true" /> Solicitudes y Tarifas
                  </NavLink>
                  <NavLink to="/admin/pagos" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                    <Receipt size={18} aria-hidden="true" /> Conciliación y Facturas CFDI
                  </NavLink>
                </>
              )}
              {user?.role === 'super_admin' && (
                <NavLink to="/admin/correos" className="sidebar-link" onClick={() => setMobileOpen(false)}>
                  <Mail size={18} aria-hidden="true" /> Registro de Correos
                </NavLink>
              )}
            </>
          )}

          <div style={{ marginBlockStart: 'auto', paddingTop: '1rem', borderTop: '1px solid rgba(184,157,103,0.3)' }}>
            <Link to="/" className="sidebar-link" onClick={() => setMobileOpen(false)}>
              Sitio Público
            </Link>
            <button type="button" className="sidebar-link" onClick={handleLogout} style={{ color: '#FCA5A5' }}>
              <LogOut size={18} aria-hidden="true" /> Salir
            </button>
          </div>
        </nav>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm mobile-sidebar-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú lateral"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <span style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1.05rem' }}>
              ¡Hola, {user?.nombre}!
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
            {mode === 'admin' ? (
              <span className="badge badge-navy">
                Rol: {roleLabels[user?.role || ''] || user?.role}
              </span>
            ) : (
              <>
                <span className="badge badge-navy">
                  {catLabels[user?.categoria_tarifa || 'profesional']}
                </span>
                <span className={`badge ${validBadgeClass}`}>
                  Validación: {user?.estatus_validacion}
                </span>
              </>
            )}
          </div>
        </header>

        <main className="dashboard-content">{children}</main>
      </div>
    </div>
  );
}
