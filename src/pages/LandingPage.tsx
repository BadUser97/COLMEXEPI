import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  FileText,
  MapPin,
  Microscope,
  Newspaper,
  Send,
  ShieldCheck,
  Train,
  UserPlus,
  Users,
  Video
} from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar.tsx';
import { apiFetch } from '../utils/api.ts';

type GalleryCategory = 'todos' | 'historia' | 'territorio' | 'clinica';

interface ShowcaseSlide {
  id: string;
  categoria: Exclude<GalleryCategory, 'todos'>;
  etiqueta: string;
  titulo: string;
  descripcion: string;
  image: string;
  alt: string;
}

const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'snow-1854',
    categoria: 'historia',
    etiqueta: '1854 • Cartografía de brotes',
    titulo: 'El origen del mapa epidemiológico',
    descripcion: 'Desde el mapa de John Snow hasta las brigadas actuales: georreferenciar casos corta cadenas de transmisión.',
    image: 'https://upload.wikimedia.org/wikipedia/commons/c/c7/Snow-cholera-map.jpg',
    alt: 'Mapa histórico epidemiológico de John Snow sobre la distribución territorial de brotes'
  },
  {
    id: 'valores-campo',
    categoria: 'territorio',
    etiqueta: 'En territorio • Casa por casa',
    titulo: 'Levantamiento comunitario en México',
    descripcion: 'Entrevistas domiciliarias y detección oportuna de determinantes sociales directamente con las familias.',
    image: '/images/valores.jpg',
    alt: 'Epidemiólogos de campo realizando encuesta familiar en comunidad'
  },
  {
    id: 'vacunacion',
    categoria: 'territorio',
    etiqueta: 'Inmunización • Cercos sanitarios',
    titulo: 'Campañas de vacunación en territorio',
    descripcion: 'Despliegue preventivo contra enfermedades prevenibles por vacunación con enfoque de equidad.',
    image: 'https://upload.wikimedia.org/wikipedia/commons/1/18/COVID-19_vaccination_campaign_in_Brazil_%282021%29_G.jpg',
    alt: 'Personal de salud pública aplicando vacuna en jornada comunitaria'
  },
  {
    id: 'pioneros-cdc',
    categoria: 'historia',
    etiqueta: '1950–1975 • Pioneros de campo',
    titulo: 'Planeación de vigilancia activa',
    descripcion: 'Equipos pioneros diseñando encuestas y cercos sanitarios que sentaron las bases de la inteligencia epidemiológica.',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Tom_Chin%2C_Melvin_Goodwin%2C_and_Alexander_Langmuir_Reviewing_CDC_Blueprints.jpg/1280px-Tom_Chin%2C_Melvin_Goodwin%2C_and_Alexander_Langmuir_Reviewing_CDC_Blueprints.jpg',
    alt: 'Pioneros de la epidemiología de campo revisando planos y mapas de estudio'
  },
  {
    id: 'aedes-vector',
    categoria: 'clinica',
    etiqueta: 'One Health • Control vectorial',
    titulo: 'Vigilancia entomológica de Aedes aegypti',
    descripcion: 'Monitoreo integrado de dengue, Zika y chikungunya frente a las islas de calor urbanas.',
    image: 'https://upload.wikimedia.org/wikipedia/commons/2/2c/Aedes_aegypti_CDC-Gathany.jpg',
    alt: 'Ejemplar de mosquito Aedes aegypti bajo vigilancia entomológica'
  },
  {
    id: 'laboratorio',
    categoria: 'clinica',
    etiqueta: 'Vigilancia clínica • Referencia',
    titulo: 'Confirmación diagnóstica y laboratorio',
    descripcion: 'Articulación entre unidades centinela, red de frío y análisis genómico de patógenos emergentes.',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/A_group_of_scientists_working_in_a_laboratory_Esculab.jpg/1280px-A_group_of_scientists_working_in_a_laboratory_Esculab.jpg',
    alt: 'Equipo de investigación científica trabajando en laboratorio de referencia'
  },
  {
    id: 'congreso-evidencia',
    categoria: 'clinica',
    etiqueta: 'Divulgación científica • 2027',
    titulo: 'Discusión abierta de evidencia poblacional',
    descripcion: 'Modelos predictivos, registros de cáncer y toma de decisiones basada en evidencia territorial.',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Dr._Elvis_Justice_at_the_inspire_conference_2024.jpg/1280px-Dr._Elvis_Justice_at_the_inspire_conference_2024.jpg',
    alt: 'Ponente presentando investigación científica en congreso académico'
  }
];

const MEMBERSHIP_TIERS = [
  { role: 'Estudiante', price: '$1,200', note: 'Licenciatura o posgrado con credencial vigente' },
  {
    role: 'Socio Activo',
    price: '$1,800',
    note: 'Miembros al corriente • Resúmenes aceptados sin costo ($0 MXN) y credencial anual PDF'
  },
  {
    role: 'Aspirante',
    price: '$2,200',
    note: 'Evaluación de ingreso: al aprobarse y pagar inscripción pasas a Socio Activo con resúmenes sin costo'
  },
  { role: 'Profesional', price: '$2,800', note: 'Público general, academia y sector salud' }
];

export function LandingPage() {
  const [galleryFilter, setGalleryFilter] = useState<GalleryCategory>('todos');
  const [activeSlide, setActiveSlide] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [contactForm, setContactForm] = useState({ nombre: '', email: '', asunto: '', mensaje: '' });
  const [contactStatus, setContactStatus] = useState<{ ok?: boolean; msg: string } | null>(null);
  const [submittingContact, setSubmittingContact] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const pendingIdxRef = useRef<number | null>(null);
  const settledSlideRef = useRef(0);

  const visibleSlides = useMemo(
    () =>
      galleryFilter === 'todos'
        ? SHOWCASE_SLIDES
        : SHOWCASE_SLIDES.filter((slide) => slide.categoria === galleryFilter),
    [galleryFilter]
  );

  // Obtener índice más cercano al viewport del carrusel nativo
  const computeNearestSlide = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.children.length === 0) return 0;
    const trackLeft = track.scrollLeft;
    let bestIdx = 0;
    let bestDist = Infinity;
    Array.from(track.children).forEach((child, idx) => {
      const el = child as HTMLElement;
      const dist = Math.abs(el.offsetLeft - trackLeft);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, []);

  const scrollToSlide = useCallback(
    (targetIdx: number, announce = true) => {
      const track = trackRef.current;
      if (!track || visibleSlides.length === 0) return;
      const wrappedIdx = (targetIdx + visibleSlides.length) % visibleSlides.length;
      const slideEl = track.children[wrappedIdx] as HTMLElement | undefined;
      if (!slideEl) return;

      pendingIdxRef.current = wrappedIdx;
      setActiveSlide(wrappedIdx);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      track.scrollTo({
        left: slideEl.offsetLeft,
        behavior: prefersReduced ? 'auto' : 'smooth'
      });

      if (announce && settledSlideRef.current !== wrappedIdx) {
        settledSlideRef.current = wrappedIdx;
        setStatusMessage(`Diapositiva ${wrappedIdx + 1} de ${visibleSlides.length}: ${visibleSlides[wrappedIdx].titulo}`);
      }
    },
    [visibleSlides]
  );

  useEffect(() => {
    setActiveSlide(0);
    settledSlideRef.current = 0;
    pendingIdxRef.current = null;
    if (trackRef.current) {
      trackRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [galleryFilter]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let rafId = 0;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const supportsScrollEnd = 'onscrollend' in window;

    const handleSettle = () => {
      const idx = computeNearestSlide();
      pendingIdxRef.current = null;
      setActiveSlide(idx);
      if (settledSlideRef.current !== idx && visibleSlides[idx]) {
        settledSlideRef.current = idx;
        setStatusMessage(`Diapositiva ${idx + 1} de ${visibleSlides.length}: ${visibleSlides[idx].titulo}`);
      }
    };

    const onScroll = () => {
      if (pendingIdxRef.current === null) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const nearest = computeNearestSlide();
          setActiveSlide((prev) => (prev === nearest ? prev : nearest));
        });
      }
      if (!supportsScrollEnd) {
        clearTimeout(settleTimer);
        settleTimer = setTimeout(handleSettle, 120);
      }
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener('scrollend', handleSettle);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(settleTimer);
      track.removeEventListener('scroll', onScroll);
      if (supportsScrollEnd) {
        track.removeEventListener('scrollend', handleSettle);
      }
    };
  }, [computeNearestSlide, visibleSlides]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingContact(true);
    setContactStatus(null);
    try {
      const [fsResp] = await Promise.all([
        fetch('https://formsubmit.co/ajax/mesadirectiva@colmexepi.org', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            name: contactForm.nombre,
            email: contactForm.email,
            _replyto: contactForm.email,
            _subject: `[Informes Landing COLMEXEPI 2027] ${contactForm.asunto}`,
            asunto: contactForm.asunto,
            message: contactForm.mensaje,
            _template: 'table'
          })
        }),
        apiFetch('/api/public/contact', {
          method: 'POST',
          body: JSON.stringify({ ...contactForm, skipEmail: true })
        }).catch(() => null)
      ]);

      const fsData = await fsResp.json().catch(() => null);
      const isOk = fsResp.ok && fsData?.success !== false && fsData?.success !== 'false';
      if (!isOk) {
        throw new Error(fsData?.message || 'No fue posible enviar tu mensaje por FormSubmit.');
      }

      setContactStatus({ ok: true, msg: 'Mensaje enviado a mesadirectiva@colmexepi.org correctamente.' });
      setContactForm({ nombre: '', email: '', asunto: '', mensaje: '' });
    } catch (err) {
      setContactStatus({ ok: false, msg: err instanceof Error ? err.message : 'No fue posible enviar tu mensaje.' });
    } finally {
      setSubmittingContact(false);
    }
  };

  return (
    <div>
      <PublicNavbar />

      <main id="contenido-principal" tabIndex={-1}>
        {/* 1. HERO ENFOCADO EN EL CTA PRINCIPAL */}
        <section className="hero-editorial" aria-label="Presentación del Primer Congreso Mexicano de Epidemiología">
          <div className="hero-grid">
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.65rem',
                  padding: '0.4rem 0.9rem',
                  borderRadius: '999px',
                  background: 'rgb(20 33 61 / 0.72)',
                  border: '1px solid rgb(184 157 103 / 0.65)',
                  color: '#E6C98F',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  marginBlockEnd: '1.15rem'
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Calendar size={14} aria-hidden="true" /> 6–9 abr 2027
                </span>
                <span aria-hidden="true">•</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <MapPin size={14} aria-hidden="true" /> Utopía Mixiuhca, CDMX
                </span>
              </div>

              <h1
                style={{
                  color: '#FFFFFF',
                  fontSize: 'clamp(2.2rem, 4.4vw, 3.55rem)',
                  letterSpacing: '-0.02em',
                  marginBlock: '0 0.9rem'
                }}
              >
                Primer Congreso Mexicano de Epidemiología
              </h1>

              <p
                style={{
                  maxInlineSize: '52ch',
                  fontSize: 'clamp(1.02rem, 1.4vw, 1.18rem)',
                  color: '#E5E7EB',
                  marginBlock: '0 1.85rem'
                }}
              >
                Ciencia territorial, vigilancia clínica y acción comunitaria para transformar la salud pública en México.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem 1.35rem' }}>
                <Link to="/registro" className="btn btn-primary cta-hero-btn">
                  <UserPlus size={19} aria-hidden="true" />
                  Inscribirme al Congreso
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>

                <a
                  href="#programa"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    color: '#E6C98F',
                    fontWeight: 600,
                    textDecoration: 'underline',
                    textUnderlineOffset: '5px',
                    paddingBlock: '0.5rem'
                  }}
                >
                  Programa (por anunciar) <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>

              <p style={{ marginBlock: '1.1rem 0', fontSize: '0.86rem', color: '#D1D5DB' }}>
                Cuotas desde <strong style={{ color: '#E6C98F' }}>$1,200 MXN</strong> • Registro y validación vía transferencia SPEI y CFDI 4.0.
              </p>
            </div>

            {/* Emblema oficial limpio del congreso */}
            <figure className="hero-emblem-card">
              <img
                src="/images/logo.jpg"
                alt="Logotipo oficial COLMEXEPI A.C. Sirviendo a la Epidemiología en México — Primer Congreso de Epidemiología 7-9 de abril de 2027 Ciudad de México"
                fetchPriority="high"
                width={900}
                height={506}
                style={{ width: '100%', height: 'auto', objectFit: 'cover' }}
              />
              <figcaption className="hero-emblem-caption">
                <span>Colegio Mexicano de Epidemiología A.C.</span>
                <strong>Pre-congreso 6 abr</strong>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* 2. ESENCIA + CARRUSEL UNIFICADO (BENTO + SCROLL SNAP) */}
        <section id="esencia" className="landing-section">
          <div className="landing-container">
            <span className="section-eyebrow">COLMEXEPI A.C.</span>
            <h2 className="section-heading">Identidad en el territorio y la evidencia</h2>
            <p className="section-lead">
              Un encuentro intergeneracional entre epidemiólogas y epidemiólogos de campo, investigadores y estudiantes.
            </p>

            {/* Bento de 3 pilares institucionales con fotografía */}
            <div className="bento-essence reveal-on-scroll" style={{ marginBlockEnd: '3.25rem' }}>
              <article className="bento-card bento-span-4">
                <img
                  src="/images/mision.png"
                  alt="Miembros y profesores de COLMEXEPI A.C. en aula de formación"
                  loading="lazy"
                  width={800}
                  height={500}
                  className="bento-photo"
                />
                <div style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#6B1D14', fontWeight: 700, fontSize: '0.82rem', marginBlockEnd: '0.35rem' }}>
                    <Compass size={16} aria-hidden="true" /> MISIÓN
                  </div>
                  <h3 style={{ fontSize: '1.12rem', marginBlockEnd: '0.35rem' }}>Práctica ética y territorial</h3>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Fortalecer la epidemiología en México mediante formación continua, brigadas en campo y evidencia oportuna.
                  </p>
                </div>
              </article>

              <article className="bento-card bento-span-4">
                <img
                  src="/images/vision.jpg"
                  alt="Equipo de COLMEXEPI A.C. en encuentro académico nacional"
                  loading="lazy"
                  width={800}
                  height={500}
                  className="bento-photo"
                />
                <div style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#14213D', fontWeight: 700, fontSize: '0.82rem', marginBlockEnd: '0.35rem' }}>
                    <Microscope size={16} aria-hidden="true" /> VISIÓN
                  </div>
                  <h3 style={{ fontSize: '1.12rem', marginBlockEnd: '0.35rem' }}>Vigilancia participativa</h3>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Consolidar una red nacional referente en One Health, ciencia abierta, modelos predictivos y equidad.
                  </p>
                </div>
              </article>

              <article className="bento-card bento-span-4">
                <img
                  src="/images/valores.jpg"
                  alt="Epidemiólogos de campo realizando encuesta domiciliaria en México"
                  loading="lazy"
                  width={800}
                  height={500}
                  className="bento-photo"
                />
                <div style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#1F3322', fontWeight: 700, fontSize: '0.82rem', marginBlockEnd: '0.35rem' }}>
                    <Users size={16} aria-hidden="true" /> VALORES
                  </div>
                  <h3 style={{ fontSize: '1.12rem', marginBlockEnd: '0.35rem' }}>Rigor y justicia social</h3>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Transparencia gremial, evaluación doble ciego entre pares y compromiso directo con la comunidad.
                  </p>
                </div>
              </article>
            </div>

            {/* Carrusel único CSS Scroll-Snap (Memoria + Epidemiología en Acción) */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', marginBlockEnd: '1.15rem' }}>
              <div>
                <span className="badge badge-gold">Archivo y Trabajo de Campo</span>
                <h3 style={{ fontSize: '1.45rem', marginBlock: '0.45rem 0' }}>
                  Memoria Histórica y Epidemiología en Acción
                </h3>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <div role="group" aria-label="Filtrar diapositivas" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {[
                    { id: 'todos', label: 'Todo' },
                    { id: 'historia', label: 'Historia' },
                    { id: 'territorio', label: 'Territorio' },
                    { id: 'clinica', label: 'Clínica' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`btn btn-sm ${galleryFilter === f.id ? 'btn-olive' : 'btn-outline'}`}
                      onClick={() => setGalleryFilter(f.id as GalleryCategory)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.35rem', marginInlineStart: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    aria-label="Diapositiva anterior"
                    onClick={() => scrollToSlide(activeSlide - 1)}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    aria-label="Siguiente diapositiva"
                    onClick={() => scrollToSlide(activeSlide + 1)}
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <section
              className="snap-carousel"
              aria-roledescription="carousel"
              aria-label="Galería de historia y epidemiología en acción"
            >
              <div
                ref={trackRef}
                className="snap-carousel-track"
                tabIndex={0}
                role="group"
                aria-label="Diapositivas fotográficas"
              >
                {visibleSlides.map((slide, idx) => (
                  <article
                    key={slide.id}
                    className="snap-slide"
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${idx + 1} de ${visibleSlides.length}`}
                  >
                    <figure>
                      <img
                        src={slide.image}
                        alt={slide.alt}
                        loading="lazy"
                        fetchPriority={idx > 2 ? 'low' : undefined}
                        width={640}
                        height={400}
                      />
                    </figure>
                    <div style={{ padding: '1.1rem 1.2rem' }}>
                      <span className="badge badge-navy" style={{ marginBlockEnd: '0.45rem' }}>
                        {slide.etiqueta}
                      </span>
                      <h4 style={{ fontSize: '1.06rem', marginBlockEnd: '0.3rem' }}>{slide.titulo}</h4>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                        {slide.descripcion}
                      </p>
                    </div>
                  </article>
                ))}
              </div>

              <p className="visually-hidden" role="status" aria-live="polite">
                {statusMessage}
              </p>

              <nav className="carousel-markers" aria-label="Elegir diapositiva">
                {visibleSlides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    className="carousel-dot"
                    aria-label={`Ir a diapositiva ${idx + 1}: ${slide.titulo}`}
                    aria-current={idx === activeSlide ? 'true' : undefined}
                    onClick={() => scrollToSlide(idx)}
                  />
                ))}
              </nav>
            </section>
          </div>
        </section>

        {/* NOTICIA ACADÉMICA DESTACADA (DEBAJO DE ESENCIA) */}
        <section id="noticias" className="landing-section" aria-labelledby="noticia-webinar-heading">
          <div className="landing-container">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '0.75rem', marginBlockEnd: '1.25rem' }}>
              <div>
                <span className="section-eyebrow">Noticias y Eventos Invitados</span>
                <h2 id="noticia-webinar-heading" className="section-heading" style={{ marginBlockEnd: 0 }}>
                  Webinar: Eliminación del sarampión en Colombia y Latinoamérica
                </h2>
              </div>
              <span className="badge badge-navy">Modalidad Virtual</span>
            </div>

            <article
              className="card"
              style={{
                padding: 0,
                overflow: 'hidden',
                borderInlineStart: '5px solid #6B1D14',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))',
                alignItems: 'stretch'
              }}
            >
              <div style={{ background: '#14213D', display: 'flex', alignItems: 'center', justifyContent: 'center', minInlineSize: 0 }}>
                <img
                  src="/images/maestria.jpeg"
                  alt="Invitación al webinar Eliminación del sarampión en Colombia y Latinoamérica — Maestría en Epidemiología de la Fundación Universitaria Juan N. Corpas"
                  loading="lazy"
                  style={{ width: '100%', height: '100%', maxBlockSize: '460px', objectFit: 'cover' }}
                />
              </div>

              <div style={{ padding: '1.65rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem', minInlineSize: 0 }}>
                <div>
                  <span className="badge badge-gold" style={{ marginBlockEnd: '0.75rem' }}>
                    Fundación Universitaria Juan N. Corpas
                  </span>
                  <p style={{ marginBlock: '0 0.85rem', fontWeight: 600, color: 'var(--navy)', fontSize: '1.02rem' }}>
                    La Maestría en Epidemiología de la Fundación Universitaria Juan N. Corpas los invita al webinar «Eliminación del sarampión en Colombia y Latinoamérica».
                  </p>
                  <p style={{ marginBlock: '0 1.1rem', color: 'var(--text-muted)', fontSize: '0.94rem', lineHeight: 1.6 }}>
                    Este encuentro académico abre una serie de debates sobre temas prioritarios y contará con la participación de expertos nacionales e internacionales. Abordaremos la situación epidemiológica del sarampión, los retos de la vigilancia en salud pública, las coberturas de vacunación y las estrategias de prevención para mantener su eliminación.
                  </p>

                  <div
                    style={{
                      display: 'grid',
                      gap: '0.5rem',
                      padding: '0.95rem 1rem',
                      borderRadius: '8px',
                      background: 'var(--canvas)',
                      border: '1px solid var(--border)',
                      fontSize: '0.92rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Calendar size={16} color="#6B1D14" aria-hidden="true" />
                      <span><strong>Fecha:</strong> sábado 12 de diciembre de 2026.</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Clock size={16} color="#1F3322" aria-hidden="true" />
                      <span><strong>Hora:</strong> 5:00 p. m. (hora Colombia).</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Video size={16} color="#14213D" aria-hidden="true" />
                      <span><strong>Modalidad:</strong> virtual.</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingTop: '0.25rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
                    <a
                      href="https://meet.google.com/wko-exax-wmf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                    >
                      <ExternalLink size={16} aria-hidden="true" />
                      Enlace de acceso: meet.google.com/wko-exax-wmf
                    </a>
                  </div>
                  <p style={{ margin: 0, fontWeight: 600, color: '#1F3322', fontSize: '0.92rem' }}>
                    ¡Contamos con su participación y compromiso con la epidemiología y la salud pública! 💙
                  </p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* 3. PROGRAMA ACADÉMICO (POR ANUNCIAR) + HOMENAJE COMPACTO */}
        <section id="programa" className="landing-section landing-section-surface">
          <div className="landing-container">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', marginBlockEnd: '1.5rem' }}>
              <div>
                <span className="section-eyebrow">Agenda Científica • 6 al 9 de abril de 2027</span>
                <h2 className="section-heading" style={{ marginBlockEnd: 0 }}>
                  Programa Académico
                </h2>
              </div>
              <span className="badge badge-gold">Por anunciar</span>
            </div>

            <div
              className="card"
              style={{
                borderInlineStart: '5px solid #B89D67',
                background: 'var(--canvas)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1.25rem'
              }}
            >
              <div style={{ maxInlineSize: '64ch' }}>
                <h3 style={{ marginBlockEnd: '0.45rem', fontSize: '1.2rem' }}>
                  Programa científico y talleres pre-congreso por anunciar
                </h3>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.95rem' }}>
                  El Comité Científico de COLMEXEPI A.C. publicará próximamente los horarios de conferencias magistrales, simposios, talleres pre-congreso y mesas de trabajos libres. Ya puedes enviar tu propuesta científica desde Mi Congreso.
                </p>
              </div>
              <Link to="/mi-congreso" className="btn btn-primary btn-sm">
                <FileText size={16} aria-hidden="true" />
                Enviar propuesta
              </Link>
            </div>

            {/* Homenaje editorial compacto con disclosure */}
            <div
              id="homenaje"
              className="reveal-on-scroll"
              style={{
                marginBlockStart: '2.5rem',
                background: 'linear-gradient(120deg, #14213D 0%, #1F3322 100%)',
                color: '#FFFFFF',
                border: '1px solid #B89D67',
                borderRadius: '14px',
                padding: '1.75rem',
                display: 'grid',
                gap: '1rem'
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                <div>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: '#E6C98F', fontWeight: 700, fontSize: '0.84rem' }}>
                    <Award size={18} aria-hidden="true" /> HOMENAJE INSTITUCIONAL
                  </span>
                  <h3 style={{ color: '#FFFFFF', fontSize: '1.4rem', marginBlock: '0.25rem' }}>
                    Premio «Dr. Jorge Fernández de Castro»
                  </h3>
                  <p style={{ color: '#E5E7EB', margin: 0, maxInlineSize: '65ch', fontSize: '0.94rem' }}>
                    Nominación destacada: <strong style={{ color: '#E6C98F' }}>Dra. Asa Cristina Laurell</strong> — sujeta a votación al instalarse el Comité de Nominaciones de COLMEXEPI A.C.
                  </p>
                </div>
                <span className="badge badge-gold">Entrega solemne • Día 2</span>
              </div>

              <details
                className="editorial-disclosure"
                style={{ background: 'rgb(255 255 255 / 0.08)', borderColor: 'rgb(184 157 103 / 0.4)', color: '#FFFFFF' }}
              >
                <summary style={{ color: '#E6C98F' }}>Ver proceso del Comité de Nominaciones</summary>
                <ul style={{ margin: '0 0 0.75rem', paddingInlineStart: '1.25rem', color: '#E5E7EB', fontSize: '0.9rem' }}>
                  <li>Instalación formal del comité plural de pares epidemiólogos.</li>
                  <li>Revisión documental de aportes a la medicina social y epidemiología crítica.</li>
                  <li>Ceremonia pública en el Auditorio Principal de Utopía Mixiuhca.</li>
                </ul>
              </details>
            </div>
          </div>
        </section>

        {/* 4. BLOQUE CENTRAL DE CONVERSIÓN: CUOTAS, PASOS Y CTA PRINCIPAL */}
        <section
          id="inscripcion"
          className="landing-section reveal-on-scroll"
          style={{
            background:
              'linear-gradient(115deg, rgb(31 51 34 / 0.96) 0%, rgb(20 33 61 / 0.94) 100%)',
            color: '#FFFFFF',
            borderBottom: '3px solid #B89D67'
          }}
        >
          <div className="landing-container">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '2rem', alignItems: 'center', marginBlockEnd: '2.25rem' }}>
              <div>
                <span className="badge badge-gold" style={{ marginBlockEnd: '0.75rem' }}>
                  Inscripciones Abiertas 2027
                </span>
                <h2 style={{ color: '#FFFFFF', fontSize: 'clamp(1.75rem, 3.2vw, 2.4rem)', marginBlockEnd: '0.75rem' }}>
                  Asegura tu lugar en el Primer Congreso
                </h2>
                <p style={{ color: '#E5E7EB', marginBlockEnd: '1.35rem', maxInlineSize: '52ch' }}>
                  Registra tu cuenta en 2 minutos, realiza tu transferencia SPEI y obtén tu ticket de acceso en PDF junto con tu factura CFDI 4.0 validada desde Conciliación.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
                  <Link to="/registro" className="btn btn-primary cta-hero-btn">
                    <UserPlus size={19} aria-hidden="true" />
                    Crear mi cuenta e inscribirme
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                  <Link to="/mi-congreso" className="btn btn-gold">
                    <FileText size={17} aria-hidden="true" />
                    Enviar resumen científico
                  </Link>
                </div>
              </div>

              <div
                style={{
                  borderRadius: '14px',
                  overflow: 'hidden',
                  border: '2px solid #B89D67',
                  boxShadow: '0 18px 40px rgb(0 0 0 / 0.35)'
                }}
              >
                <img
                  src="/images/inscribete.jpg"
                  alt="Equipo de vigilancia epidemiológica y salud pública preparando insumos"
                  loading="lazy"
                  width={900}
                  height={540}
                  style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover' }}
                />
              </div>
            </div>

            {/* 4 Tarifas limpias */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
              {MEMBERSHIP_TIERS.map((tier) => (
                <div
                  key={tier.role}
                  style={{
                    background: 'rgb(255 255 255 / 0.07)',
                    border: '1px solid rgb(184 157 103 / 0.5)',
                    borderRadius: '10px',
                    padding: '1.15rem 1.25rem'
                  }}
                >
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#E6C98F', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {tier.role}
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#FFFFFF', marginBlock: '0.25rem' }}>
                    {tier.price} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: '#D1D5DB' }}>MXN</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#E5E7EB' }}>{tier.note}</div>
                </div>
              ))}
            </div>

            {/* Beneficio exclusivo de miembros / socios COLMEXEPI */}
            <div
              style={{
                marginBlockStart: '1.5rem',
                background: 'rgb(255 255 255 / 0.1)',
                border: '1.5px solid #B89D67',
                borderRadius: '12px',
                padding: '1.25rem 1.4rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem'
              }}
            >
              <div style={{ maxInlineSize: '72ch' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: '#E6C98F', fontWeight: 700, fontSize: '0.92rem', marginBlockEnd: '0.35rem' }}>
                  <Award size={18} aria-hidden="true" />
                  BENEFICIO EXCLUSIVO PARA SOCIOS COLMEXEPI A.C.
                </div>
                <p style={{ margin: 0, color: '#F3F4F6', fontSize: '0.94rem', lineHeight: 1.55 }}>
                  Al pagar tu inscripción de socio y contar con tu solicitud aprobada, tu estatus cambia automáticamente a <strong>Socio Activo</strong>, <strong>se anula el pago de resúmenes científicos aceptados ($0 MXN)</strong> y el área de Conciliación emite tu <strong>Credencial Oficial de Miembro COLMEXEPI con vigencia anual</strong> descargable en PDF.
                </p>
              </div>
              <Link to="/registro" className="btn btn-gold">
                <UserPlus size={17} aria-hidden="true" />
                Solicitar membresía
              </Link>
            </div>
          </div>
        </section>

        {/* 5. SEDE CDMX: UTOPÍA MIXIUHCA + MAPA INTERACTIVO */}
        <section id="sede" className="landing-section landing-section-surface">
          <div className="landing-container">
            <span className="section-eyebrow">Iztacalco, Ciudad de México</span>
            <h2 className="section-heading">Sede: Utopía Mixiuhca</h2>
            <p className="section-lead">
              A minutos de la Línea 9 del Metro CDMX (estaciones Mixiuhca y Velódromo), con auditorio y salas de talleres integradas.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
              <div className="card" style={{ padding: '0.6rem', border: '2px solid #B89D67' }}>
                <iframe
                  title="Ubicación interactiva de Utopía Mixiuhca, Ciudad de México"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3763.1270107083847!2d-99.09097422478627!3d19.40691748186692!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x85d1fd0007523e35%3A0xba03f9818d3f42c5!2sUTOP%C3%8DA%20Mixiuhca!5e0!3m2!1ses!2smx!4v1796254845138!5m2!1ses!2smx"
                  width="600"
                  height="450"
                  style={{ border: 0, width: '100%', height: '390px', borderRadius: '8px', display: 'block' }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>

              <div style={{ display: 'grid', gap: '1rem' }}>
                <img
                  src="https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Utop%C3%ADa_Teotongo_01.jpg/1280px-Utop%C3%ADa_Teotongo_01.jpg"
                  alt="Instalaciones comunitarias de Utopía en la Ciudad de México"
                  loading="lazy"
                  width={1280}
                  height={720}
                  style={{ borderRadius: '10px', border: '1px solid var(--border)', aspectRatio: '16 / 9', objectFit: 'cover', width: '100%' }}
                />

                <details className="editorial-disclosure" open>
                  <summary>
                    <Train size={17} color="#6B1D14" aria-hidden="true" /> Cómo llegar y distribución de espacios
                  </summary>
                  <ul style={{ margin: '0 0 0.75rem', paddingInlineStart: '1.25rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    <li><strong>Metro CDMX:</strong> Línea 9 — estaciones Mixiuhca, Velódromo y Ciudad Deportiva.</li>
                    <li><strong>Auditorio y Salones A/B:</strong> Conferencias Magistrales, Simposios y Talleres Pre-congreso.</li>
                    <li><strong>Anfiteatro Mixiuhca:</strong> Evento cultural inaugural (7 de abril, 18:30 h).</li>
                  </ul>
                </details>

                <details className="editorial-disclosure">
                  <summary>
                    <ShieldCheck size={17} color="#1F3322" aria-hidden="true" /> Zonas de hospedaje recomendadas
                  </summary>
                  <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Corredor Viaducto–Iztacalco, Narvarte y Roma–Condesa con conexión directa por Línea 9 y Metrobús.
                  </p>
                </details>
              </div>
            </div>
          </div>
        </section>

        {/* 6. ALIADOS, CONVOCATORIAS Y CONTACTO */}
        <section id="aliados" className="landing-section">
          <div className="landing-container">
            {/* Tira limpia de aliados */}
            <div style={{ marginBlockEnd: '3rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBlockEnd: '0.85rem' }}>
                Aliados Institucionales y Patrocinio Académico
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                {[
                  'Serum Institute of India',
                  'Instituto Nacional de Salud Pública (INSP)',
                  'Secretaría de Salud CDMX',
                  'Red Mexicana de Epidemiología de Campo'
                ].map((ally) => (
                  <span
                    key={ally}
                    style={{
                      padding: '0.55rem 0.95rem',
                      borderRadius: '999px',
                      background: '#FFFFFF',
                      border: '1px solid var(--border)',
                      borderInlineStart: '3px solid #B89D67',
                      fontWeight: 600,
                      fontSize: '0.88rem',
                      color: '#14213D'
                    }}
                  >
                    {ally}
                  </span>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
              {/* Convocatorias con disclosure progresivo + foto participantes/noticias */}
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                  <img
                    src="/images/noticias.jpg"
                    alt="Participación comunitaria masiva en la Ciudad de México"
                    loading="lazy"
                    width={600}
                    height={380}
                    style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover' }}
                  />
                  <img
                    src="/images/participantes.jpg"
                    alt="Integrantes de COLMEXEPI A.C. frente a murales históricos"
                    loading="lazy"
                    width={600}
                    height={380}
                    style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover' }}
                  />
                </div>
                <div style={{ padding: '1.5rem' }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBlockEnd: '1rem' }}>
                    <Newspaper size={20} color="#1F3322" aria-hidden="true" /> Convocatorias y Avisos
                  </h3>

                  <details name="convocatorias" className="editorial-disclosure" open>
                    <summary>Recepción de resúmenes científicos (doble ciego)</summary>
                    <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                      Envía tu propuesta desde <Link to="/mi-congreso">Mi Congreso</Link> (título máximo 200 palabras, autores/coautores y contenido máximo 300 palabras).
                    </p>
                  </details>

                  <details name="convocatorias" className="editorial-disclosure">
                    <summary>Sesiones de Radar Epidemiológico (Journal Club)</summary>
                    <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                      Accede a grabaciones y artículos comentados mensualmente en <Link to="/mi-congreso">Mi Congreso</Link>.
                    </p>
                  </details>

                  <details name="convocatorias" className="editorial-disclosure">
                    <summary>Pagos por transferencia SPEI, Ticket PDF y facturación CFDI 4.0</summary>
                    <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                      Carga tu comprobante bancario en tu portal y descarga tu Ticket de acceso en PDF y factura timbrada una vez validado en Conciliación.
                    </p>
                  </details>
                </div>
              </div>

              {/* Formulario de Contacto limpio */}
              <form
                id="contacto"
                className="card"
                onSubmit={handleContactSubmit}
                aria-labelledby="contacto-heading"
                style={{ padding: 0, overflow: 'hidden', scrollMarginTop: '5.5rem' }}
              >
                <img
                  src="/images/contacto.jpg"
                  alt="Epidemióloga de COLMEXEPI realizando encuesta comunitaria casa por casa"
                  loading="lazy"
                  width={900}
                  height={480}
                  style={{ width: '100%', aspectRatio: '16 / 8', objectFit: 'cover' }}
                />
                <div style={{ padding: '1.5rem' }}>
                  <h3 id="contacto-heading" style={{ marginBlockEnd: '0.35rem' }}>Contacto Directo</h3>
                  <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                    Tus solicitudes de informes se envían directamente a <strong>mesadirectiva@colmexepi.org</strong>.
                  </p>
                  <div className="field">
                    <label htmlFor="c-nombre">Nombre completo</label>
                    <input
                      id="c-nombre"
                      type="text"
                      required
                      value={contactForm.nombre}
                      onChange={(e) => setContactForm({ ...contactForm, nombre: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="c-email">Correo electrónico</label>
                    <input
                      id="c-email"
                      type="email"
                      required
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="c-asunto">Asunto</label>
                    <input
                      id="c-asunto"
                      type="text"
                      required
                      value={contactForm.asunto}
                      onChange={(e) => setContactForm({ ...contactForm, asunto: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="c-msg">Mensaje</label>
                    <textarea
                      id="c-msg"
                      rows={3}
                      required
                      value={contactForm.mensaje}
                      onChange={(e) => setContactForm({ ...contactForm, mensaje: e.target.value })}
                    />
                  </div>
                  {contactStatus && (
                    <p
                      role="status"
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '6px',
                        background: contactStatus.ok ? '#DCFCE7' : '#FEE2E2',
                        color: contactStatus.ok ? '#166534' : '#991B1B',
                        fontSize: '0.9rem'
                      }}
                    >
                      {contactStatus.msg}
                    </p>
                  )}
                  <button type="submit" className="btn btn-primary" disabled={submittingContact}>
                    <Send size={16} aria-hidden="true" />
                    {submittingContact ? 'Enviando...' : 'Enviar mensaje'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer
        style={{
          background: '#1F3322',
          color: '#E5E7EB',
          borderTop: '3px solid #B89D67',
          paddingBlock: '2rem',
          paddingInline: '1.25rem'
        }}
      >
        <div
          style={{
            maxInlineSize: '1180px',
            marginInline: 'auto',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem'
          }}
        >
          <div>
            <strong style={{ color: '#E6C98F' }}>Colegio Mexicano de Epidemiología A.C. (COLMEXEPI A.C.)</strong>
            <div style={{ fontSize: '0.85rem' }}>
              Primer Congreso Mexicano de Epidemiología • 6–9 de abril de 2027 • Utopía Mixiuhca, CDMX
            </div>
          </div>
          <div style={{ display: 'flex', gap: '1rem', fontSize: '0.88rem' }}>
            <Link to="/registro" style={{ color: '#E6C98F', fontWeight: 700 }}>Inscribirme</Link>
            <Link to="/mi-congreso" style={{ color: '#E6C98F' }}>Mi Congreso</Link>
            <Link to="/login" style={{ color: '#E6C98F' }}>Iniciar sesión</Link>
            <Link to="/admin/inicio" style={{ color: '#E6C98F' }}>Comité</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
