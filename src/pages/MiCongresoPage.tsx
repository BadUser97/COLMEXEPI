import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, LogIn, UserPlus, Video } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar.tsx';
import { apiFetch } from '../utils/api.ts';

interface RadarSession {
  id: number;
  numero_sesion: number;
  titulo: string;
  fecha: string;
  articulo_pdf_url: string | null;
  grabacion_url: string | null;
}

export function MiCongresoPage() {
  const [radar, setRadar] = useState<RadarSession[]>([]);

  useEffect(() => {
    apiFetch<{ sessions: RadarSession[] }>('/api/public/radar')
      .then((d) => setRadar(d.sessions))
      .catch(() => setRadar([]));
  }, []);

  return (
    <div>
      <PublicNavbar />
      <main id="contenido-principal" tabIndex={-1} style={{ maxInlineSize: '1200px', marginInline: 'auto', padding: '2.5rem 1.25rem 4rem' }}>
        <div style={{ marginBlockEnd: '2rem' }}>
          <span className="badge badge-gold">Portal de Entrada — COLMEXEPI 2027</span>
          <h1 style={{ fontSize: '2.1rem', marginBlock: '0.5rem' }}>
            Hub de Acceso «Mi Congreso» y Radar Epidemiológico
          </h1>
          <p style={{ maxInlineSize: '65ch', color: 'var(--text-muted)' }}>
            Accede al envío de resúmenes científicos, gestión de pagos y acreditación de tarifas, o consulta los materiales de nuestras sesiones de Journal Club.
          </p>
        </div>

        {/* Dos tarjetas principales */}
        <section aria-label="Opciones de acceso" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.5rem', marginBlockEnd: '3.5rem' }}>
          <article className="card" style={{ borderTop: '5px solid #1F3322', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1.25rem' }}>
            <div>
              <span className="badge badge-navy" style={{ marginBlockEnd: '0.65rem' }}>Ya tengo cuenta</span>
              <h2 style={{ fontSize: '1.45rem', marginBlockEnd: '0.5rem' }}>Acceso a Mi Congreso</h2>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                Ingresa con tu correo registrado para dar seguimiento a tus resúmenes, descargar tus tickets de acceso y credencial de socio en PDF o facturar en CFDI 4.0.
              </p>
            </div>
            <Link to="/login" className="btn btn-olive">
              <LogIn size={18} aria-hidden="true" />
              Iniciar sesión
            </Link>
          </article>

          <article className="card" style={{ borderTop: '5px solid #6B1D14', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1.25rem' }}>
            <div>
              <span className="badge badge-gold" style={{ marginBlockEnd: '0.65rem' }}>Nuevo congresista / Socio</span>
              <h2 style={{ fontSize: '1.45rem', marginBlockEnd: '0.5rem' }}>Registrarme al Congreso</h2>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                Crea tu cuenta como Asistente Profesional, Estudiante, Socio Activo o Aspirante a Socio y adjunta tu constancia para tarifa preferencial.
              </p>
            </div>
            <Link to="/registro" className="btn btn-primary">
              <UserPlus size={18} aria-hidden="true" />
              Registrarme ahora
            </Link>
          </article>
        </section>

        {/* Sesiones de Radar Epidemiológico (Journal Club) */}
        <section aria-labelledby="radar-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBlockEnd: '1.25rem' }}>
            <BookOpen size={24} color="#6B1D14" aria-hidden="true" />
            <h2 id="radar-heading" style={{ margin: 0, fontSize: '1.65rem' }}>
              Sesiones de Radar Epidemiológico (Journal Club)
            </h2>
          </div>

          <div style={{ display: 'grid', gap: '1rem' }}>
            {radar.map((item) => (
              <article
                key={item.id}
                className="card"
                style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}
              >
                <div>
                  <span className="badge badge-navy" style={{ marginBlockEnd: '0.4rem' }}>
                    Sesión #{item.numero_sesion} • {item.fecha}
                  </span>
                  <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.12rem' }}>{item.titulo}</h3>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                  {item.articulo_pdf_url && (
                    <a href={item.articulo_pdf_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                      <FileText size={16} aria-hidden="true" />
                      Lectura PDF
                    </a>
                  )}
                  {item.grabacion_url && (
                    <a href={item.grabacion_url} target="_blank" rel="noreferrer" className="btn btn-olive btn-sm">
                      <Video size={16} aria-hidden="true" />
                      Grabación
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
