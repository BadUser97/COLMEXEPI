import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Bold, CheckCircle, Italic, List, ListOrdered, Plus, Save, Send, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';
import { countWordsClient, safeSetHTML, sanitizeHtmlString } from '../../utils/sanitize.ts';

interface AuthorRow {
  localId: string;
  profesion: string;
  nombre: string;
  apellidos: string;
  email: string;
  institucion: string;
  rol: 'principal' | 'coautor';
  es_ponente: boolean;
}

function RichTextField({
  id,
  label,
  value,
  maxWords,
  onChange
}: {
  id: string;
  label: string;
  value: string;
  maxWords: number;
  onChange: (html: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value && document.activeElement !== el) {
      safeSetHTML(el, value);
    }
  }, [value]);

  const syncFromEditor = () => {
    const el = editorRef.current;
    if (!el) return;
    onChange(sanitizeHtmlString(el.innerHTML));
  };

  const exec = (cmd: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false);
    syncFromEditor();
  };

  const currentWords = countWordsClient(value);

  return (
    <div className="field">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
        <label htmlFor={id}>{label}</label>
        <span
          role="status"
          className={`badge ${currentWords > maxWords ? 'badge-rejected' : 'badge-approved'}`}
          style={{ fontSize: '0.82rem' }}
        >
          <CheckCircle size={14} aria-hidden="true" />
          {currentWords} / {maxWords} palabras
        </span>
      </div>
      <div className="rte-box">
        <div className="rte-toolbar" role="toolbar" aria-label={`Formato para ${label}`}>
          <button type="button" onClick={() => exec('bold')} aria-label="Negrita" title="Negrita">
            <Bold size={14} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => exec('italic')} aria-label="Cursiva (nombres científicos)" title="Cursiva">
            <Italic size={14} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => exec('insertUnorderedList')} aria-label="Lista con viñetas" title="Viñetas">
            <List size={14} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => exec('insertOrderedList')} aria-label="Lista numerada" title="Lista numerada">
            <ListOrdered size={14} aria-hidden="true" />
          </button>
        </div>
        <div
          id={id}
          ref={editorRef}
          className="rte-editor"
          style={{ minBlockSize: '200px' }}
          contentEditable
          role="textbox"
          aria-multiline="true"
          onInput={syncFromEditor}
          onPaste={() => requestAnimationFrame(syncFromEditor)}
          onCut={() => requestAnimationFrame(syncFromEditor)}
          onBlur={syncFromEditor}
        />
      </div>
    </div>
  );
}

export function ResumenWizardPage() {
  const { id: editId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [titulo, setTitulo] = useState('');
  const [authors, setAuthors] = useState<AuthorRow[]>([
    {
      localId: 'a-1',
      profesion: 'Dra.',
      nombre: user?.nombre || '',
      apellidos: `${user?.apellido_paterno || ''} ${user?.apellido_materno || ''}`.trim(),
      email: user?.email || '',
      institucion: user?.institucion || '',
      rol: 'principal',
      es_ponente: true
    }
  ]);
  const [contenido, setContenido] = useState('');
  const [autorizaDifusion, setAutorizaDifusion] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId && user) {
      setAuthors((prev) =>
        prev.map((a, idx) =>
          idx === 0 && !a.email && !a.nombre
            ? {
                ...a,
                nombre: user.nombre || '',
                apellidos: `${user.apellido_paterno || ''} ${user.apellido_materno || ''}`.trim(),
                email: user.email || '',
                institucion: user.institucion || ''
              }
            : a
        )
      );
    }
  }, [editId, user]);

  useEffect(() => {
    if (!editId) return;
    apiFetch<{ abstract: any }>(`/api/app/abstracts/${editId}`)
      .then((d) => {
        const a = d.abstract;
        setTitulo(a.titulo || '');
        setContenido(a.introduccion || '');
        setAutorizaDifusion(Boolean(a.autoriza_difusion_posterior));
        if (Array.isArray(a.authors) && a.authors.length > 0) {
          setAuthors(
            a.authors.map((au: any, i: number) => ({
              localId: au.id || `a-${i}`,
              profesion: au.profesion || '',
              nombre: au.nombre || '',
              apellidos: au.apellidos || '',
              email: au.email || '',
              institucion: au.institucion || '',
              rol: au.rol === 'principal' ? 'principal' : 'coautor',
              es_ponente: Boolean(au.es_ponente)
            }))
          );
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Error al cargar la propuesta.'));
  }, [editId]);

  const addAuthor = () => {
    setAuthors([
      ...authors,
      {
        localId: `a-${Date.now()}`,
        profesion: 'Dr.',
        nombre: '',
        apellidos: '',
        email: '',
        institucion: '',
        rol: 'coautor',
        es_ponente: false
      }
    ]);
  };

  const setPonente = (localId: string) => {
    setAuthors(authors.map((a) => ({ ...a, es_ponente: a.localId === localId })));
  };

  const updateAuthor = (localId: string, patch: Partial<AuthorRow>) => {
    setAuthors(authors.map((a) => (a.localId === localId ? { ...a, ...patch } : a)));
  };

  const removeAuthor = (localId: string) => {
    if (authors.length <= 1) return;
    const next = authors.filter((a) => a.localId !== localId);
    if (!next.some((a) => a.es_ponente)) {
      next[0].es_ponente = true;
    }
    setAuthors(next);
  };

  const titleWords = countWordsClient(titulo);
  const bodyWords = countWordsClient(contenido);

  const submitPropuesta = async (mode: 'borrador' | 'en_revision') => {
    setError('');

    const el = document.getElementById('prop-contenido');
    const latestContenido = el ? sanitizeHtmlString(el.innerHTML) : contenido;
    const latestTitleWords = countWordsClient(titulo);
    const latestBodyWords = countWordsClient(latestContenido);

    if (latestTitleWords === 0) {
      setError('Ingresa el título de tu propuesta.');
      return;
    }
    if (latestTitleWords > 200) {
      setError(`El título excede el límite máximo de 200 palabras (actual: ${latestTitleWords}).`);
      return;
    }
    if (authors.length === 0) {
      setError('Debes registrar al menos un autor.');
      return;
    }
    if (authors.filter((a) => a.es_ponente).length !== 1) {
      setError('Selecciona exactamente 1 Persona Ponente.');
      return;
    }
    for (const [idx, a] of authors.entries()) {
      if (!a.nombre.trim() || !a.apellidos.trim() || !a.email.trim() || !a.institucion.trim()) {
        setError(`Completa nombre, apellidos, email e institución del Autor #${idx + 1}.`);
        return;
      }
    }
    if (mode === 'en_revision' && latestBodyWords === 0) {
      setError('Ingresa el contenido de tu propuesta antes de enviarla a revisión.');
      return;
    }
    if (latestBodyWords > 300) {
      setError(`El contenido excede el límite máximo de 300 palabras (actual: ${latestBodyWords}).`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        titulo,
        authors,
        contenido: latestContenido,
        autoriza_difusion_posterior: autorizaDifusion,
        mode
      };

      let savedFolio = '';
      if (editId) {
        const res = await apiFetch<{ abstract: { folio: string } }>(`/api/app/abstracts/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        savedFolio = res.abstract?.folio || '';
      } else {
        const res = await apiFetch<{ abstract: { folio: string } }>('/api/app/abstracts', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        savedFolio = res.abstract?.folio || '';
      }

      navigate('/app/resumenes', {
        state: {
          flash:
            mode === 'en_revision'
              ? `Propuesta ${savedFolio} enviada a revisión correctamente.`
              : `Borrador ${savedFolio} guardado correctamente.`
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la propuesta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout mode="app">
      <div style={{ maxInlineSize: '920px' }}>
        <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>
          {editId ? 'Editar Propuesta' : 'Enviar Propuesta'}
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBlockEnd: '1.25rem' }}>
          Ingresa el título (máximo 200 palabras), los autores y coautores, el contenido de tu propuesta (máximo 300 palabras) e indica si autorizas su uso posterior al evento.
        </p>

        <section className="card" aria-label="Formulario de propuesta">
          {/* 1. Título */}
          <div className="field">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <label htmlFor="prop-titulo">1. Título de la propuesta *</label>
              <span
                className={`badge ${titleWords > 200 ? 'badge-rejected' : 'badge-navy'}`}
                style={{ fontSize: '0.82rem' }}
              >
                {titleWords} / 200 palabras máximo
              </span>
            </div>
            <textarea
              id="prop-titulo"
              rows={3}
              value={titulo}
              aria-invalid={titleWords > 200}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Escribe el título de tu charla o propuesta científica..."
            />
          </div>

          {/* 2. Autores y Coautores */}
          <div style={{ marginBlock: '1.5rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBlockEnd: '0.75rem' }}>
              <div>
                <h2 style={{ fontSize: '1.12rem', margin: 0 }}>2. Autores y Coautores *</h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                  Registra al autor principal y coautores; selecciona exactamente 1 Persona Ponente.
                </p>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={addAuthor}>
                <Plus size={16} aria-hidden="true" /> Agregar coautor
              </button>
            </div>

            <div style={{ display: 'grid', gap: '0.9rem' }}>
              {authors.map((a, idx) => (
                <fieldset key={a.localId} style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem' }}>
                  <legend style={{ fontWeight: 700, color: 'var(--navy)', paddingInline: '0.5rem' }}>
                    Autor #{idx + 1} {a.es_ponente ? '— PERSONA PONENTE' : ''}
                  </legend>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                    <div className="field">
                      <label htmlFor={`prof-${a.localId}`}>Profesión / Grado</label>
                      <select id={`prof-${a.localId}`} value={a.profesion} onChange={(e) => updateAuthor(a.localId, { profesion: e.target.value })}>
                        <option value="Dr.">Dr.</option>
                        <option value="Dra.">Dra.</option>
                        <option value="Mtro.">Mtro.</option>
                        <option value="Mtra.">Mtra.</option>
                        <option value="Lic.">Lic.</option>
                        <option value="Enf.">Enf.</option>
                        <option value="Est.">Est.</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`nom-${a.localId}`}>Nombre *</label>
                      <input id={`nom-${a.localId}`} value={a.nombre} onChange={(e) => updateAuthor(a.localId, { nombre: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`ape-${a.localId}`}>Apellidos *</label>
                      <input id={`ape-${a.localId}`} value={a.apellidos} onChange={(e) => updateAuthor(a.localId, { apellidos: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    <div className="field">
                      <label htmlFor={`em-${a.localId}`}>Email *</label>
                      <input id={`em-${a.localId}`} type="email" value={a.email} onChange={(e) => updateAuthor(a.localId, { email: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`ins-${a.localId}`}>Institución *</label>
                      <input id={`ins-${a.localId}`} value={a.institucion} onChange={(e) => updateAuthor(a.localId, { institucion: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`rol-${a.localId}`}>Rol</label>
                      <select id={`rol-${a.localId}`} value={a.rol} onChange={(e) => updateAuthor(a.localId, { rol: e.target.value as any })}>
                        <option value="principal">Autor principal</option>
                        <option value="coautor">Coautor</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, color: '#6B1D14', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="persona_ponente"
                        checked={a.es_ponente}
                        onChange={() => setPonente(a.localId)}
                      />
                      Designar como Persona Ponente
                    </label>
                    {authors.length > 1 && (
                      <button type="button" className="btn btn-outline btn-sm" style={{ color: '#991B1B' }} onClick={() => removeAuthor(a.localId)}>
                        <Trash2 size={14} aria-hidden="true" /> Quitar
                      </button>
                    )}
                  </div>
                </fieldset>
              ))}
            </div>
          </div>

          {/* 3. Contenido de la propuesta */}
          <RichTextField
            id="prop-contenido"
            label="3. Contenido de la propuesta *"
            value={contenido}
            maxWords={300}
            onChange={setContenido}
          />

          {/* 4. Checkbox de autorización */}
          <div
            style={{
              marginBlock: '1.25rem',
              padding: '1rem',
              borderRadius: '8px',
              background: 'var(--canvas)',
              border: '1px solid var(--border)'
            }}
          >
            <label
              htmlFor="prop-autoriza"
              style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer', fontWeight: 600, color: 'var(--navy)' }}
            >
              <input
                id="prop-autoriza"
                type="checkbox"
                checked={autorizaDifusion}
                onChange={(e) => setAutorizaDifusion(e.target.checked)}
                style={{ inlineSize: '18px', blockSize: '18px', minBlockSize: '18px', marginBlockStart: '0.15rem' }}
              />
              <span>
                Autorizo a COLMEXEPI A.C. el uso y difusión del contenido de mi charla/propuesta posterior al evento (memorias y divulgación académica).
              </span>
            </label>
            <p style={{ margin: '0.45rem 0 0 1.8rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Estatus seleccionado: <strong>{autorizaDifusion ? 'Sí autoriza el uso posterior al evento' : 'No autoriza el uso posterior al evento'}</strong>.
            </p>
          </div>

          {error && (
            <div role="alert" className="card" style={{ background: '#FEE2E2', borderColor: '#EF4444', color: '#991B1B', marginBlockEnd: '1rem' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button type="button" className="btn btn-outline" disabled={saving} onClick={() => submitPropuesta('borrador')}>
              <Save size={17} aria-hidden="true" /> Guardar borrador
            </button>
            <button type="button" className="btn btn-primary" disabled={saving || titleWords > 200 || bodyWords > 300} onClick={() => submitPropuesta('en_revision')}>
              <Send size={17} aria-hidden="true" /> {saving ? 'Enviando...' : 'Enviar propuesta a revisión'}
            </button>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
