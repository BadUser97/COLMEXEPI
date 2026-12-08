-- Migración 005: Beneficios de Socio Activo, vigencia anual y credencial de miembro
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS socio_folio VARCHAR(40),
  ADD COLUMN IF NOT EXISTS socio_vigencia_desde DATE,
  ADD COLUMN IF NOT EXISTS socio_vigencia_hasta DATE,
  ADD COLUMN IF NOT EXISTS credencial_socio_emitida_at TIMESTAMPTZ;
