import crypto from 'node:crypto';
import { Router } from 'express';
import { getStore } from '../db/store.js';
import { CONFIG, DATOS_BANCARIOS_SPEI, TARIFAS_MXN } from '../config.js';
import { generateProgramPdfBuffer, type ProgramSessionRow } from '../services/pdfService.js';
import { sendTransactionalEmail } from '../services/emailService.js';

export const publicRouter = Router();

publicRouter.get('/program', async (_req, res) => {
  const sessions = await getStore().getProgramSessions();
  res.json({ sessions });
});

publicRouter.get('/program/pdf', async (_req, res) => {
  const rows = await getStore().getProgramSessions();
  const normalized: ProgramSessionRow[] = rows.map((r) => ({
    dia: String(r.dia),
    fecha: String(r.fecha),
    hora_inicio: String(r.hora_inicio),
    hora_fin: String(r.hora_fin),
    tipo: String(r.tipo),
    titulo: String(r.titulo),
    ponentes: String(r.ponentes || ''),
    sala: String(r.sala || '')
  }));
  const buffer = await generateProgramPdfBuffer(normalized);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="Programa-COLMEXEPI-2027.pdf"');
  res.send(buffer);
});

publicRouter.get('/radar', async (_req, res) => {
  const sessions = await getStore().getRadarSessions();
  res.json({ sessions });
});

publicRouter.get('/catalog', async (_req, res) => {
  const catalog = await getStore().getCatalog();
  res.json(catalog);
});

publicRouter.get('/pricing', (_req, res) => {
  res.json({
    tarifas: TARIFAS_MXN,
    datosBancarios: DATOS_BANCARIOS_SPEI
  });
});

publicRouter.post('/contact', async (req, res) => {
  const { nombre, email, asunto, mensaje, skipEmail } = req.body ?? {};
  if (!nombre?.trim() || !email?.trim() || !asunto?.trim() || !mensaje?.trim()) {
    res.status(400).json({ error: 'Todos los campos del formulario de contacto son obligatorios.' });
    return;
  }
  const id = crypto.randomUUID();
  await getStore().createContactMessage({
    id,
    nombre: nombre.trim(),
    email: email.trim(),
    asunto: asunto.trim(),
    mensaje: mensaje.trim()
  });

  if (!skipEmail) {
    await sendTransactionalEmail({
      to: CONFIG.contactRecipientEmail,
      replyTo: email.trim(),
      eventType: 'contacto_informes',
      subject: `[Informes Landing] ${asunto.trim()} — ${nombre.trim()}`,
      bodyText: `Nuevo mensaje de informes desde la landing page de COLMEXEPI 2027:\n\nFolio mensaje: ${id}\nNombre: ${nombre.trim()}\nCorreo de contacto: ${email.trim()}\nAsunto: ${asunto.trim()}\n\nMensaje:\n${mensaje.trim()}`
    });
  }

  res.status(201).json({ ok: true, id, message: 'Mensaje recibido por el equipo de COLMEXEPI A.C.' });
});
