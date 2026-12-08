import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Download, Eye, FileText, FileUp, XCircle } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { apiFetch } from '../../utils/api.ts';

export function AdminPagosPage() {
  const [pagos, setPagos] = useState<any[]>([]);
  const [filter, setFilter] = useState<'todos' | 'por_autorizar' | 'validado' | 'cfdi_pendiente'>('todos');
  const [selectedPago, setSelectedPago] = useState<any | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [xmlFile, setXmlFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const data = await apiFetch<{ pagos: any[] }>('/api/admin/pagos');
      setPagos(data.pagos);
      if (selectedPago) {
        const fresh = data.pagos.find((p) => p.id === selectedPago.id);
        if (fresh) setSelectedPago(fresh);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredPagos = useMemo(() => {
    if (filter === 'por_autorizar') return pagos.filter((p) => p.estatus === 'por_autorizar');
    if (filter === 'validado') return pagos.filter((p) => p.estatus === 'validado');
    if (filter === 'cfdi_pendiente') return pagos.filter((p) => p.invoice && p.invoice.estatus_factura === 'solicitada');
    return pagos;
  }, [pagos, filter]);

  const handleValidate = async (id: string, estatus: 'validado' | 'rechazado') => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; socioActivated?: boolean; waivedAbstracts?: number }>(
        `/api/admin/pagos/${id}/validate`,
        {
          method: 'POST',
          body: JSON.stringify({ estatus })
        }
      );
      await load();
      setMsg({
        ok: true,
        text:
          estatus === 'validado'
            ? res.socioActivated
              ? `Transferencia validada y Ticket PDF habilitado. El congresista cambió a Socio Activo COLMEXEPI, se anularon ${res.waivedAbstracts || 0} resumen(es) pendiente(s) y ya puedes emitir su credencial anual.`
              : 'Transferencia validada en conciliación. Ticket PDF habilitado y correo transaccional enviado.'
            : 'Comprobante marcado como rechazado y notificado al congresista.'
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al validar pago.' });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueCredential = async (userId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; user: any; credencial_pdf_url: string }>(
        `/api/admin/socios/${userId}/credencial`,
        { method: 'POST' }
      );
      await load();
      setMsg({
        ok: true,
        text: `Credencial anual emitida (${res.user.socio_folio}, vigencia ${String(res.user.socio_vigencia_desde).slice(0, 10)} al ${String(res.user.socio_vigencia_hasta).slice(0, 10)}) y notificada por correo.`
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al generar credencial de socio.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadCfdi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPago || !pdfFile || !xmlFile) {
      setMsg({ ok: false, text: 'Adjunta ambos archivos (.pdf y .xml).' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('factura_pdf', pdfFile);
      fd.append('factura_xml', xmlFile);
      await apiFetch(`/api/admin/pagos/${selectedPago.id}/factura`, {
        method: 'POST',
        body: fd
      });
      setPdfFile(null);
      setXmlFile(null);
      await load();
      setMsg({ ok: true, text: 'Factura CFDI 4.0 (.pdf y .xml) emitida y notificada al congresista.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al subir factura CFDI.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout mode="admin">
      <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>Conciliación de Transferencias y Facturación CFDI 4.0</h1>
      <p style={{ color: 'var(--text-muted)', marginBlockEnd: '1.25rem' }}>
        Inspecciona comprobantes SPEI/en sitio, valida pagos para habilitar Tickets PDF, emite credenciales anuales de Socio Activo y carga facturas CFDI 4.0 (.pdf y .xml).
      </p>

      {msg && (
        <div role="status" className="card" style={{ marginBlockEnd: '1rem', background: msg.ok ? '#DCFCE7' : '#FEE2E2', color: msg.ok ? '#166534' : '#991B1B' }}>
          {msg.text}
        </div>
      )}

      <div className="tablist" role="tablist" aria-label="Filtrar movimientos de conciliación">
        {[
          { id: 'todos', label: `Todos (${pagos.length})` },
          { id: 'por_autorizar', label: `Por autorizar (${pagos.filter((p) => p.estatus === 'por_autorizar').length})` },
          { id: 'validado', label: `Validados (${pagos.filter((p) => p.estatus === 'validado').length})` },
          { id: 'cfdi_pendiente', label: `CFDI por emitir (${pagos.filter((p) => p.invoice?.estatus_factura === 'solicitada').length})` }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={filter === t.id}
            onClick={() => setFilter(t.id as any)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="table-wrapper responsive-stack" tabIndex={0} role="region" aria-labelledby="admin-pagos-cap">
        <table className="data-table">
          <caption id="admin-pagos-cap">Movimientos para conciliación bancaria y facturación ({filteredPagos.length})</caption>
          <thead>
            <tr>
              <th scope="col">Folio</th>
              <th scope="col">Congresista</th>
              <th scope="col">Concepto / Modalidad</th>
              <th scope="col">Monto</th>
              <th scope="col">Estatus Pago</th>
              <th scope="col">Factura CFDI</th>
              <th scope="col">Conciliación</th>
            </tr>
          </thead>
          <tbody>
            {filteredPagos.length === 0 ? (
              <tr>
                <td colSpan={7}>No hay movimientos en esta categoría.</td>
              </tr>
            ) : (
              filteredPagos.map((p) => (
                <tr key={p.id}>
                  <th scope="row" data-label="Folio">{p.folio_pago}</th>
                  <td data-label="Congresista">
                    <strong>{p.usuario_nombre}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{p.usuario_email}</div>
                  </td>
                  <td data-label="Concepto">
                    {p.tipo_pago === 'resumenes' ? `Resúmenes (${p.abstracts?.length || 0})` : 'Inscripción'} — {p.metodo_pago === 'spei' ? 'SPEI' : 'En sitio'}
                    {p.referencia_externa && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Ref: {p.referencia_externa}</div>}
                  </td>
                  <td data-label="Monto">${Number(p.monto_mxn).toLocaleString('es-MX')} MXN</td>
                  <td data-label="Estatus Pago">
                    <span className={`badge ${p.estatus === 'validado' ? 'badge-approved' : p.estatus === 'rechazado' ? 'badge-rejected' : 'badge-pending'}`}>
                      {p.estatus}
                    </span>
                  </td>
                  <td data-label="Factura CFDI">
                    {p.invoice ? (
                      <span className={`badge ${p.invoice.estatus_factura === 'emitida' ? 'badge-approved' : 'badge-navy'}`}>
                        {p.invoice.estatus_factura} ({p.invoice.rfc})
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Sin solicitud</span>
                    )}
                  </td>
                  <td data-label="Conciliación">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setSelectedPago(p);
                        setPdfFile(null);
                        setXmlFile(null);
                      }}
                    >
                      <Eye size={14} aria-hidden="true" /> Conciliar y Facturar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Visor Dividido de Conciliación y Facturación CFDI 4.0 */}
      <ModalDialog
        open={Boolean(selectedPago)}
        onClose={() => setSelectedPago(null)}
        title={selectedPago ? `Conciliación y CFDI 4.0 — ${selectedPago.folio_pago}` : 'Conciliación'}
        wide
      >
        {selectedPago && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.25rem' }}>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div className="card">
                <h2>Validación del Movimiento</h2>
                <p style={{ margin: '0.25rem 0' }}><strong>Congresista:</strong> {selectedPago.usuario_nombre} ({selectedPago.usuario_email})</p>
                <p style={{ margin: '0.25rem 0' }}><strong>Categoría:</strong> {selectedPago.categoria_tarifa}</p>
                <p style={{ margin: '0.25rem 0' }}><strong>Modalidad:</strong> {selectedPago.metodo_pago === 'spei' ? 'Transferencia SPEI' : 'Pago en sitio'}</p>
                <p style={{ margin: '0.25rem 0' }}><strong>Monto reportado:</strong> ${Number(selectedPago.monto_mxn).toLocaleString('es-MX')} MXN</p>
                <p style={{ margin: '0.25rem 0' }}><strong>Referencia / Rastreo:</strong> {selectedPago.referencia_externa || '—'}</p>
                {selectedPago.abstracts?.length > 0 && (
                  <div style={{ marginBlockStart: '0.5rem' }}>
                    <strong>Resúmenes cubiertos:</strong>
                    <ul style={{ margin: '0.25rem 0 0', paddingInlineStart: '1.2rem', fontSize: '0.86rem' }}>
                      {selectedPago.abstracts.map((a: any) => (
                        <li key={a.id}>{a.folio} — {a.titulo}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBlockStart: '1rem' }}>
                  {selectedPago.estatus !== 'validado' && (
                    <button type="button" className="btn btn-olive" disabled={busy} onClick={() => handleValidate(selectedPago.id, 'validado')}>
                      <CheckCircle2 size={16} aria-hidden="true" /> Validar pago y habilitar Ticket PDF
                    </button>
                  )}
                  {selectedPago.estatus === 'por_autorizar' && (
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleValidate(selectedPago.id, 'rechazado')}>
                      <XCircle size={16} aria-hidden="true" /> Rechazar comprobante
                    </button>
                  )}
                </div>

                {selectedPago.estatus_validacion === 'aprobado' &&
                  ['socio_activo', 'aspirante_socio'].includes(String(selectedPago.categoria_tarifa)) &&
                  (selectedPago.categoria_tarifa === 'socio_activo' ||
                    (selectedPago.tipo_pago === 'inscripcion' && selectedPago.estatus === 'validado')) && (
                    <div
                      style={{
                        marginBlockStart: '1rem',
                        padding: '0.85rem',
                        borderRadius: '8px',
                        background: '#F0FDF4',
                        border: '1px solid #16A34A'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, color: '#166534', marginBlockEnd: '0.35rem' }}>
                        <Award size={16} aria-hidden="true" /> Credencial Oficial de Socio (Vigencia Anual)
                      </div>
                      {selectedPago.socio_folio && selectedPago.socio_vigencia_hasta && (
                        <div style={{ fontSize: '0.84rem', color: '#166534', marginBlockEnd: '0.55rem' }}>
                          Folio: <strong>{selectedPago.socio_folio}</strong> • Vigencia: {String(selectedPago.socio_vigencia_desde).slice(0, 10)} al{' '}
                          {String(selectedPago.socio_vigencia_hasta).slice(0, 10)}
                        </div>
                      )}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <button
                          type="button"
                          className="btn btn-olive btn-sm"
                          disabled={busy}
                          onClick={() => handleIssueCredential(selectedPago.usuario_id)}
                        >
                          <Award size={14} aria-hidden="true" />
                          {selectedPago.credencial_socio_emitida_at ? 'Reemitir credencial anual' : 'Generar credencial de socio'}
                        </button>
                        {selectedPago.credencial_socio_emitida_at && (
                          <a
                            href={`/api/admin/socios/${selectedPago.usuario_id}/credencial/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-outline btn-sm"
                          >
                            <Download size={14} aria-hidden="true" /> Descargar Credencial PDF
                          </a>
                        )}
                      </div>
                    </div>
                  )}
              </div>

              <div className="card" style={{ background: 'var(--canvas)' }}>
                <h2>Facturación CFDI 4.0</h2>
                {!selectedPago.invoice ? (
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    El congresista aún no ha solicitado factura fiscal para este pago.
                  </p>
                ) : (
                  <form onSubmit={handleUploadCfdi}>
                    <div style={{ fontSize: '0.88rem', marginBlockEnd: '0.9rem', display: 'grid', gap: '0.2rem' }}>
                      <div><strong>Estatus CFDI:</strong> <span className="badge badge-navy">{selectedPago.invoice.estatus_factura}</span></div>
                      <div><strong>RFC:</strong> {selectedPago.invoice.rfc}</div>
                      <div><strong>Razón Social:</strong> {selectedPago.invoice.razon_social}</div>
                      <div><strong>Régimen / CP / Uso:</strong> {selectedPago.invoice.regimen_fiscal} • CP {selectedPago.invoice.codigo_postal} • {selectedPago.invoice.uso_cfdi}</div>
                      <div><strong>Email facturación:</strong> {selectedPago.invoice.email_facturacion}</div>
                    </div>

                    {selectedPago.invoice.estatus_factura === 'emitida' && (
                      <div style={{ display: 'flex', gap: '0.5rem', marginBlockEnd: '0.85rem' }}>
                        <a href={selectedPago.invoice.factura_pdf_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                          <FileText size={14} aria-hidden="true" /> Descargar PDF actual
                        </a>
                        <a href={selectedPago.invoice.factura_xml_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                          Descargar XML actual
                        </a>
                      </div>
                    )}

                    <div className="field">
                      <label htmlFor="cfdi-pdf">Archivo PDF de Factura (.pdf) *</label>
                      <input id="cfdi-pdf" type="file" accept=".pdf" required onChange={(e) => setPdfFile(e.target.files?.[0] || null)} />
                    </div>
                    <div className="field">
                      <label htmlFor="cfdi-xml">Archivo XML Timbrado (.xml) *</label>
                      <input id="cfdi-xml" type="file" accept=".xml" required onChange={(e) => setXmlFile(e.target.files?.[0] || null)} />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                      <FileUp size={16} aria-hidden="true" />
                      {busy ? 'Subiendo...' : selectedPago.invoice.estatus_factura === 'emitida' ? 'Reemplazar CFDI (.pdf + .xml)' : 'Emitir factura CFDI (.pdf + .xml)'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="card" style={{ background: 'var(--canvas)' }}>
              <h2>Comprobante de Transferencia / Recibo</h2>
              {!selectedPago.comprobante_url ? (
                <p style={{ color: 'var(--text-muted)' }}>Sin archivo adjunto.</p>
              ) : selectedPago.comprobante_url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  title={`Comprobante ${selectedPago.folio_pago}`}
                  src={selectedPago.comprobante_url}
                  style={{ width: '100%', height: '500px', border: '1px solid var(--border)', borderRadius: '6px', background: '#fff' }}
                />
              ) : (
                <img
                  src={selectedPago.comprobante_url}
                  alt={`Comprobante ${selectedPago.folio_pago}`}
                  style={{ width: '100%', maxHeight: '500px', objectFit: 'contain', borderRadius: '6px' }}
                />
              )}
              {selectedPago.comprobante_url && (
                <a href={selectedPago.comprobante_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm" style={{ marginBlockStart: '0.75rem' }}>
                  Abrir comprobante en nueva pestaña
                </a>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </DashboardLayout>
  );
}
