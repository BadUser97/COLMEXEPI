import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, Eye, XCircle } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { apiFetch } from '../../utils/api.ts';

export function AdminSolicitudesPage() {
  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [splitUser, setSplitUser] = useState<any | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const data = await apiFetch<{ solicitudes: any[] }>('/api/admin/solicitudes');
      setSolicitudes(data.solicitudes);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (estatus_validacion: 'aprobado' | 'rechazado') => {
    if (!splitUser) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; socio_activated?: boolean; waived_abstracts?: number }>(
        `/api/admin/solicitudes/${splitUser.id}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({ estatus_validacion, motivo_rechazo: motivoRechazo })
        }
      );
      setSplitUser(null);
      setMotivoRechazo('');
      await load();
      setMsg({
        ok: true,
        text: res.socio_activated
          ? `Solicitud aprobada. Por contar con pago de inscripción validado, el congresista pasó a Socio Activo COLMEXEPI y se exentaron ${res.waived_abstracts || 0} resumen(es).`
          : `Solicitud marcada como ${estatus_validacion.toUpperCase()} y notificada por correo.`
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al procesar decisión.' });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueCredential = async (userId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; user: any }>(
        `/api/admin/socios/${userId}/credencial`,
        { method: 'POST' }
      );
      setSplitUser((prev: any) => (prev ? { ...prev, ...res.user } : prev));
      await load();
      setMsg({
        ok: true,
        text: `Credencial anual emitida (${res.user.socio_folio}, vigencia hasta ${String(res.user.socio_vigencia_hasta).slice(0, 10)}) y notificada por correo.`
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al generar credencial.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout mode="admin">
      <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>Aprobación de Solicitudes de Ingreso y Tarifas</h1>
      <p style={{ color: 'var(--text-muted)', marginBlockEnd: '1.25rem' }}>
        Inspecciona en el Visor Dividido la credencial de estudiante, cédula o constancia de socio COLMEXEPI.
      </p>

      {msg && (
        <div role="status" className="card" style={{ marginBlockEnd: '1rem', background: msg.ok ? '#DCFCE7' : '#FEE2E2', color: msg.ok ? '#166534' : '#991B1B' }}>
          {msg.text}
        </div>
      )}

      <div className="table-wrapper responsive-stack" tabIndex={0} role="region" aria-labelledby="sol-cap">
        <table className="data-table">
          <caption id="sol-cap">Solicitudes de validación de categoría y tarifa ({solicitudes.length})</caption>
          <thead>
            <tr>
              <th scope="col">Solicitante</th>
              <th scope="col">Institución</th>
              <th scope="col">Categoría</th>
              <th scope="col">Estatus</th>
              <th scope="col">Documento</th>
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {solicitudes.map((u) => (
              <tr key={u.id}>
                <th scope="row" data-label="Solicitante">
                  <strong>{u.nombre} {u.apellido_paterno}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{u.email}</div>
                </th>
                <td data-label="Institución">{u.institucion}</td>
                <td data-label="Categoría"><span className="badge badge-navy">{u.categoria_tarifa}</span></td>
                <td data-label="Estatus">
                  <span className={`badge ${u.estatus_validacion === 'aprobado' ? 'badge-approved' : u.estatus_validacion === 'rechazado' ? 'badge-rejected' : 'badge-pending'}`}>
                    {u.estatus_validacion}
                  </span>
                </td>
                <td data-label="Documento">{u.documento_url ? 'Adjunto' : 'Sin archivo'}</td>
                <td data-label="Acciones">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setSplitUser(u);
                      setMotivoRechazo(u.motivo_rechazo || '');
                    }}
                  >
                    <Eye size={15} aria-hidden="true" /> Inspeccionar (Split Modal)
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Visor Dividido (Split Modal) */}
      <ModalDialog
        open={Boolean(splitUser)}
        onClose={() => setSplitUser(null)}
        title={splitUser ? `Visor Dividido — ${splitUser.nombre} ${splitUser.apellido_paterno}` : 'Inspección'}
        wide
      >
        {splitUser && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
            <div className="card">
              <h2>Datos del Solicitante</h2>
              <p><strong>Nombre:</strong> {splitUser.nombre} {splitUser.apellido_paterno} {splitUser.apellido_materno}</p>
              <p><strong>Correo:</strong> {splitUser.email}</p>
              <p><strong>Institución:</strong> {splitUser.institucion}</p>
              <p><strong>Categoría solicitada:</strong> <span className="badge badge-navy">{splitUser.categoria_tarifa}</span></p>
              <p><strong>Estatus actual:</strong> <span className="badge badge-gold">{splitUser.estatus_validacion}</span></p>

              <div className="field" style={{ marginBlockStart: '1rem' }}>
                <label htmlFor="motivo-rechazo">Motivo específico (obligatorio si se rechaza)</label>
                <textarea
                  id="motivo-rechazo"
                  rows={3}
                  value={motivoRechazo}
                  onChange={(e) => setMotivoRechazo(e.target.value)}
                  placeholder="Ej. Credencial sin resello vigente para 2027..."
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                <button type="button" className="btn btn-olive" disabled={busy} onClick={() => decide('aprobado')}>
                  <CheckCircle2 size={17} aria-hidden="true" /> Aprobar tarifa
                </button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => decide('rechazado')}>
                  <XCircle size={17} aria-hidden="true" /> Rechazar con motivo
                </button>
              </div>

              {splitUser.estatus_validacion === 'aprobado' && splitUser.categoria_tarifa === 'socio_activo' && (
                <div style={{ marginBlockStart: '1rem', padding: '0.85rem', borderRadius: '8px', background: '#F0FDF4', border: '1px solid #16A34A' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, color: '#166534', marginBlockEnd: '0.35rem' }}>
                    <Award size={16} aria-hidden="true" /> Credencial de Socio Activo (Anual)
                  </div>
                  {splitUser.has_inscripcion_validada ? (
                    <>
                      <div style={{ fontSize: '0.84rem', color: '#166534', marginBlockEnd: '0.55rem' }}>
                        Folio: <strong>{splitUser.socio_folio || 'Se asignará al emitir'}</strong>
                        {splitUser.socio_vigencia_hasta &&
                          ` • Vigencia: ${String(splitUser.socio_vigencia_desde).slice(0, 10)} al ${String(splitUser.socio_vigencia_hasta).slice(0, 10)}`}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <button
                          type="button"
                          className="btn btn-olive btn-sm"
                          disabled={busy}
                          onClick={() => handleIssueCredential(splitUser.id)}
                        >
                          <Award size={14} aria-hidden="true" />
                          {splitUser.credencial_socio_emitida_at ? 'Reemitir credencial anual' : 'Generar credencial de socio'}
                        </button>
                        {splitUser.credencial_socio_emitida_at && (
                          <a
                            href={`/api/admin/socios/${splitUser.id}/credencial/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-outline btn-sm"
                          >
                            <Download size={14} aria-hidden="true" /> Descargar Credencial PDF
                          </a>
                        )}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      El congresista aún no cuenta con un pago de inscripción validado en Conciliación para emitir la credencial anual.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="card" style={{ background: 'var(--canvas)' }}>
              <h2>Documento Comprobatorio</h2>
              {!splitUser.documento_url ? (
                <p style={{ color: 'var(--text-muted)' }}>El solicitante no ha adjuntado constancia o credencial.</p>
              ) : splitUser.documento_url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  title={`Documento de ${splitUser.nombre}`}
                  src={splitUser.documento_url}
                  style={{ width: '100%', height: '420px', border: '1px solid var(--border)', borderRadius: '6px', background: '#fff' }}
                />
              ) : (
                <img
                  src={splitUser.documento_url}
                  alt={`Constancia de ${splitUser.nombre}`}
                  style={{ width: '100%', maxHeight: '420px', objectFit: 'contain', borderRadius: '6px' }}
                />
              )}
              {splitUser.documento_url && (
                <a href={splitUser.documento_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm" style={{ marginBlockStart: '0.75rem' }}>
                  Abrir archivo en nueva pestaña
                </a>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </DashboardLayout>
  );
}
