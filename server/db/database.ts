import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool, type PoolClient } from 'pg';
import { CONFIG, DATA_DIR, ROOT_DIR, isPostgresMode } from '../config.js';
import type { DbDialect } from '../utils/dbHelpers.js';

export interface AppDatabase {
  dialect: DbDialect;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }>;
  insertReturningId(sql: string, params?: unknown[]): Promise<number | string>;
  transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

let activeDb: AppDatabase | null = null;
let initPromise: Promise<AppDatabase> | null = null;

/** Convierte placeholders `?` (estilo SQLite) a `$1, $2, ...` para PostgreSQL fuera de literales. */
function toPgPlaceholders(sql: string): string {
  let out = '';
  let idx = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function shouldUseSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable')) return false;
  return !lower.includes('localhost') && !lower.includes('127.0.0.1');
}

function wrapPgRunner(runner: Pool | PoolClient, poolToClose?: Pool): AppDatabase {
  return {
    dialect: 'postgres',
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await runner.query(toPgPlaceholders(sql), params);
      return res.rows[0] as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await runner.query(toPgPlaceholders(sql), params);
      return res.rows as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
      const res = await runner.query(toPgPlaceholders(sql), params);
      return { rowCount: res.rowCount ?? 0 };
    },
    async insertReturningId(sql: string, params: unknown[] = []): Promise<number | string> {
      const cleanSql = /\bRETURNING\b/i.test(sql) ? sql : `${sql.trim().replace(/;$/, '')} RETURNING id`;
      const res = await runner.query(toPgPlaceholders(cleanSql), params);
      return res.rows[0]?.id as number | string;
    },
    async transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
      if (!(runner instanceof Pool)) {
        return fn(this);
      }
      const client = await runner.connect();
      try {
        await client.query('BEGIN');
        const txDb = wrapPgRunner(client);
        const result = await fn(txDb);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async close(): Promise<void> {
      if (poolToClose) {
        await poolToClose.end();
      }
    }
  };
}

function wrapSqliteDb(db: DatabaseSync): AppDatabase {
  return {
    dialect: 'sqlite',
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...(params as never[])) as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
      const info = db.prepare(sql).run(...(params as never[]));
      return { rowCount: Number(info.changes ?? 0) };
    },
    async insertReturningId(sql: string, params: unknown[] = []): Promise<number | string> {
      const info = db.prepare(sql).run(...(params as never[]));
      return Number(info.lastInsertRowid);
    },
    async transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(this);
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    async close(): Promise<void> {
      db.close();
    }
  };
}

export function initializeSqliteSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nombre TEXT NOT NULL,
      apellido_paterno TEXT NOT NULL,
      apellido_materno TEXT,
      edad INTEGER,
      sexo TEXT,
      institucion TEXT NOT NULL,
      hospedaje TEXT,
      pais TEXT DEFAULT 'México',
      role TEXT NOT NULL DEFAULT 'asistente' CHECK (role IN ('asistente', 'evaluador', 'tesoreria', 'super_admin')),
      categoria_tarifa TEXT NOT NULL DEFAULT 'profesional' CHECK (categoria_tarifa IN ('socio_activo', 'estudiante', 'profesional', 'aspirante_socio')),
      estatus_validacion TEXT NOT NULL DEFAULT 'pendiente' CHECK (estatus_validacion IN ('pendiente', 'aprobado', 'rechazado')),
      documento_url TEXT,
      motivo_rechazo TEXT,
      socio_folio TEXT,
      socio_vigencia_desde TEXT,
      socio_vigencia_hasta TEXT,
      credencial_socio_emitida_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ejes_tematicos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS temas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      eje_id INTEGER NOT NULL REFERENCES ejes_tematicos(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subtemas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tema_id INTEGER NOT NULL REFERENCES temas(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS abstracts (
      id TEXT PRIMARY KEY,
      folio TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      eje_id INTEGER REFERENCES ejes_tematicos(id),
      tema_id INTEGER REFERENCES temas(id),
      subtema_id INTEGER REFERENCES subtemas(id),
      palabras_clave TEXT NOT NULL,
      introduccion TEXT NOT NULL,
      metodos TEXT NOT NULL,
      resultados TEXT NOT NULL,
      conclusiones TEXT NOT NULL,
      conteo_palabras INTEGER NOT NULL,
      estatus TEXT NOT NULL DEFAULT 'borrador' CHECK (estatus IN ('borrador', 'en_revision', 'correcciones', 'aceptado', 'rechazado')),
      modalidad_asignada TEXT CHECK (modalidad_asignada IN ('oral', 'cartel') OR modalidad_asignada IS NULL),
      comentarios_comite TEXT,
      estatus_pago TEXT NOT NULL DEFAULT 'no_aplica' CHECK (estatus_pago IN ('no_aplica', 'pendiente_pago', 'en_validacion', 'pagado', 'exento_socio')),
      autoriza_difusion_posterior INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS abstract_authors (
      id TEXT PRIMARY KEY,
      abstract_id TEXT NOT NULL REFERENCES abstracts(id) ON DELETE CASCADE,
      profesion TEXT,
      nombre TEXT NOT NULL,
      apellidos TEXT NOT NULL,
      email TEXT NOT NULL,
      institucion TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'coautor' CHECK (rol IN ('principal', 'coautor')),
      es_ponente INTEGER NOT NULL DEFAULT 0,
      orden INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS abstract_reviews (
      id TEXT PRIMARY KEY,
      abstract_id TEXT NOT NULL REFERENCES abstracts(id) ON DELETE CASCADE,
      evaluator_id TEXT NOT NULL REFERENCES users(id),
      score_relevancia INTEGER CHECK (score_relevancia BETWEEN 1 AND 5),
      score_metodologia INTEGER CHECK (score_metodologia BETWEEN 1 AND 5),
      score_resultados INTEGER CHECK (score_resultados BETWEEN 1 AND 5),
      score_conclusiones INTEGER CHECK (score_conclusiones BETWEEN 1 AND 5),
      promedio REAL GENERATED ALWAYS AS (
        (score_relevancia + score_metodologia + score_resultados + score_conclusiones) / 4.0
      ) STORED,
      modalidad_sugerida TEXT,
      observaciones TEXT,
      estatus_revision TEXT DEFAULT 'asignado' CHECK (estatus_revision IN ('asignado', 'completado')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      folio_pago TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tipo_pago TEXT NOT NULL CHECK (tipo_pago IN ('inscripcion', 'resumenes')),
      metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('spei', 'en_sitio')),
      monto_mxn REAL NOT NULL,
      comprobante_url TEXT,
      referencia_externa TEXT,
      estatus TEXT NOT NULL DEFAULT 'por_autorizar' CHECK (estatus IN ('por_autorizar', 'validado', 'rechazado')),
      qr_acceso_token TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payment_abstracts (
      payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      abstract_id TEXT NOT NULL REFERENCES abstracts(id) ON DELETE CASCADE,
      PRIMARY KEY (payment_id, abstract_id)
    );

    CREATE TABLE IF NOT EXISTS billing_invoices (
      id TEXT PRIMARY KEY,
      payment_id TEXT UNIQUE NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      rfc TEXT NOT NULL,
      razon_social TEXT NOT NULL,
      regimen_fiscal TEXT NOT NULL,
      codigo_postal TEXT NOT NULL,
      uso_cfdi TEXT NOT NULL,
      email_facturacion TEXT NOT NULL,
      factura_pdf_url TEXT,
      factura_xml_url TEXT,
      estatus_factura TEXT DEFAULT 'solicitada' CHECK (estatus_factura IN ('solicitada', 'emitida')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS program_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dia TEXT NOT NULL CHECK (dia IN ('precongreso', 'dia_1', 'dia_2', 'dia_3')),
      fecha TEXT NOT NULL,
      hora_inicio TEXT NOT NULL,
      hora_fin TEXT NOT NULL,
      tipo TEXT NOT NULL,
      titulo TEXT NOT NULL,
      ponentes TEXT,
      sala TEXT
    );

    CREATE TABLE IF NOT EXISTS radar_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numero_sesion INTEGER NOT NULL,
      titulo TEXT NOT NULL,
      fecha TEXT NOT NULL,
      articulo_pdf_url TEXT,
      grabacion_url TEXT
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      email TEXT NOT NULL,
      asunto TEXT NOT NULL,
      mensaje TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS email_outbox (
      id TEXT PRIMARY KEY,
      recipient_email TEXT NOT NULL,
      event_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const absCols = db.prepare("PRAGMA table_info('abstracts')").all() as Array<{ name: string }>;
  if (!absCols.some((c) => c.name === 'autoriza_difusion_posterior')) {
    db.exec('ALTER TABLE abstracts ADD COLUMN autoriza_difusion_posterior INTEGER NOT NULL DEFAULT 0;');
  }
  const userCols = db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'socio_folio')) {
    db.exec('ALTER TABLE users ADD COLUMN socio_folio TEXT;');
  }
  if (!userCols.some((c) => c.name === 'socio_vigencia_desde')) {
    db.exec('ALTER TABLE users ADD COLUMN socio_vigencia_desde TEXT;');
  }
  if (!userCols.some((c) => c.name === 'socio_vigencia_hasta')) {
    db.exec('ALTER TABLE users ADD COLUMN socio_vigencia_hasta TEXT;');
  }
  if (!userCols.some((c) => c.name === 'credencial_socio_emitida_at')) {
    db.exec('ALTER TABLE users ADD COLUMN credencial_socio_emitida_at TEXT;');
  }
}

export async function applyPostgresMigrations(pool: Pool): Promise<void> {
  const migrationsDir = path.join(ROOT_DIR, 'supabase', 'migrations');
  if (!fs.existsSync(migrationsDir)) return;

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await pool.query(sql);
  }
}

export async function initDb(): Promise<AppDatabase> {
  if (activeDb) return activeDb;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (isPostgresMode()) {
      const pool = new Pool({
        connectionString: CONFIG.databaseUrl,
        ssl: shouldUseSsl(CONFIG.databaseUrl) ? { rejectUnauthorized: false } : undefined,
        max: 10
      });

      // Verifica conexión y aplica migraciones idempotentes si aún no existe la tabla `users`
      const tableCheck = await pool.query<{ exists: string | null }>(
        "SELECT to_regclass('public.users') AS exists"
      );
      if (!tableCheck.rows[0]?.exists) {
        await applyPostgresMigrations(pool);
      }

      activeDb = wrapPgRunner(pool, pool);
      return activeDb;
    }

    fs.mkdirSync(DATA_DIR, { recursive: true });
    const dbName = process.env.NODE_ENV === 'test' ? 'colmexepi.test.db' : 'colmexepi.db';
    const dbPath = path.join(DATA_DIR, dbName);
    if (process.env.NODE_ENV === 'test' && fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath);
    }

    const sqlite = new DatabaseSync(dbPath);
    sqlite.exec('PRAGMA foreign_keys = ON;');
    sqlite.exec('PRAGMA journal_mode = WAL;');
    initializeSqliteSchema(sqlite);

    activeDb = wrapSqliteDb(sqlite);
    return activeDb;
  })();

  return initPromise;
}

export function getDb(): AppDatabase {
  if (!activeDb) {
    throw new Error('Base de datos no inicializada. Llama a await initDb() durante el arranque.');
  }
  return activeDb;
}
