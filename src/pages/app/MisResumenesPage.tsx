import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, Edit3, Eye, FilePlus2, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { SafeHtml } from '../../components/SafeHtml.tsx';
import { apiFetch } from '../../utils/api.ts';

export function MisResumenesPage() {
  const location = useLocation();
  const flash = (location.state as { flash?: string } | null)?.flash || '';
  const [abstracts, setAbstracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewItem, setViewItem] = useState<any | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ abstracts: any[] }>('/api/app/abstracts');
      setAbstracts(data.abstracts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar resúmenes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id: string, folio: string) => {
    if (!window.confirm(`¿Eliminar el resumen ${folio}? Esta acción no se puede deshacer.`)) return;
    try {
      await apiFetch(`/api/app/abstracts/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No fue posible eliminar.');
    }
  };

  const statusBadge = (est: string) => {
    const map: Record<string, { cls: string; label: string }> = {
      borrador: { cls: 'badge-draft', label: 'Borrador' },
      en_revision: { cls: 'badge-navy', label: 'En revisión' },
      correcciones: { cls: 'badge-pending', label: 'Con correcciones' },
      aceptado: { cls: 'badge-approved', label: 'Aceptado' },
      rechazado: { cls: 'badge-rejected', label: 'Rechazado' }
    };
    const item = map[est] || { cls: 'badge-draft', label: est };
    return <span className={`badge ${item.cls}`}>{item.label}</span>;
  };

  const payBadge = (est: string) => {
    const map: Record<string, { cls: string; label: string }> = {
      no_aplica: { cls: 'badge-draft', label: 'No aplica' },
      pendiente_pago: { cls: 'badge-pending', label: 'Pendiente pago' },
      en_validacion: { cls: 'badge-navy', label: 'En validación' },
      pagado: { cls: 'badge-approved', label: 'Pagado' },
      exento_socio: { cls: 'badge-approved', label: 'Exento (Socio)' }
    };
    const item = map[est] || { cls: 'badge-draft', label: est };
    return <span className={`badge ${item.cls}`}>{item.label}</span>;
  };

  return (
    <DashboardLayout mode="app">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBlockEnd: '1.25rem' }}>
        <div>
          <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.25rem' }}>Mis Propuestas</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            Consulta el estatus de dictamen doble ciego, exporta en PDF o edita borradores y correcciones.
          </p>
        </div>
        <Link to="/app/resumenes/crear" className="btn btn-primary">
          <FilePlus2 size={18} aria-hidden="true" /> Enviar nueva propuesta
        </Link>
      </div>

      {flash && (
        <p
          role="status"
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            background: '#DCFCE7',
            color: '#166534',
            border: '1px solid #86EFAC',
            marginBlockEnd: '1rem'
          }}
        >
          {flash}
        </p>
      )}
      {error && <p role="alert" style={{ color: '#991B1B' }}>{error}</p>}

      <div className="table-wrapper responsive-stack" tabIndex={0} role="region" aria-labelledby="mis-resumenes-caption">
        <table className="data-table">
          <caption id="mis-resumenes-caption">Listado de propuestas registradas ({abstracts.length})</caption>
          <thead>
            <tr>
              <th scope="col">Folio</th>
              <th scope="col">Título</th>
              <th scope="col">Ponente / Autores</th>
              <th scope="col">Palabras</th>
              <th scope="col">Uso posterior</th>
              <th scope="col">Fecha</th>
              <th scope="col">Estatus</th>
              <th scope="col">Estatus Pago</th>
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9}>Cargando propuestas...</td>
              </tr>
            ) : abstracts.length === 0 ? (
              <tr>
                <td colSpan={9}>Aún no tienes propuestas registradas. Haz clic en «Enviar nueva propuesta».</td>
              </tr>
            ) : (
              abstracts.map((abs) => {
                const ponente = (abs.authors || []).find((a: any) => a.es_ponente) || abs.authors?.[0];
                const colabs = Math.max(0, (abs.authors?.length || 1) - 1);
                return (
                  <tr key={abs.id}>
                    <th scope="row" data-label="Folio" style={{ whiteSpace: 'nowrap', fontWeight: 700, color: 'var(--navy)' }}>
                      {abs.folio}
                    </th>
                    <td data-label="Título" style={{ minInlineSize: '210px' }}>
                      <strong>{abs.titulo}</strong>
                      {abs.modalidad_asignada && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--olive-dark)', fontWeight: 600 }}>
                          Modalidad: {abs.modalidad_asignada.toUpperCase()}
                        </div>
                      )}
                    </td>
                    <td data-label="Ponente / Autores">
                      <div>
                        {ponente ? `${ponente.profesion ? `${ponente.profesion} ` : ''}${ponente.nombre} ${ponente.apellidos}` : '—'}
                      </div>
                      {colabs > 0 && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>+{colabs} coautor(es)</div>
                      )}
                    </td>
                    <td data-label="Palabras" style={{ whiteSpace: 'nowrap' }}>{abs.conteo_palabras} / 300</td>
                    <td data-label="Uso posterior">
                      <span className={`badge ${abs.autoriza_difusion_posterior ? 'badge-approved' : 'badge-draft'}`}>
                        {abs.autoriza_difusion_posterior ? 'Sí autoriza' : 'No autoriza'}
                      </span>
                    </td>
                    <td data-label="Fecha" style={{ whiteSpace: 'nowrap' }}>
                      {String(abs.created_at || '').slice(0, 10)}
                    </td>
                    <td data-label="Estatus">{statusBadge(abs.estatus)}</td>
                    <td data-label="Estatus Pago">{payBadge(abs.estatus_pago)}</td>
                    <td data-label="Acciones">
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setViewItem(abs)}
                          aria-label={`Ver detalle de ${abs.folio}`}
                        >
                          <Eye size={15} aria-hidden="true" /> Ver
                        </button>
                        {['borrador', 'correcciones'].includes(abs.estatus) && (
                          <Link
                            to={`/app/resumenes/${abs.id}/editar`}
                            className="btn btn-outline btn-sm"
                            aria-label={`Editar ${abs.folio}`}
                          >
                            <Edit3 size={15} aria-hidden="true" /> Editar
                          </Link>
                        )}
                        <a
                          href={`/api/app/abstracts/${abs.id}/pdf`}
                          className="btn btn-outline btn-sm"
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Exportar PDF de ${abs.folio}`}
                        >
                          <Download size={15} aria-hidden="true" /> PDF
                        </a>
                        {['borrador', 'rechazado'].includes(abs.estatus) && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ color: '#991B1B' }}
                            onClick={() => handleDelete(abs.id, abs.folio)}
                            aria-label={`Eliminar ${abs.folio}`}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={Boolean(viewItem)}
        onClose={() => setViewItem(null)}
        title={viewItem ? `${viewItem.folio} — Vista completa del resumen` : 'Resumen'}
        wide
      >
        {viewItem && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div>
              <h2 style={{ marginBlockEnd: '0.35rem' }}>{viewItem.titulo}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBlockStart: '0.4rem' }}>
                <span className="badge badge-navy">{viewItem.conteo_palabras} / 300 palabras</span>
                <span className={`badge ${viewItem.autoriza_difusion_posterior ? 'badge-approved' : 'badge-draft'}`}>
                  {viewItem.autoriza_difusion_posterior ? 'Autoriza uso posterior al evento' : 'No autoriza uso posterior al evento'}
                </span>
              </div>
            </div>

            {viewItem.comentarios_comite && (
              <div className="card" style={{ background: '#FEF9EC', borderColor: '#B89D67' }}>
                <strong>Retroalimentación del Comité Científico:</strong>
                <p style={{ margin: '0.35rem 0 0' }}>{viewItem.comentarios_comite}</p>
              </div>
            )}

            {Array.isArray(viewItem.authors) && viewItem.authors.length > 0 && (
              <div>
                <h3>Autores y Coautores</h3>
                <ul>
                  {viewItem.authors.map((a: any) => (
                    <li key={a.id}>
                      {a.profesion} {a.nombre} {a.apellidos} — {a.institucion} ({a.rol})
                      {a.es_ponente && <strong> [Persona Ponente]</strong>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3>Contenido de la propuesta</h3>
              <SafeHtml html={viewItem.introduccion} />
              {viewItem.metodos && (
                <>
                  <h3>Métodos</h3>
                  <SafeHtml html={viewItem.metodos} />
                </>
              )}
              {viewItem.resultados && (
                <>
                  <h3>Resultados</h3>
                  <SafeHtml html={viewItem.resultados} />
                </>
              )}
              {viewItem.conclusiones && (
                <>
                  <h3>Conclusiones</h3>
                  <SafeHtml html={viewItem.conclusiones} />
                </>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </DashboardLayout>
  );
}
