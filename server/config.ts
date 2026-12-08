import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const STORAGE_DIR = path.join(ROOT_DIR, 'storage');

export const BUCKET_NAMES = {
  CONSTANCIAS: 'bucket-constancias',
  COMPROBANTES: 'bucket-comprobantes',
  PUBLICO: 'bucket-publico'
} as const;

export const BUCKETS = {
  CONSTANCIAS: path.join(STORAGE_DIR, BUCKET_NAMES.CONSTANCIAS),
  COMPROBANTES: path.join(STORAGE_DIR, BUCKET_NAMES.COMPROBANTES),
  PUBLICO: path.join(STORAGE_DIR, BUCKET_NAMES.PUBLICO)
} as const;

const isTestEnv = process.env.NODE_ENV === 'test';

export const CONFIG = {
  port: Number(process.env.PORT || 3001),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'colmexepi-2027-dev-secret-key',
  databaseUrl: isTestEnv ? '' : process.env.DATABASE_URL || '',
  supabaseUrl: isTestEnv
    ? ''
    : process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  supabaseAnonKey: isTestEnv
    ? ''
    : process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      '',
  supabaseServiceRoleKey: isTestEnv ? '' : process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  emailFrom: process.env.EMAIL_FROM || 'COLMEXEPI A.C. <mesadirectiva@colmexepi.org>',
  contactRecipientEmail: process.env.CONTACT_RECIPIENT_EMAIL || 'mesadirectiva@colmexepi.org'
};

export function isPostgresMode(): boolean {
  return Boolean(CONFIG.databaseUrl.trim());
}

export function isSupabaseStorageMode(): boolean {
  return Boolean(CONFIG.supabaseUrl.trim() && CONFIG.supabaseServiceRoleKey.trim());
}

export function isSupabaseDataMode(): boolean {
  return !isPostgresMode() && isSupabaseStorageMode();
}

export type UserRole = 'asistente' | 'evaluador' | 'tesoreria' | 'super_admin';
export type TarifaCategoria = 'socio_activo' | 'estudiante' | 'profesional' | 'aspirante_socio';
export type ValidacionEstatus = 'pendiente' | 'aprobado' | 'rechazado';

export const TARIFAS_MXN: Record<TarifaCategoria, { inscripcion: number; porResumen: number; label: string }> = {
  estudiante: { inscripcion: 1200, porResumen: 800, label: 'Estudiante Vigente' },
  socio_activo: { inscripcion: 1800, porResumen: 0, label: 'Socio Activo COLMEXEPI' },
  aspirante_socio: { inscripcion: 2200, porResumen: 1400, label: 'Aspirante a Socio' },
  profesional: { inscripcion: 2800, porResumen: 1800, label: 'Profesional / Público General' }
};

export const DATOS_BANCARIOS_SPEI = {
  banco: 'BBVA México',
  beneficiario: 'Colegio Mexicano de Epidemiología A.C.',
  clabe: '012180001948273615',
  cuenta: '0194827361',
  referenciaInstruccion: 'Indica tu FOLIO o correo registrado en el concepto de transferencia',
  sedesFisicas: [
    'Oficina Sede COLMEXEPI A.C. — Col. Roma Norte, Cuauhtémoc, CDMX (Lun–Vie 9:00–17:00)',
    'Módulo de Tesorería — Utopía Mixiuhca, Iztacalco, CDMX (Durante registro 6–9 abr 2027)'
  ]
};
