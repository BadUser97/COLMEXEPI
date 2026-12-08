-- ============================================================================
-- COLMEXEPI A.C. — Migración 003: Buckets de Supabase Storage y Políticas
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit)
    VALUES
      ('bucket-constancias', 'bucket-constancias', false, 5242880),
      ('bucket-comprobantes', 'bucket-comprobantes', false, 5242880),
      ('bucket-publico', 'bucket-publico', true, 5242880)
    ON CONFLICT (id) DO UPDATE SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS "public_read_bucket_publico" ON storage.objects';
    EXECUTE 'CREATE POLICY "public_read_bucket_publico" ON storage.objects FOR SELECT USING (bucket_id = ''bucket-publico'')';
  END IF;
END $$;
