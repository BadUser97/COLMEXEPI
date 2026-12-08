-- ============================================================================
-- COLMEXEPI A.C. — Migración 004: Formulario simplificado de propuestas
-- Permite títulos de hasta 200 palabras (TEXT) y autorización posterior al evento
-- ============================================================================

ALTER TABLE abstracts ALTER COLUMN titulo TYPE TEXT;
ALTER TABLE abstracts ADD COLUMN IF NOT EXISTS autoriza_difusion_posterior BOOLEAN NOT NULL DEFAULT FALSE;
