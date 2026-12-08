import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { CONFIG, ROOT_DIR, isSupabaseStorageMode } from './config.js';
import { getStore, initStore } from './db/store.js';
import { ensureStorageBuckets, readBufferFromBucket } from './services/storageService.js';
import { publicRouter } from './routes/public.js';
import { authRouter } from './routes/auth.js';
import { appRouter } from './routes/app.js';
import { adminRouter } from './routes/admin.js';
import { storageRouter } from './routes/storage.js';

export async function createServerApp() {
  await ensureStorageBuckets();
  await initStore();

  const app = express();
  app.use(cors({ origin: CONFIG.clientUrl, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Bucket público CDN (Supabase Storage o local)
  app.get('/storage-public/:filename', async (req, res) => {
    const safeName = path.basename(String(req.params.filename));
    const fileObj = await readBufferFromBucket('publico', safeName);
    if (!fileObj) {
      res.status(404).json({ error: 'Recurso público no encontrado.' });
      return;
    }
    res.setHeader('Content-Type', fileObj.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.send(fileObj.buffer);
  });

  // API Routes
  app.get('/api/health', async (_req, res) => {
    try {
      const current = getStore();
      await current.ping();
      res.json({
        ok: true,
        service: 'COLMEXEPI A.C. API',
        event: 'Primer Congreso Mexicano de Epidemiología 2027',
        database: current.backend,
        storage: isSupabaseStorageMode() ? 'supabase-storage' : 'local-storage'
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Error de conectividad con la base de datos.'
      });
    }
  });

  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/app', appRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/storage', storageRouter);

  // En producción sirve el build estático de Vite
  const distDir = path.join(ROOT_DIR, 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

if (process.env.NODE_ENV !== 'test') {
  createServerApp()
    .then((app) => {
      const store = getStore();
      app.listen(CONFIG.port, () => {
        console.log(
          `COLMEXEPI A.C. API escuchando en http://localhost:${CONFIG.port} [DB: ${store.backend} | Storage: ${
            isSupabaseStorageMode() ? 'supabase-storage' : 'local-storage'
          }]`
        );
      });
    })
    .catch((err) => {
      console.error('Error iniciando servidor COLMEXEPI A.C.:', err);
      process.exit(1);
    });
}
