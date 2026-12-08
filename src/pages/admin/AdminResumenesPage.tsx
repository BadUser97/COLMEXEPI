import { useEffect, useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { SafeHtml } from '../../components/SafeHtml.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';

export function AdminResumenesPage() {
  const { user } = useAuth();
  const [abstracts, setAbstracts] = useState<any[]>([]);
  const [evaluators, setEvaluators] = useState<any[]>([]);
  const [doubleBlind, setDoubleBlind] = useState(true);

  const [evalModal, setEvalModal] = useState<any | null>(null);
  const [assignModal, setAssignModal] = useState<any | null>(null);
  const [selectedEvaluators, setSelectedEvaluators] = useState<string[]>([]);

  const [rubric, setRubric] = useState({
    score_relevancia: 5,
    score_metodologia: 5,
    score_resultados: 4,
    score_conclusiones: 5,
    modalidad_sugerida: 'oral',
    observaciones: ''
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await apiFetch<{ abstracts: any[]; doubleBlind: boolean }>('/api/admin/abstracts');
      setAbstracts(res.abstracts);
      setDoubleBlind(res.doubleBlind);
      if (user?.role === 'super_admin') {
        const evRes = await apiFetch<{ evaluators: any[] }>('/api/admin/evaluators');
        setEvaluators(evRes.evaluators);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openEvaluate = async (id: string) => {
    try {
      const res = await apiFetch<{ abstract: any }>(`/api/admin/abstracts/${id}`);
      setEvalModal(res.abstract);
      const rev = res.abstract.myReview;
      setRubric({
        score_relevancia: rev?.score_relevancia || 5,
        score_metodologia: rev?.score_metodologia || 5,
        score_resultados: rev?.score_resultados || 4,
        score_conclusiones: rev?.score_conclusiones || 5,
        modalidad_sugerida: rev?.modalidad_sugerida || 'oral',
        observaciones: rev?.observaciones || ''
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'No se pudo cargar el resumen.' });
    }
  };

  const submitReview = async (resolucion?: 'aceptado' | 'correcciones' | 'rechazado') => {
    if (!evalModal) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(`/api/admin/abstracts/${evalModal.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ ...rubric, resolucion })
      });
      setEvalModal(null);
      await load();
      setMsg({
        ok: true,
        text: resolucion
          ? `Dictamen "${resolucion.toUpperCase()}" emitido y notificado por correo.`
          : 'Calificación de rúbrica guardada.'
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al guardar dictamen.' });
    } finally {
      setBusy(false);
    }
  };

  const submitAssign = async () => {
    if (!assignModal) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(`/api/admin/abstracts/${assignModal.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ evaluator_ids: selectedEvaluators })
      });
      setAssignModal(null);
      await load();
      setMsg({ ok: true, text: 'Revisores asignados correctamente.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al asignar revisores.' });
    } finally {
      setBusy(false);
    }
  };

  const avg = (
    (Number(rubric.score_relevancia) +
      Number(rubric.score_metodologia) +
      Number(rubric.score_resultados) +
      Number(rubric.score_conclusiones)) /
    4
  ).toFixed(2);

  return (
    <DashboardLayout mode="admin">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBlockEnd: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.25rem' }}>Dictamen Doble Ciego de Papers</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            {doubleBlind
              ? 'Modo Evaluador activo: nombres, correos e instituciones de autores omitidos a nivel servidor.'
              : 'Vista Super Admin: asignación de hasta 2 revisores y resolución editorial.'}
          </p>
        </div>
        <span className="badge badge-approved">
          <ShieldCheck size={15} aria-hidden="true" /> Doble Ciego Protegido
        </span>
      </div>

      {msg && (
        <div
          role="status"
          className="card"
          style={{
            marginBlockEnd: '1rem',
            background: msg.ok ? '#DCFCE7' : '#FEE2E2',
            color: msg.ok ? '#166534' : '#991B1B'
          }}
        >
          {msg.text}
        </div>
      )}

      <div className="table-wrapper responsive-stack" tabIndex={0} role="region" aria-labelledby="admin-abs-cap">
        <table className="data-table">
          <caption id="admin-abs-cap">Trabajos científicos para evaluación ({abstracts.length})</caption>
          <thead>
            <tr>
              <th scope="col">Folio</th>
              <th scope="col">Título {doubleBlind ? '(Anonimizado)' : ''}</th>
              {!doubleBlind && <th scope="col">Congresista</th>}
              <th scope="col">Eje Temático</th>
              <th scope="col">Estatus</th>
              {!doubleBlind && <th scope="col">Revisores</th>}
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {abstracts.length === 0 ? (
              <tr>
                <td colSpan={doubleBlind ? 5 : 7} style={{ color: 'var(--text-muted)' }}>
                  No hay trabajos científicos asignados o enviados para mostrar en esta bandeja.
                </td>
              </tr>
            ) : (
              abstracts.map((a) => (
                <tr key={a.id}>
                  <th scope="row" data-label="Folio">{a.folio}</th>
                  <td data-label="Título">
                    <strong>{a.titulo}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{a.conteo_palabras} palabras</div>
                  </td>
                  {!doubleBlind && (
                    <td data-label="Congresista">
                      <div>{a.autor_usuario || '—'}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{a.autor_email}</div>
                    </td>
                  )}
                  <td data-label="Eje">{a.eje_nombre || '—'}</td>
                  <td data-label="Estatus">
                    <span className={`badge ${a.estatus === 'aceptado' ? 'badge-approved' : a.estatus === 'rechazado' ? 'badge-rejected' : a.estatus === 'correcciones' ? 'badge-pending' : 'badge-navy'}`}>
                      {a.estatus}
                    </span>
                  </td>
                  {!doubleBlind && (
                    <td data-label="Revisores">
                      {(a.reviews || []).length === 0 ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Sin asignar</span>
                      ) : (
                        (a.reviews || []).map((r: any) => (
                          <div key={r.id} style={{ fontSize: '0.8rem' }}>
                            {r.evaluator_name} ({r.estatus_revision}{r.promedio ? ` • ${r.promedio}` : ''})
                          </div>
                        ))
                      )}
                    </td>
                  )}
                  <td data-label="Acciones">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => openEvaluate(a.id)}>
                        Evaluar
                      </button>
                      {!doubleBlind && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setAssignModal(a);
                            setSelectedEvaluators((a.reviews || []).map((r: any) => r.evaluator_id));
                          }}
                        >
                          <UserPlus size={14} aria-hidden="true" /> Asignar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de Evaluación Anonimizada */}
      <ModalDialog
        open={Boolean(evalModal)}
        onClose={() => setEvalModal(null)}
        title={evalModal ? `Evaluación Doble Ciego — ${evalModal.folio}` : 'Evaluación'}
        wide
      >
        {evalModal && (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <div className="card" style={{ background: 'var(--canvas)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <span className="badge badge-gold">
                  {doubleBlind ? 'Identidad de autores oculta (Doble Ciego)' : 'Vista Comité / Super Admin'}
                </span>
                <span className={`badge ${evalModal.autoriza_difusion_posterior ? 'badge-approved' : 'badge-draft'}`}>
                  {evalModal.autoriza_difusion_posterior ? 'Autoriza difusión posterior' : 'No autoriza difusión posterior'}
                </span>
              </div>
              <h2 style={{ marginBlockStart: '0.65rem' }}>{evalModal.titulo}</h2>
              {!doubleBlind && Array.isArray(evalModal.abstract_authors) && evalModal.abstract_authors.length > 0 && (
                <div style={{ fontSize: '0.86rem', marginBlockEnd: '0.75rem', padding: '0.6rem', background: '#fff', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <strong>Ponente / Congresista:</strong>{' '}
                  {evalModal.abstract_authors
                    .map((au: any) => `${au.profesion ? `${au.profesion} ` : ''}${au.nombre} ${au.apellidos}${au.es_ponente ? ' (Ponente)' : ''}`)
                    .join(', ')}
                </div>
              )}
              <h3>Contenido de la propuesta</h3>
              <SafeHtml html={evalModal.introduccion} />
              {evalModal.metodos && (
                <>
                  <h3>Métodos</h3>
                  <SafeHtml html={evalModal.metodos} />
                </>
              )}
              {evalModal.resultados && (
                <>
                  <h3>Resultados</h3>
                  <SafeHtml html={evalModal.resultados} />
                </>
              )}
              {evalModal.conclusiones && (
                <>
                  <h3>Conclusiones</h3>
                  <SafeHtml html={evalModal.conclusiones} />
                </>
              )}
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBlockEnd: '0.75rem' }}>
                <h3 style={{ margin: 0 }}>Rúbrica de Calificación (1–5 pts)</h3>
                <span className="badge badge-navy" style={{ fontSize: '0.92rem' }}>Promedio: {avg} / 5.00</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                {[
                  { key: 'score_relevancia', label: 'Relevancia epidemiológica' },
                  { key: 'score_metodologia', label: 'Rigor metodológico' },
                  { key: 'score_resultados', label: 'Claridad de resultados' },
                  { key: 'score_conclusiones', label: 'Coherencia de conclusiones' }
                ].map((c) => (
                  <div className="field" key={c.key}>
                    <label htmlFor={`rub-${c.key}`}>{c.label}</label>
                    <select
                      id={`rub-${c.key}`}
                      value={(rubric as any)[c.key]}
                      onChange={(e) => setRubric({ ...rubric, [c.key]: Number(e.target.value) })}
                    >
                      <option value={5}>5 - Excelente</option>
                      <option value={4}>4 - Muy bueno</option>
                      <option value={3}>3 - Aceptable</option>
                      <option value={2}>2 - Deficiente</option>
                      <option value={1}>1 - Insuficiente</option>
                    </select>
                  </div>
                ))}
              </div>

              <div className="field">
                <label htmlFor="rub-mod">Modalidad recomendada</label>
                <select
                  id="rub-mod"
                  value={rubric.modalidad_sugerida}
                  onChange={(e) => setRubric({ ...rubric, modalidad_sugerida: e.target.value })}
                >
                  <option value="oral">Presentación Oral</option>
                  <option value="cartel">Cartel Científico</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="rub-obs">Retroalimentación al autor</label>
                <textarea
                  id="rub-obs"
                  rows={3}
                  value={rubric.observaciones}
                  onChange={(e) => setRubric({ ...rubric, observaciones: e.target.value })}
                  placeholder="Comentarios metodológicos, sugerencias o motivo de resolución..."
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBlockStart: '1rem' }}>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => submitReview(undefined)}>
                  Solo guardar rúbrica
                </button>
                <button type="button" className="btn btn-olive" disabled={busy} onClick={() => submitReview('aceptado')}>
                  Aprobar trabajo
                </button>
                <button type="button" className="btn btn-gold" disabled={busy} onClick={() => submitReview('correcciones')}>
                  Solicitar correcciones
                </button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitReview('rechazado')}>
                  Rechazar
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Modal Asignar Revisores (super_admin) */}
      <ModalDialog
        open={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title={assignModal ? `Asignar Revisores (Máx. 2) — ${assignModal.folio}` : 'Asignar Revisores'}
      >
        {assignModal && (
          <div>
            <p style={{ color: 'var(--text-muted)' }}>Selecciona hasta 2 evaluadores para {assignModal.folio}:</p>
            <div style={{ display: 'grid', gap: '0.5rem', marginBlockEnd: '1.25rem' }}>
              {evaluators.map((ev) => {
                const checked = selectedEvaluators.includes(ev.id);
                return (
                  <label key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem', border: '1px solid var(--border)', borderRadius: '6px' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && selectedEvaluators.length >= 2}
                      onChange={() =>
                        setSelectedEvaluators((prev) =>
                          prev.includes(ev.id) ? prev.filter((x) => x !== ev.id) : [...prev, ev.id]
                        )
                      }
                    />
                    <div>
                      <strong>{ev.nombre} {ev.apellido_paterno}</strong>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{ev.institucion}</div>
                    </div>
                  </label>
                );
              })}
            </div>
            <button type="button" className="btn btn-primary" disabled={busy || selectedEvaluators.length === 0} onClick={submitAssign}>
              Confirmar asignación
            </button>
          </div>
        )}
      </ModalDialog>
    </DashboardLayout>
  );
}
