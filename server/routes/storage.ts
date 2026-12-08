import path from 'node:path';
import { Router } from 'express';
import { getStore } from '../db/store.js';
import { readBufferFromBucket } from '../services/storageService.js';
import { requireAuth, type AuthenticatedRequest } from '../utils/auth.js';

export const storageRouter = Router();

storageRouter.get('/constancias/:filename', requireAuth, async (req: AuthenticatedRequest, res) => {
  const safeName = path.basename(String(req.params.filename));
  const role = req.user!.role;

  if (role === 'evaluador') {
    res.status(403).json({ error: 'El rol evaluador no puede acceder a constancias personales.' });
    return;
  }

  if (role === 'asistente') {
    const owns = await getStore().userOwnsConstancia(req.user!.userId, safeName);
    if (!owns) {
      res.status(403).json({ error: 'Acceso denegado a este documento privado.' });
      return;
    }
  }

  const fileObj = await readBufferFromBucket('constancias', safeName);
  if (!fileObj) {
    res.status(404).json({ error: 'Archivo no encontrado.' });
    return;
  }

  res.setHeader('Content-Type', fileObj.contentType);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.send(fileObj.buffer);
});

storageRouter.get('/comprobantes/:filename', requireAuth, async (req: AuthenticatedRequest, res) => {
  const safeName = path.basename(String(req.params.filename));
  const role = req.user!.role;

  if (role === 'evaluador') {
    res.status(403).json({ error: 'Acceso denegado a comprobantes financieros.' });
    return;
  }

  if (role === 'asistente') {
    const owns = await getStore().userOwnsComprobanteOrInvoice(req.user!.userId, safeName);
    if (!owns) {
      res.status(403).json({ error: 'Acceso denegado a este comprobante privado.' });
      return;
    }
  }

  const fileObj = await readBufferFromBucket('comprobantes', safeName);
  if (!fileObj) {
    res.status(404).json({ error: 'Archivo no encontrado.' });
    return;
  }

  res.setHeader('Content-Type', fileObj.contentType);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.send(fileObj.buffer);
});
