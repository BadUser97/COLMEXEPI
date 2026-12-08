import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Award, CheckCircle2, CreditCard, Download, FilePlus2, FileText } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';

export function AppInicioPage() {
  const { user, refreshUser } = useAuth();
  const [abstracts, setAbstracts] = useState<any[]>([]);
  const [paymentsData, setPaymentsData] = useState<any>(null);

  useEffect(() => {
    refreshUser().catch(() => {});
    apiFetch<{ abstracts: any[] }>('/api/app/abstracts')
      .then((d) => setAbstracts(d.abstracts))
      .catch(() => {});
    apiFetch<any>('/api/app/payments')
      .then((d) => setPaymentsData(d))
      .catch(() => {});
  }, [refreshUser]);

  const acceptedUnpaid = abstracts.filter((a) => a.estatus === 'aceptado' && a.estatus_pago === 'pendiente_pago');
  const validatedPayments = (paymentsData?.payments || []).filter((p: any) => p.estatus === 'validado');

  return (
    <DashboardLayout mode="app">
      <div style={{ marginBlockEnd: '1.5rem' }}>
        <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>Panel del Congresista</h1>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          Primer Congreso Mexicano de Epidemiología • 6 al 9 de abril de 2027 • Utopía Mixiuhca, CDMX
        </p>
      </div>

      {user?.estatus_validacion === 'pendiente' && (
        <div
          role="status"
          className="card"
          style={{ background: '#FEF3C7', borderColor: '#F59E0B', marginBlockEnd: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}
        >
          <AlertCircle size={22} color="#92400E" aria-hidden="true" />
          <div>
            <strong>Validación de tarifa en proceso:</strong> Tu categoría «{user.categoria_tarifa}» está pendiente de revisión por Tesorería. Mientras tanto puedes <Link to="/app/cuenta">verificar o actualizar tu constancia</Link>.
          </div>
        </div>
      )}

      {user?.estatus_validacion === 'rechazado' && (
        <div
          role="alert"
          className="card"
          style={{ background: '#FEE2E2', borderColor: '#EF4444', marginBlockEnd: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}
        >
          <AlertCircle size={22} color="#991B1B" aria-hidden="true" />
          <div>
            <strong>Constancia rechazada:</strong> {user.motivo_rechazo || 'Sube un documento vigente.'}{' '}
            <Link to="/app/cuenta">Actualizar documento en Mi Cuenta</Link>.
          </div>
        </div>
      )}

      {paymentsData?.pricing?.beneficioSocioActivo && (
        <div
          className="card"
          style={{
            background: '#F0FDF4',
            borderColor: '#16A34A',
            marginBlockEnd: '1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <Award size={22} color="#166534" aria-hidden="true" />
            <div>
              <strong>Membresía de Socio Activo COLMEXEPI vigente</strong>
              <div style={{ fontSize: '0.88rem', color: '#166534' }}>
                Tus resúmenes científicos aceptados están <strong>exentos de pago ($0 MXN)</strong>.
                {user?.socio_vigencia_hasta && ` Vigencia anual hasta el ${String(user.socio_vigencia_hasta).slice(0, 10)}.`}
              </div>
            </div>
          </div>
          {user?.credencial_socio_emitida_at ? (
            <a href="/api/app/account/credencial/pdf" target="_blank" rel="noreferrer" className="btn btn-olive btn-sm">
              <Download size={15} aria-hidden="true" /> Descargar Credencial de Socio (PDF)
            </a>
          ) : (
            <span className="badge badge-navy">Credencial pendiente de emisión en Conciliación</span>
          )}
        </div>
      )}

      {acceptedUnpaid.length > 0 && (
        <div
          className="card"
          style={{ background: '#DCFCE7', borderColor: '#16A34A', marginBlockEnd: '1.25rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <CheckCircle2 size={22} color="#166534" aria-hidden="true" />
            <div>
              <strong>¡Tienes {acceptedUnpaid.length} trabajo(s) aceptado(s) listo(s) para pago!</strong>
              <div style={{ fontSize: '0.88rem' }}>Completa el pago correspondiente para confirmar tu participación en el programa.</div>
            </div>
          </div>
          <Link to="/app/pagos?tab=resumenes" className="btn btn-primary btn-sm">
            Ir a Pagar Resúmenes
          </Link>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Resúmenes registrados</div>
          <div className="kpi-value">{abstracts.length}</div>
          <Link to="/app/resumenes" style={{ fontSize: '0.85rem' }}>Ver mis resúmenes →</Link>
        </div>
        <div className="kpi-card">
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Trabajos aceptados</div>
          <div className="kpi-value">{abstracts.filter((a) => a.estatus === 'aceptado').length}</div>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Dictamen del Comité Científico</span>
        </div>
        <div className="kpi-card">
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total pagado</div>
          <div className="kpi-value">${Number(paymentsData?.kpis?.totalPagado || 0).toLocaleString('es-MX')} MXN</div>
          <Link to="/app/pagos?tab=realizados" style={{ fontSize: '0.85rem' }}>Historial y CFDI 4.0 →</Link>
        </div>
        <div className="kpi-card">
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Tickets PDF disponibles</div>
          <div className="kpi-value">{validatedPayments.length}</div>
          <Link to="/app/pagos?tab=realizados" style={{ fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <Download size={14} aria-hidden="true" /> Descargar Ticket PDF
          </Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
        <div className="card">
          <h3>Enviar Propuesta</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            Captura tu título (máximo 200 palabras), el contenido de tu propuesta (máximo 300 palabras) y tu autorización de difusión posterior al evento.
          </p>
          <Link to="/app/resumenes/crear" className="btn btn-primary">
            <FilePlus2 size={18} aria-hidden="true" /> Enviar propuesta
          </Link>
        </div>
        <div className="card">
          <h3>Tarifa Aplicable</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            Inscripción aplicable actual: <strong>${paymentsData?.pricing?.inscripcionMxn ?? '—'} MXN</strong> • Por resumen aceptado: <strong>${paymentsData?.pricing?.porResumenMxn ?? '—'} MXN</strong>.
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link to="/app/pagos?tab=inscripcion" className="btn btn-olive btn-sm">
              <CreditCard size={16} aria-hidden="true" /> Pagar inscripción
            </Link>
            <Link to="/app/resumenes" className="btn btn-outline btn-sm">
              <FileText size={16} aria-hidden="true" /> Mis resúmenes
            </Link>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
