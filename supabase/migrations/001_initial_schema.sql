-- ============================================================================
-- COLMEXEPI A.C. — Primer Congreso Mexicano de Epidemiología (6–9 abril 2027)
-- Sede: Utopía Mixiuhca, Ciudad de México
-- Migración 001: Esquema Relacional Normalizado (PostgreSQL / Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USUARIOS Y ROLES
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  apellido_paterno VARCHAR(120) NOT NULL,
  apellido_materno VARCHAR(120),
  edad INT,
  sexo VARCHAR(20),
  institucion VARCHAR(255) NOT NULL,
  hospedaje VARCHAR(255),
  pais VARCHAR(100) DEFAULT 'México',
  role VARCHAR(30) NOT NULL DEFAULT 'asistente', -- 'asistente', 'evaluador', 'tesoreria', 'super_admin'
  categoria_tarifa VARCHAR(40) NOT NULL DEFAULT 'profesional', -- 'socio_activo', 'estudiante', 'profesional', 'aspirante_socio'
  estatus_validacion VARCHAR(30) NOT NULL DEFAULT 'pendiente', -- 'pendiente', 'aprobado', 'rechazado'
  documento_url TEXT, -- Constancia de estudios / credencial / solicitud de ingreso
  motivo_rechazo TEXT,
  socio_folio VARCHAR(40),
  socio_vigencia_desde DATE,
  socio_vigencia_hasta DATE,
  credencial_socio_emitida_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. CATÁLOGO DE EJES TEMÁTICOS (CASCADA)
CREATE TABLE IF NOT EXISTS ejes_tematicos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL
);

CREATE TABLE IF NOT EXISTS temas (
  id SERIAL PRIMARY KEY,
  eje_id INT REFERENCES ejes_tematicos(id) ON DELETE CASCADE,
  nombre VARCHAR(200) NOT NULL
);

CREATE TABLE IF NOT EXISTS subtemas (
  id SERIAL PRIMARY KEY,
  tema_id INT REFERENCES temas(id) ON DELETE CASCADE,
  nombre VARCHAR(200) NOT NULL
);

-- 3. RESÚMENES CIENTÍFICOS (ABSTRACTS)
CREATE TABLE IF NOT EXISTS abstracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folio VARCHAR(30) UNIQUE NOT NULL, -- Ej. COLMEXEPI-2027-001
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  eje_id INT REFERENCES ejes_tematicos(id),
  tema_id INT REFERENCES temas(id),
  subtema_id INT REFERENCES subtemas(id),
  palabras_clave TEXT[] NOT NULL, -- Array de 3 a 5 strings
  introduccion TEXT NOT NULL,
  metodos TEXT NOT NULL,
  resultados TEXT NOT NULL,
  conclusiones TEXT NOT NULL,
  conteo_palabras INT NOT NULL,
  estatus VARCHAR(30) NOT NULL DEFAULT 'borrador', -- 'borrador', 'en_revision', 'correcciones', 'aceptado', 'rechazado'
  modalidad_asignada VARCHAR(30), -- 'oral', 'cartel'
  comentarios_comite TEXT,
  estatus_pago VARCHAR(30) NOT NULL DEFAULT 'no_aplica', -- 'no_aplica', 'pendiente_pago', 'en_validacion', 'pagado'
  autoriza_difusion_posterior BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. AUTORES Y COAUTORES POR RESUMEN
CREATE TABLE IF NOT EXISTS abstract_authors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  abstract_id UUID REFERENCES abstracts(id) ON DELETE CASCADE,
  profesion VARCHAR(50), -- Dr., Mtro., Lic., Enf.
  nombre VARCHAR(120) NOT NULL,
  apellidos VARCHAR(180) NOT NULL,
  email VARCHAR(255) NOT NULL,
  institucion VARCHAR(255) NOT NULL,
  rol VARCHAR(30) NOT NULL DEFAULT 'coautor', -- 'principal', 'coautor'
  es_ponente BOOLEAN NOT NULL DEFAULT FALSE,
  orden INT NOT NULL DEFAULT 1
);

-- 5. EVALUACIONES DOBLE CIEGO (RÚBRICA)
CREATE TABLE IF NOT EXISTS abstract_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  abstract_id UUID REFERENCES abstracts(id) ON DELETE CASCADE,
  evaluator_id UUID REFERENCES users(id),
  score_relevancia INT CHECK (score_relevancia BETWEEN 1 AND 5),
  score_metodologia INT CHECK (score_metodologia BETWEEN 1 AND 5),
  score_resultados INT CHECK (score_resultados BETWEEN 1 AND 5),
  score_conclusiones INT CHECK (score_conclusiones BETWEEN 1 AND 5),
  promedio NUMERIC(3,2) GENERATED ALWAYS AS (
    (score_relevancia + score_metodologia + score_resultados + score_conclusiones) / 4.0
  ) STORED,
  modalidad_sugerida VARCHAR(30),
  observaciones TEXT,
  estatus_revision VARCHAR(20) DEFAULT 'asignado', -- 'asignado', 'completado'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. PAGOS Y TRANSACCIONES
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folio_pago VARCHAR(40) UNIQUE NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tipo_pago VARCHAR(30) NOT NULL, -- 'inscripcion', 'resumenes'
  metodo_pago VARCHAR(30) NOT NULL, -- 'spei', 'en_sitio'
  monto_mxn NUMERIC(10,2) NOT NULL,
  comprobante_url TEXT,
  referencia_externa VARCHAR(255),
  estatus VARCHAR(30) NOT NULL DEFAULT 'por_autorizar', -- 'por_autorizar', 'validado', 'rechazado'
  qr_acceso_token UUID DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RELACIÓN PAGOS <-> RESÚMENES CUBIERTOS
CREATE TABLE IF NOT EXISTS payment_abstracts (
  payment_id UUID REFERENCES payments(id) ON DELETE CASCADE,
  abstract_id UUID REFERENCES abstracts(id) ON DELETE CASCADE,
  PRIMARY KEY (payment_id, abstract_id)
);

-- 7. FACTURACIÓN CFDI 4.0
CREATE TABLE IF NOT EXISTS billing_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  rfc VARCHAR(13) NOT NULL,
  razon_social VARCHAR(255) NOT NULL,
  regimen_fiscal VARCHAR(10) NOT NULL,
  codigo_postal VARCHAR(5) NOT NULL,
  uso_cfdi VARCHAR(10) NOT NULL,
  email_facturacion VARCHAR(255) NOT NULL,
  factura_pdf_url TEXT,
  factura_xml_url TEXT,
  estatus_factura VARCHAR(20) DEFAULT 'solicitada', -- 'solicitada', 'emitida'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. CONTENIDO DINÁMICO DEL SITIO (PROGRAMA Y RADAR EPIDEMIOLÓGICO)
CREATE TABLE IF NOT EXISTS program_sessions (
  id SERIAL PRIMARY KEY,
  dia VARCHAR(20) NOT NULL, -- 'precongreso', 'dia_1', 'dia_2', 'dia_3'
  fecha DATE NOT NULL,
  hora_inicio TIME NOT NULL,
  hora_fin TIME NOT NULL,
  tipo VARCHAR(50) NOT NULL, -- 'Magistral', 'Simposio', 'Taller', 'Cultural'
  titulo VARCHAR(255) NOT NULL,
  ponentes TEXT,
  sala VARCHAR(120)
);

CREATE TABLE IF NOT EXISTS radar_sessions (
  id SERIAL PRIMARY KEY,
  numero_sesion INT NOT NULL,
  titulo VARCHAR(255) NOT NULL,
  fecha DATE NOT NULL,
  articulo_pdf_url TEXT,
  grabacion_url TEXT
);

-- TABLAS OPERATIVAS COMPLEMENTARIAS (Contacto y Registro de Correos Transaccionales)
CREATE TABLE IF NOT EXISTS contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  asunto VARCHAR(255) NOT NULL,
  mensaje TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email VARCHAR(255) NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  body_text TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'sent',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ÍNDICES DE RENDIMIENTO Y LLAVES FORÁNEAS
CREATE INDEX IF NOT EXISTS idx_temas_eje ON temas(eje_id);
CREATE INDEX IF NOT EXISTS idx_subtemas_tema ON subtemas(tema_id);
CREATE INDEX IF NOT EXISTS idx_abstracts_user ON abstracts(user_id);
CREATE INDEX IF NOT EXISTS idx_abstracts_estatus ON abstracts(estatus);
CREATE INDEX IF NOT EXISTS idx_abstracts_eje ON abstracts(eje_id);
CREATE INDEX IF NOT EXISTS idx_abstracts_tema ON abstracts(tema_id);
CREATE INDEX IF NOT EXISTS idx_abstracts_subtema ON abstracts(subtema_id);
CREATE INDEX IF NOT EXISTS idx_abstract_authors_abstract ON abstract_authors(abstract_id);
CREATE INDEX IF NOT EXISTS idx_abstract_reviews_abstract ON abstract_reviews(abstract_id);
CREATE INDEX IF NOT EXISTS idx_abstract_reviews_evaluator ON abstract_reviews(evaluator_id);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_estatus ON payments(estatus);
CREATE INDEX IF NOT EXISTS idx_payment_abstracts_abstract ON payment_abstracts(abstract_id);
