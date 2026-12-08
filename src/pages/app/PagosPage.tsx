import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Award, Building2, Download, FileText, Landmark, Receipt, Upload } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';

export function PagosPage() {
  const { refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'resumenes';

  const [abstracts, setAbstracts] = useState<any[]>([]);
  const [paymentsData, setPaymentsData] = useState<any>(null);
  const [datosBancarios, setDatosBancarios] = useState<any>(null);
  const [selectedAbstractIds, setSelectedAbstractIds] = useState<string[]>([]);

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [offlineForm, setOfflineForm] = useState({
    tipo_pago: 'inscripcion' as 'inscripcion' | 'resumenes',
    metodo_pago: 'spei' as 'spei' | 'en_sitio',
    monto_mxn: '',
    referencia_externa: ''
  });
  const [voucherFile, setVoucherFile] = useState<File | null>(null);

  const [cfdiModalPayment, setCfdiModalPayment] = useState<any | null>(null);
  const [cfdiForm, setCfdiForm] = useState({
    rfc: '',
    razon_social: '',
    regimen_fiscal: '605',
    codigo_postal: '',
    uso_cfdi: 'G03',
    email_facturacion: ''
  });

  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [absRes, payRes, priceRes] = await Promise.all([
        apiFetch<{ abstracts: any[] }>('/api/app/abstracts'),
        apiFetch<any>('/api/app/payments'),
        apiFetch<any>('/api/public/pricing')
      ]);
      setAbstracts(absRes.abstracts);
      setPaymentsData(payRes);
      setDatosBancarios(priceRes.datosBancarios);
      refreshUser().catch(() => {});
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const payableAbstracts = abstracts.filter((a) => a.estatus === 'aceptado' && a.estatus_pago === 'pendiente_pago');
  const waivedAbstracts = abstracts.filter((a) => a.estatus === 'aceptado' && a.estatus_pago === 'exento_socio');
  const beneficioSocioActivo = Boolean(paymentsData?.pricing?.beneficioSocioActivo);
  const porResumenMxn = paymentsData?.pricing?.porResumenMxn ?? 1800;
  const inscripcionMxn = paymentsData?.pricing?.inscripcionMxn ?? 2800;
  const totalResumenesMxn = selectedAbstractIds.length * porResumenMxn;

  const toggleAbstract = (id: string) => {
    setSelectedAbstractIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openVoucherModal = (tipo: 'inscripcion' | 'resumenes', suggestedAmount: number) => {
    setOfflineForm({
      tipo_pago: tipo,
      metodo_pago: 'spei',
      monto_mxn: suggestedAmount > 0 ? String(suggestedAmount) : '',
      referencia_externa: ''
    });
    setVoucherFile(null);
    setVoucherModalOpen(true);
  };

  const handleOfflineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherFile) {
      setFeedback({ ok: false, msg: 'Adjunta el comprobante de transferencia SPEI o pago en sitio (PDF/JPG/PNG).' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('tipo_pago', offlineForm.tipo_pago);
      fd.append('metodo_pago', offlineForm.metodo_pago);
      fd.append('monto_mxn', offlineForm.monto_mxn);
      fd.append('referencia_externa', offlineForm.referencia_externa);
      if (offlineForm.tipo_pago === 'resumenes') {
        fd.append('abstract_ids', JSON.stringify(selectedAbstractIds));
      }
      fd.append('comprobante', voucherFile);

      const res = await apiFetch<{ payment: any }>('/api/app/payments/offline', {
        method: 'POST',
        body: fd
      });
      setVoucherModalOpen(false);
      setVoucherFile(null);
      if (offlineForm.tipo_pago === 'resumenes') {
        setSelectedAbstractIds([]);
      }
      await loadAll();
      setFeedback({
        ok: true,
        msg: `Comprobante registrado con folio ${res.payment.folio_pago}. Queda en estatus "por_autorizar" hasta que Tesorería lo valide en Conciliación y habilite tu Ticket PDF.`
      });
      setSearchParams({ tab: 'realizados' });
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Error al subir comprobante.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCfdiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfdiModalPayment) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/app/invoices', {
        method: 'POST',
        body: JSON.stringify({
          payment_id: cfdiModalPayment.id,
          ...cfdiForm
        })
      });
      setCfdiModalPayment(null);
      await loadAll();
      setFeedback({ ok: true, msg: 'Solicitud de factura CFDI 4.0 enviada a Tesorería para su timbrado en Conciliación.' });
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Error al guardar datos fiscales.' });
    } finally {
      setBusy(false);
    }
  };

  const renderSpeiCard = () =>
    datosBancarios && (
      <div className="card" style={{ background: 'var(--canvas)', borderLeft: '4px solid var(--gold)' }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBlockEnd: '0.65rem' }}>
          <Landmark size={18} color="#1F3322" aria-hidden="true" /> Datos para Transferencia Bancaria (SPEI)
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.5rem', fontSize: '0.92rem' }}>
          <div><strong>Banco:</strong> {datosBancarios.banco}</div>
          <div><strong>Beneficiario:</strong> {datosBancarios.beneficiario}</div>
          <div><strong>CLABE Interbancaria:</strong> <code>{datosBancarios.clabe}</code></div>
          <div><strong>Cuenta:</strong> <code>{datosBancarios.cuenta}</code></div>
        </div>
        <p style={{ margin: '0.65rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {datosBancarios.referenciaInstruccion}. Una vez realizada la transferencia, adjunta tu comprobante para que Tesorería lo valide en Conciliación.
        </p>
      </div>
    );

  return (
    <DashboardLayout mode="app">
      <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>Pagos por Transferencia, Tickets PDF y Facturación CFDI 4.0</h1>
      <p style={{ color: 'var(--text-muted)', marginBlockEnd: '1rem' }}>
        Realiza tu pago mediante transferencia bancaria SPEI o en sitio, adjunta tu comprobante y descarga tu Ticket de acceso en PDF y factura CFDI 4.0 tras validación en Conciliación.
      </p>

      {feedback && (
        <div
          role="status"
          className="card"
          style={{
            marginBlockEnd: '1rem',
            background: feedback.ok ? '#DCFCE7' : '#FEE2E2',
            borderColor: feedback.ok ? '#16A34A' : '#EF4444',
            color: feedback.ok ? '#166534' : '#991B1B'
          }}
        >
          {feedback.msg}
        </div>
      )}

      <div className="tablist" role="tablist" aria-label="Secciones de pagos">
        {[
          { id: 'resumenes', label: 'Pagar resúmenes' },
          { id: 'inscripcion', label: 'Pagar inscripción' },
          { id: 'sitio', label: 'Datos SPEI y pago en sitio' },
          { id: 'realizados', label: 'Pagos realizados y CFDI' }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={activeTab === t.id}
            onClick={() => setSearchParams({ tab: t.id })}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PAGAR RESÚMENES */}
      {activeTab === 'resumenes' && (
        <section className="card" aria-label="Pagar resúmenes aceptados por transferencia">
          <h2>Pago de Resúmenes Aceptados (Transferencia SPEI / En sitio)</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Tarifa aplicable según tu categoría validada: <strong>${porResumenMxn.toLocaleString('es-MX')} MXN</strong> por trabajo aceptado.
          </p>

          {beneficioSocioActivo && (
            <div
              className="card"
              style={{
                background: '#F0FDF4',
                borderColor: '#16A34A',
                color: '#166534',
                marginBlockEnd: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem'
              }}
            >
              <Award size={20} aria-hidden="true" />
              <div>
                <strong>Beneficio exclusivo de Socio Activo COLMEXEPI:</strong> El pago de resúmenes científicos aceptados está <strong>anulado ($0 MXN)</strong>.
                {waivedAbstracts.length > 0 && ` Tienes ${waivedAbstracts.length} trabajo(s) exento(s) automáticamente.`}
              </div>
            </div>
          )}

          {payableAbstracts.length === 0 ? (
            <p style={{ padding: '1rem', background: 'var(--canvas)', borderRadius: '8px' }}>
              {beneficioSocioActivo
                ? 'Como Socio Activo con inscripción vigente, tus trabajos científicos aceptados no requieren pago adicional.'
                : 'No tienes trabajos aceptados pendientes de pago en este momento.'}
            </p>
          ) : (
            <>
              <div style={{ display: 'grid', gap: '0.65rem', marginBlockEnd: '1.25rem' }}>
                {payableAbstracts.map((abs) => (
                  <label
                    key={abs.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.85rem 1rem',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedAbstractIds.includes(abs.id)}
                      onChange={() => toggleAbstract(abs.id)}
                    />
                    <div style={{ flex: 1 }}>
                      <strong>{abs.folio}</strong> — {abs.titulo}
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        Modalidad: {abs.modalidad_asignada?.toUpperCase() || 'ORAL'}
                      </div>
                    </div>
                    <strong>${porResumenMxn.toLocaleString('es-MX')} MXN</strong>
                  </label>
                ))}
              </div>

              <div style={{ marginBlockEnd: '1.25rem' }}>{renderSpeiCard()}</div>

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '1rem', background: 'var(--canvas)', borderRadius: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Total por transferir ({selectedAbstractIds.length} trabajo(s)):
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--navy)' }}>
                    ${totalResumenesMxn.toLocaleString('es-MX')} MXN
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || selectedAbstractIds.length === 0}
                  onClick={() => openVoucherModal('resumenes', totalResumenesMxn)}
                >
                  <Upload size={18} aria-hidden="true" />
                  Subir comprobante por ${totalResumenesMxn.toLocaleString('es-MX')} MXN
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: PAGAR INSCRIPCIÓN */}
      {activeTab === 'inscripcion' && (
        <section className="card" aria-label="Pago de inscripción por transferencia">
          <h2>Pago de Inscripción al Congreso (Transferencia SPEI / En sitio)</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Para asistentes sin trabajo o inscripción general al Primer Congreso Mexicano de Epidemiología (6–9 abril 2027).
          </p>
          <div style={{ padding: '1.25rem', background: 'var(--canvas)', borderRadius: '10px', border: '1px solid var(--border)', marginBlockEnd: '1.25rem' }}>
            <div>Categoría aplicada: <strong>{paymentsData?.pricing?.categoriaAplicada}</strong></div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--navy)', marginBlockStart: '0.35rem' }}>
              ${inscripcionMxn.toLocaleString('es-MX')} MXN
            </div>
          </div>

          <div style={{ marginBlockEnd: '1.25rem' }}>{renderSpeiCard()}</div>

          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => openVoucherModal('inscripcion', inscripcionMxn)}>
            <Upload size={18} aria-hidden="true" />
            Subir comprobante de inscripción (${inscripcionMxn.toLocaleString('es-MX')} MXN)
          </button>
        </section>
      )}

      {/* TAB 3: DATOS SPEI Y PAGO EN SITIO */}
      {activeTab === 'sitio' && (
        <section className="card" aria-label="Transferencia SPEI y sedes físicas">
          <h2>Transferencia Bancaria SPEI y Sedes de Pago en Sitio</h2>
          <div style={{ display: 'grid', gap: '1rem', marginBlockEnd: '1.5rem' }}>
            {renderSpeiCard()}
            {datosBancarios && (
              <div className="card" style={{ background: 'var(--canvas)' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Building2 size={18} aria-hidden="true" /> Sedes Físicas de Recepción
                </h3>
                <ul style={{ margin: 0, paddingInlineStart: '1.2rem', fontSize: '0.9rem' }}>
                  {(datosBancarios.sedesFisicas || []).map((s: string) => (
                    <li key={s} style={{ marginBlockEnd: '0.4rem' }}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <button type="button" className="btn btn-primary" onClick={() => openVoucherModal('inscripcion', inscripcionMxn)}>
            <Upload size={18} aria-hidden="true" /> Subir comprobante SPEI o recibo en sitio
          </button>
        </section>
      )}

      {/* TAB 4: PAGOS REALIZADOS Y CFDI 4.0 */}
      {activeTab === 'realizados' && (
        <section aria-label="Pagos realizados y facturación">
          <div className="kpi-grid">
            <div className="kpi-card">
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total pagado (validado)</div>
              <div className="kpi-value">${Number(paymentsData?.kpis?.totalPagado || 0).toLocaleString('es-MX')} MXN</div>
            </div>
            <div className="kpi-card">
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Por autorizar en conciliación</div>
              <div className="kpi-value">${Number(paymentsData?.kpis?.porAutorizar || 0).toLocaleString('es-MX')} MXN</div>
            </div>
            <div className="kpi-card">
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total general</div>
              <div className="kpi-value">${Number(paymentsData?.kpis?.totalGeneral || 0).toLocaleString('es-MX')} MXN</div>
            </div>
          </div>

          <div className="table-wrapper responsive-stack" tabIndex={0} role="region" aria-labelledby="pagos-hist-caption">
            <table className="data-table">
              <caption id="pagos-hist-caption">Historial de Transferencias, Comprobantes y Facturas CFDI 4.0</caption>
              <thead>
                <tr>
                  <th scope="col">Folio Pago</th>
                  <th scope="col">Concepto</th>
                  <th scope="col">Modalidad</th>
                  <th scope="col">Monto</th>
                  <th scope="col">Comprobante</th>
                  <th scope="col">Estatus</th>
                  <th scope="col">Ticket PDF</th>
                  <th scope="col">Factura CFDI 4.0</th>
                </tr>
              </thead>
              <tbody>
                {(paymentsData?.payments || []).length === 0 ? (
                  <tr><td colSpan={8}>Aún no tienes transferencias o pagos registrados.</td></tr>
                ) : (
                  (paymentsData?.payments || []).map((p: any) => (
                    <tr key={p.id}>
                      <th scope="row" data-label="Folio Pago">{p.folio_pago}</th>
                      <td data-label="Concepto">{p.tipo_pago === 'resumenes' ? `Resúmenes (${p.abstracts?.length || 0})` : 'Inscripción'}</td>
                      <td data-label="Modalidad">{p.metodo_pago === 'spei' ? 'Transferencia SPEI' : 'En sitio'}</td>
                      <td data-label="Monto">${Number(p.monto_mxn).toLocaleString('es-MX')} MXN</td>
                      <td data-label="Comprobante">
                        {p.comprobante_url ? (
                          <a href={p.comprobante_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                            <Receipt size={14} aria-hidden="true" /> Ver voucher
                          </a>
                        ) : '—'}
                      </td>
                      <td data-label="Estatus">
                        <span className={`badge ${p.estatus === 'validado' ? 'badge-approved' : p.estatus === 'rechazado' ? 'badge-rejected' : 'badge-pending'}`}>
                          {p.estatus}
                        </span>
                      </td>
                      <td data-label="Ticket PDF">
                        {p.estatus === 'validado' && p.ticketPdfUrl ? (
                          <a href={p.ticketPdfUrl} target="_blank" rel="noreferrer" className="btn btn-olive btn-sm">
                            <Download size={15} aria-hidden="true" /> Descargar PDF
                          </a>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Al conciliar</span>
                        )}
                      </td>
                      <td data-label="Factura CFDI 4.0">
                        {p.invoice ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <span className={`badge ${p.invoice.estatus_factura === 'emitida' ? 'badge-approved' : 'badge-navy'}`}>
                              {p.invoice.estatus_factura} ({p.invoice.rfc})
                            </span>
                            {p.invoice.estatus_factura === 'emitida' && (
                              <div style={{ display: 'flex', gap: '0.35rem' }}>
                                <a href={p.invoice.factura_pdf_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                                  <FileText size={14} aria-hidden="true" /> PDF
                                </a>
                                <a href={p.invoice.factura_xml_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                                  XML
                                </a>
                              </div>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setCfdiModalPayment(p);
                              setCfdiForm({
                                rfc: '',
                                razon_social: '',
                                regimen_fiscal: '605',
                                codigo_postal: '',
                                uso_cfdi: 'G03',
                                email_facturacion: ''
                              });
                            }}
                          >
                            Solicitar factura
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Subir Voucher SPEI/Sitio */}
      <ModalDialog open={voucherModalOpen} onClose={() => setVoucherModalOpen(false)} title="Subir Comprobante SPEI o Pago en Sitio">
        <form onSubmit={handleOfflineSubmit}>
          <div className="field">
            <label htmlFor="off-tipo">Concepto de pago</label>
            <select
              id="off-tipo"
              value={offlineForm.tipo_pago}
              onChange={(e) => setOfflineForm({ ...offlineForm, tipo_pago: e.target.value as any })}
              disabled={offlineForm.tipo_pago === 'resumenes' && selectedAbstractIds.length > 0}
            >
              <option value="inscripcion">Inscripción al Congreso</option>
              <option value="resumenes">Pago de Resúmenes Aceptados</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="off-met">Modalidad</label>
            <select id="off-met" value={offlineForm.metodo_pago} onChange={(e) => setOfflineForm({ ...offlineForm, metodo_pago: e.target.value as any })}>
              <option value="spei">Transferencia Bancaria SPEI</option>
              <option value="en_sitio">Pago en Sitio / Caja</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="off-monto">Monto transferido / pagado (MXN) *</label>
            <input
              id="off-monto"
              type="number"
              min={1}
              step="0.01"
              required
              value={offlineForm.monto_mxn}
              onChange={(e) => setOfflineForm({ ...offlineForm, monto_mxn: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="off-ref">Clave de rastreo SPEI / Referencia *</label>
            <input
              id="off-ref"
              required
              placeholder="Ej. BNET01002703150012345"
              value={offlineForm.referencia_externa}
              onChange={(e) => setOfflineForm({ ...offlineForm, referencia_externa: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="off-file">Comprobante (PDF, JPG o PNG, máx. 5 MB) *</label>
            <input
              id="off-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              required
              onChange={(e) => setVoucherFile(e.target.files?.[0] || null)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Subiendo...' : 'Enviar comprobante a Conciliación'}
          </button>
        </form>
      </ModalDialog>

      {/* Modal Datos Fiscales CFDI 4.0 */}
      <ModalDialog open={Boolean(cfdiModalPayment)} onClose={() => setCfdiModalPayment(null)} title="Solicitar Factura CFDI 4.0">
        <form onSubmit={handleCfdiSubmit}>
          <div className="field">
            <label htmlFor="cfdi-rfc">RFC *</label>
            <input id="cfdi-rfc" required maxLength={13} value={cfdiForm.rfc} onChange={(e) => setCfdiForm({ ...cfdiForm, rfc: e.target.value.toUpperCase() })} />
          </div>
          <div className="field">
            <label htmlFor="cfdi-rs">Razón Social *</label>
            <input id="cfdi-rs" required value={cfdiForm.razon_social} onChange={(e) => setCfdiForm({ ...cfdiForm, razon_social: e.target.value })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="cfdi-reg">Régimen Fiscal SAT *</label>
              <select id="cfdi-reg" value={cfdiForm.regimen_fiscal} onChange={(e) => setCfdiForm({ ...cfdiForm, regimen_fiscal: e.target.value })}>
                <option value="605">605 - Sueldos y Salarios</option>
                <option value="612">612 - Personas Físicas Act. Emp.</option>
                <option value="601">601 - General de Ley PM</option>
                <option value="603">603 - Personas Morales sin Fines de Lucro</option>
                <option value="626">626 - RESICO</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="cfdi-cp">Código Postal (5 dígitos) *</label>
              <input id="cfdi-cp" required maxLength={5} pattern="\d{5}" value={cfdiForm.codigo_postal} onChange={(e) => setCfdiForm({ ...cfdiForm, codigo_postal: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="cfdi-uso">Uso de CFDI *</label>
              <select id="cfdi-uso" value={cfdiForm.uso_cfdi} onChange={(e) => setCfdiForm({ ...cfdiForm, uso_cfdi: e.target.value })}>
                <option value="G03">G03 - Gastos en general</option>
                <option value="D10">D10 - Pagos por servicios educativos</option>
                <option value="S01">S01 - Sin efectos fiscales</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="cfdi-mail">Email de facturación *</label>
              <input id="cfdi-mail" type="email" required value={cfdiForm.email_facturacion} onChange={(e) => setCfdiForm({ ...cfdiForm, email_facturacion: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Enviando...' : 'Solicitar factura CFDI 4.0'}
          </button>
        </form>
      </ModalDialog>
    </DashboardLayout>
  );
}
