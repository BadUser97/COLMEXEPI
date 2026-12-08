import { Pool } from 'pg';
import { CONFIG, isPostgresMode } from '../config.js';
import { applyPostgresMigrations, initDb } from './database.js';
import { seedDatabase } from './seed.js';
import { ensureStorageBuckets } from '../services/storageService.js';

async function run() {
  if (!isPostgresMode()) {
    console.error(
      'ERROR: DATABASE_URL no está definido en .env. Configura la cadena de conexión PostgreSQL de tu proyecto Supabase antes de ejecutar npm run db:migrate.'
    );
    process.exit(1);
  }

  const lower = CONFIG.databaseUrl.toLowerCase();
  const useSsl = !lower.includes('sslmode=disable') && !lower.includes('localhost') && !lower.includes('127.0.0.1');

  const pool = new Pool({
    connectionString: CONFIG.databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined
  });

  try {
    console.log('1/3 Aplicando migraciones SQL en Supabase PostgreSQL...');
    await applyPostgresMigrations(pool);
  } finally {
    await pool.end();
  }

  console.log('2/3 Verificando buckets en Supabase Storage...');
  await ensureStorageBuckets();

  console.log('3/3 Ejecutando carga inicial (seed) idempotente...');
  const db = await initDb();
  await seedDatabase(db);
  await db.close();

  console.log('Migración y seed en Supabase completados exitosamente.');
}

run().catch((err) => {
  console.error('Error durante la migración a Supabase:', err);
  process.exit(1);
});
