-- ============================================================================
-- COLMEXEPI A.C. — Migración 002: Políticas de Seguridad a Nivel de Fila (RLS)
-- Garantiza aislamiento de congresistas y doble ciego real a nivel base de datos
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE abstracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE abstract_authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE abstract_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_abstracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejes_tematicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE temas ENABLE ROW LEVEL SECURITY;
ALTER TABLE subtemas ENABLE ROW LEVEL SECURITY;
ALTER TABLE program_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE radar_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_outbox ENABLE ROW LEVEL SECURITY;

-- Catálogos y contenido público de solo lectura
DROP POLICY IF EXISTS "public_read_ejes" ON ejes_tematicos;
CREATE POLICY "public_read_ejes" ON ejes_tematicos FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_temas" ON temas;
CREATE POLICY "public_read_temas" ON temas FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_subtemas" ON subtemas;
CREATE POLICY "public_read_subtemas" ON subtemas FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_program" ON program_sessions;
CREATE POLICY "public_read_program" ON program_sessions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_radar" ON radar_sessions;
CREATE POLICY "public_read_radar" ON radar_sessions FOR SELECT TO anon, authenticated USING (true);

-- Función auxiliar en esquema privado (no expuesta por Data API)
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid UUID := (SELECT auth.uid());
  user_role TEXT;
BEGIN
  IF uid IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT u.role INTO user_role FROM public.users u WHERE u.id = uid;
  RETURN user_role;
END;
$$;

REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated;

-- USERS
DROP POLICY IF EXISTS "users_self_select" ON users;
CREATE POLICY "users_self_select" ON users
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR private.current_user_role() IN ('super_admin', 'tesoreria'));

DROP POLICY IF EXISTS "users_update_consolidated" ON users;
CREATE POLICY "users_update_consolidated" ON users
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR private.current_user_role() IN ('super_admin', 'tesoreria'))
  WITH CHECK (id = (SELECT auth.uid()) OR private.current_user_role() IN ('super_admin', 'tesoreria'));

-- ABSTRACTS
DROP POLICY IF EXISTS "abstracts_select_consolidated" ON abstracts;
CREATE POLICY "abstracts_select_consolidated" ON abstracts
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.current_user_role() = 'super_admin'
    OR (
      private.current_user_role() = 'evaluador'
      AND EXISTS (SELECT 1 FROM abstract_reviews ar WHERE ar.abstract_id = abstracts.id AND ar.evaluator_id = (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "abstracts_insert_consolidated" ON abstracts;
CREATE POLICY "abstracts_insert_consolidated" ON abstracts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR private.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS "abstracts_update_consolidated" ON abstracts;
CREATE POLICY "abstracts_update_consolidated" ON abstracts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR private.current_user_role() = 'super_admin')
  WITH CHECK (user_id = (SELECT auth.uid()) OR private.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS "abstracts_delete_consolidated" ON abstracts;
CREATE POLICY "abstracts_delete_consolidated" ON abstracts
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR private.current_user_role() = 'super_admin');

-- ABSTRACT_AUTHORS (STRICT DOUBLE-BLIND: evaluador excluido)
DROP POLICY IF EXISTS "authors_select_consolidated" ON abstract_authors;
CREATE POLICY "authors_select_consolidated" ON abstract_authors
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM abstracts a WHERE a.id = abstract_id AND a.user_id = (SELECT auth.uid()))
    OR private.current_user_role() = 'super_admin'
  );

DROP POLICY IF EXISTS "authors_insert_owner" ON abstract_authors;
CREATE POLICY "authors_insert_owner" ON abstract_authors
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM abstracts a WHERE a.id = abstract_id AND a.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "authors_update_owner" ON abstract_authors;
CREATE POLICY "authors_update_owner" ON abstract_authors
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM abstracts a WHERE a.id = abstract_id AND a.user_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM abstracts a WHERE a.id = abstract_id AND a.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "authors_delete_owner" ON abstract_authors;
CREATE POLICY "authors_delete_owner" ON abstract_authors
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM abstracts a WHERE a.id = abstract_id AND a.user_id = (SELECT auth.uid())));

-- ABSTRACT_REVIEWS
DROP POLICY IF EXISTS "reviews_select_consolidated" ON abstract_reviews;
CREATE POLICY "reviews_select_consolidated" ON abstract_reviews
  FOR SELECT TO authenticated
  USING (
    (evaluator_id = (SELECT auth.uid()) AND private.current_user_role() = 'evaluador')
    OR private.current_user_role() = 'super_admin'
  );

DROP POLICY IF EXISTS "reviews_insert_consolidated" ON abstract_reviews;
CREATE POLICY "reviews_insert_consolidated" ON abstract_reviews
  FOR INSERT TO authenticated
  WITH CHECK (private.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS "reviews_update_consolidated" ON abstract_reviews;
CREATE POLICY "reviews_update_consolidated" ON abstract_reviews
  FOR UPDATE TO authenticated
  USING (
    (evaluator_id = (SELECT auth.uid()) AND private.current_user_role() = 'evaluador')
    OR private.current_user_role() = 'super_admin'
  )
  WITH CHECK (
    (evaluator_id = (SELECT auth.uid()) AND private.current_user_role() = 'evaluador')
    OR private.current_user_role() = 'super_admin'
  );

DROP POLICY IF EXISTS "reviews_delete_consolidated" ON abstract_reviews;
CREATE POLICY "reviews_delete_consolidated" ON abstract_reviews
  FOR DELETE TO authenticated
  USING (private.current_user_role() = 'super_admin');

-- PAYMENTS & BILLING
DROP POLICY IF EXISTS "payments_select_consolidated" ON payments;
CREATE POLICY "payments_select_consolidated" ON payments
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR private.current_user_role() IN ('tesoreria', 'super_admin'));

DROP POLICY IF EXISTS "payments_insert_consolidated" ON payments;
CREATE POLICY "payments_insert_consolidated" ON payments
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR private.current_user_role() IN ('tesoreria', 'super_admin'));

DROP POLICY IF EXISTS "payments_update_tesoreria" ON payments;
CREATE POLICY "payments_update_tesoreria" ON payments
  FOR UPDATE TO authenticated
  USING (private.current_user_role() IN ('tesoreria', 'super_admin'))
  WITH CHECK (private.current_user_role() IN ('tesoreria', 'super_admin'));

DROP POLICY IF EXISTS "payments_delete_tesoreria" ON payments;
CREATE POLICY "payments_delete_tesoreria" ON payments
  FOR DELETE TO authenticated
  USING (private.current_user_role() IN ('tesoreria', 'super_admin'));

DROP POLICY IF EXISTS "payment_abstracts_access" ON payment_abstracts;
CREATE POLICY "payment_abstracts_access" ON payment_abstracts
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM payments p WHERE p.id = payment_id AND p.user_id = (SELECT auth.uid()))
    OR private.current_user_role() IN ('tesoreria', 'super_admin')
  );

DROP POLICY IF EXISTS "billing_owner_rw" ON billing_invoices;
CREATE POLICY "billing_owner_rw" ON billing_invoices
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM payments p WHERE p.id = payment_id AND p.user_id = (SELECT auth.uid()))
    OR private.current_user_role() IN ('tesoreria', 'super_admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM payments p WHERE p.id = payment_id AND p.user_id = (SELECT auth.uid()))
    OR private.current_user_role() IN ('tesoreria', 'super_admin')
  );

-- MENSAJES DE CONTACTO Y OUTBOX
DROP POLICY IF EXISTS "contact_public_insert" ON contact_messages;
CREATE POLICY "contact_public_insert" ON contact_messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(trim(email)) > 3 AND char_length(trim(mensaje)) > 0);

DROP POLICY IF EXISTS "contact_admin_select" ON contact_messages;
CREATE POLICY "contact_admin_select" ON contact_messages
  FOR SELECT TO authenticated
  USING (private.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS "outbox_admin_select" ON email_outbox;
CREATE POLICY "outbox_admin_select" ON email_outbox
  FOR SELECT TO authenticated
  USING (private.current_user_role() = 'super_admin');
