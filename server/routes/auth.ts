import crypto from 'node:crypto';
import { Router } from 'express';
import { getStore } from '../db/store.js';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  requireAuth,
  type AuthenticatedRequest
} from '../utils/auth.js';
import type { TarifaCategoria, UserRole } from '../config.js';
import { saveUploadedFile, uploadConstancia } from '../services/storageService.js';
import { sendTransactionalEmail } from '../services/emailService.js';

export const authRouter = Router();

function sanitizeUserRow(row: Record<string, unknown>) {
  const copy = { ...row };
  delete copy.password_hash;
  return copy;
}

authRouter.post('/register', uploadConstancia.single('documento'), async (req, res) => {
  try {
    const {
      email,
      password,
      nombre,
      apellido_paterno,
      apellido_materno,
      edad,
      sexo,
      institucion,
      hospedaje,
      pais,
      categoria_tarifa
    } = req.body ?? {};

    if (!email?.trim() || !password || !nombre?.trim() || !apellido_paterno?.trim() || !institucion?.trim()) {
      res.status(400).json({ error: 'Completa los campos obligatorios: email, contraseña, nombre, apellido paterno e institución.' });
      return;
    }
    if (String(password).length < 8) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
      return;
    }

    const validCategories: TarifaCategoria[] = ['socio_activo', 'estudiante', 'profesional', 'aspirante_socio'];
    const categoria: TarifaCategoria = validCategories.includes(categoria_tarifa)
      ? categoria_tarifa
      : 'profesional';

    const store = getStore();
    const existing = await store.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo electrónico.' });
      return;
    }

    const id = crypto.randomUUID();
    const passwordHash = hashPassword(String(password));
    let docUrl: string | null = null;
    if (req.file) {
      const savedName = await saveUploadedFile('constancias', req.file);
      docUrl = `/api/storage/constancias/${savedName}`;
    }
    const estatusValidacion = categoria === 'profesional' ? 'aprobado' : 'pendiente';

    const user = await store.createUser({
      id,
      email: email.trim().toLowerCase(),
      password_hash: passwordHash,
      nombre: nombre.trim(),
      apellido_paterno: apellido_paterno.trim(),
      apellido_materno: apellido_materno?.trim() || null,
      edad: edad ? Number(edad) : null,
      sexo: sexo?.trim() || null,
      institucion: institucion.trim(),
      hospedaje: hospedaje?.trim() || null,
      pais: pais?.trim() || 'México',
      categoria_tarifa: categoria,
      estatus_validacion: estatusValidacion,
      documento_url: docUrl
    });

    const token = signJwt({ userId: id, email: String(user.email), role: user.role as UserRole });

    await sendTransactionalEmail({
      to: String(user.email),
      eventType: 'cuenta_registrada',
      subject: 'Bienvenido(a) al Primer Congreso Mexicano de Epidemiología — COLMEXEPI A.C.',
      bodyText: `Hola ${nombre},\n\nTu registro en el portal de COLMEXEPI A.C. (6–9 abril 2027, Utopía Mixiuhca, CDMX) ha sido completado.\nCategoría seleccionada: ${categoria} (Estatus: ${estatusValidacion}).\n\nAtentamente,\nColegio Mexicano de Epidemiología A.C.`
    });

    res.cookie('colmexepi_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    res.status(201).json({ token, user: sanitizeUserRow(user) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error al registrar cuenta.' });
  }
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email?.trim() || !password) {
    res.status(400).json({ error: 'Ingresa correo y contraseña.' });
    return;
  }

  const user = await getStore().findUserByEmail(email);
  if (!user || !verifyPassword(String(password), String(user.password_hash))) {
    res.status(401).json({ error: 'Credenciales inválidas.' });
    return;
  }

  const token = signJwt({
    userId: String(user.id),
    email: String(user.email),
    role: user.role as UserRole
  });

  res.cookie('colmexepi_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.json({ token, user: sanitizeUserRow(user) });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('colmexepi_token');
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await getStore().findUserById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  res.json({ user: sanitizeUserRow(user) });
});
