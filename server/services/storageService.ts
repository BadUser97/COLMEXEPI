import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { BUCKET_NAMES, BUCKETS, isSupabaseStorageMode } from '../config.js';
import { getSupabaseAdmin } from './supabaseClient.js';

export type BucketKind = 'constancias' | 'comprobantes' | 'publico';

const BUCKET_MAP: Record<BucketKind, { name: string; dir: string; isPublic: boolean }> = {
  constancias: { name: BUCKET_NAMES.CONSTANCIAS, dir: BUCKETS.CONSTANCIAS, isPublic: false },
  comprobantes: { name: BUCKET_NAMES.COMPROBANTES, dir: BUCKETS.COMPROBANTES, isPublic: false },
  publico: { name: BUCKET_NAMES.PUBLICO, dir: BUCKETS.PUBLICO, isPublic: true }
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB máximo según SRS

function inferContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.xml') return 'application/xml';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  return 'application/octet-stream';
}

export async function ensureStorageBuckets(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (supabase && isSupabaseStorageMode()) {
    const { data: existing } = await supabase.storage.listBuckets();
    const existingIds = new Set((existing || []).map((b) => b.id));

    for (const cfg of Object.values(BUCKET_MAP)) {
      if (!existingIds.has(cfg.name)) {
        await supabase.storage.createBucket(cfg.name, {
          public: cfg.isPublic,
          fileSizeLimit: MAX_FILE_SIZE_BYTES
        });
      }
    }
    return;
  }

  for (const cfg of Object.values(BUCKET_MAP)) {
    fs.mkdirSync(cfg.dir, { recursive: true });
  }
}

export async function saveBufferToBucket(
  kind: BucketKind,
  filename: string,
  buffer: Buffer,
  contentType?: string
): Promise<string> {
  const safeName = path.basename(filename);
  const mime = contentType || inferContentType(safeName);
  const cfg = BUCKET_MAP[kind];
  const supabase = getSupabaseAdmin();

  if (supabase && isSupabaseStorageMode()) {
    const { error } = await supabase.storage.from(cfg.name).upload(safeName, buffer, {
      contentType: mime,
      upsert: true
    });
    if (error) {
      throw new Error(`Error subiendo ${safeName} a Supabase Storage (${cfg.name}): ${error.message}`);
    }
    return safeName;
  }

  fs.mkdirSync(cfg.dir, { recursive: true });
  fs.writeFileSync(path.join(cfg.dir, safeName), buffer);
  return safeName;
}

export async function saveUploadedFile(kind: BucketKind, file: Express.Multer.File): Promise<string> {
  const ext = path.extname(file.originalname).toLowerCase();
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  return saveBufferToBucket(kind, safeName, file.buffer, file.mimetype);
}

export async function readBufferFromBucket(
  kind: BucketKind,
  filename: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const safeName = path.basename(filename);
  const cfg = BUCKET_MAP[kind];
  const supabase = getSupabaseAdmin();

  if (supabase && isSupabaseStorageMode()) {
    const { data, error } = await supabase.storage.from(cfg.name).download(safeName);
    if (error || !data) return null;
    const arr = await data.arrayBuffer();
    return {
      buffer: Buffer.from(arr),
      contentType: data.type || inferContentType(safeName)
    };
  }

  const fullPath = path.join(cfg.dir, safeName);
  if (!fs.existsSync(fullPath)) return null;
  return {
    buffer: fs.readFileSync(fullPath),
    contentType: inferContentType(safeName)
  };
}

function makeMemoryUploader(allowedExts: string[]) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE_BYTES },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!allowedExts.includes(ext)) {
        cb(new Error(`Formato no permitido (${ext}). Permitidos: ${allowedExts.join(', ')}`));
        return;
      }
      cb(null, true);
    }
  });
}

export const uploadConstancia = makeMemoryUploader(['.pdf', '.jpg', '.jpeg', '.png']);
export const uploadComprobante = makeMemoryUploader(['.pdf', '.jpg', '.jpeg', '.png']);
export const uploadFacturaFiles = makeMemoryUploader(['.pdf', '.xml']);
export const uploadPublico = makeMemoryUploader(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);
