import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';

export function AdminInicioPage() {
  const { user } = useAuth();
  const [kpis, setKpis] = useState<any>(null);
  const canSeeFinanceAndAdmissions = Boolean(user && ['tesoreria', 'super_admin'].includes(user.role));

  useEffect(() => {
    apiFetch<{ kpis: any }>('/api/admin/dashboard')
      .then((d) => setKpis(d.kpis))
      .catch(() => {});
  }, []);

  return (
    <DashboardLayout mode="admin">
      <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>
        {user?.role === 'evaluador'
          ? 'Mesa del Comité Científico — Doble Ciego'
          : 'Dashboard Ejecutivo — Backoffice COLMEXEPI'}
      </h1>
      <p style={{ color: 'var(--text-muted)', marginBlockEnd: '1.5rem' }}>
        Indicadores en tiempo real del Primer Congreso Mexicano de Epidemiología 2027.
      </p>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>Resúmenes recibidos / pendientes</div>
          <div className="kpi-value">
            {kpis ? `${kpis.totalResumenes} / ${kpis.resumenesPendientes}` : '—'}
          </div>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Aceptados: {kpis?.resumenesAceptados ?? 0}
          </span>
        </div>

        {user?.role === 'evaluador' && (
          <div className="kpi-card">
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>Mis asignaciones pendientes</div>
            <div className="kpi-value">{kpis?.misAsignacionesPendientes ?? '—'}</div>
            <Link to="/admin/resumenes" style={{ fontSize: '0.84rem' }}>Abrir dictamen doble ciego →</Link>
          </div>
        )}

        {canSeeFinanceAndAdmissions && (
          <>
            <div className="kpi-card">
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>Solicitudes por validar</div>
              <div className="kpi-value">{kpis?.solicitudesPendientes ?? '—'}</div>
              <Link to="/admin/solicitudes" style={{ fontSize: '0.84rem' }}>Ir a validación →</Link>
            </div>

            <div className="kpi-card">
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>Pagos por conciliar</div>
              <div className="kpi-value">{kpis?.pagosPorConciliar ?? '—'}</div>
              <Link to="/admin/pagos" style={{ fontSize: '0.84rem' }}>Ir a conciliación →</Link>
            </div>

            <div className="kpi-card">
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>Ingresos confirmados</div>
              <div className="kpi-value">
                ${Number(kpis?.ingresosConfirmados || 0).toLocaleString('es-MX')} MXN
              </div>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Pagos validados</span>
            </div>
          </>
        )}
      </div>

      {user?.role === 'evaluador' && (
        <div className="card" style={{ borderLeft: '4px solid #6B1D14' }}>
          <h2>Mis evaluaciones doble ciego asignadas</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Tienes <strong>{kpis?.misAsignacionesPendientes ?? 0}</strong> trabajo(s) pendiente(s) de dictamen. El sistema oculta automáticamente nombres e instituciones de los autores en el servidor.
          </p>
          <Link to="/admin/resumenes" className="btn btn-primary">
            Abrir mesa de dictamen doble ciego
          </Link>
        </div>
      )}
    </DashboardLayout>
  );
}
