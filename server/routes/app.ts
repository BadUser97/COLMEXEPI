import crypto from 'node:crypto';
import { Router } from 'express';
import { getStore } from '../db/store.js';
import { TARIFAS_MXN, type TarifaCategoria } from '../config.js';
import { hashPassword, verifyPassword, requireAuth, type AuthenticatedRequest } from '../utils/auth.js';
import { validateAbstractPayload, validateCfdi40, type AuthorInput } from '../utils/validation.js';
import { saveUploadedFile, uploadComprobante, uploadConstancia } from '../services/storageService.js';
import { sendTransactionalEmail } from '../services/emailService.js';
import {
  generateAbstractPdfBuffer,
  generateMemberCredentialPdfBuffer,
  generatePaymentTicketPdfBuffer
} from '../services/pdfService.js';

export const appRouter = Router();
appRouter.use(requireAuth);

function computeUserPricing(
  user: Record<string, unknown>,
  hasValidatedInscripcion: boolean
): {
  categoriaAplicada: TarifaCategoria;
  inscripcionMxn: number;
  porResumenMxn: number;
  beneficioSocioActivo: boolean;
  socioFolio: string | null;
  socioVigenciaDesde: string | null;
  socioVigenciaHasta: string | null;
  credencialEmitida: boolean;
} {
  const rawCat = (user.categoria_tarifa as TarifaCategoria) || 'profesional';
  const validada = user.estatus_validacion === 'aprobado';
  const categoriaAplicada: TarifaCategoria = validada ? rawCat : 'profesional';
  const info = TARIFAS_MXN[categoriaAplicada] || TARIFAS_MXN.profesional;
  const beneficioSocioActivo = categoriaAplicada === 'socio_activo' && hasValidatedInscripcion;
  return {
    categoriaAplicada,
    inscripcionMxn: info.inscripcion,
    porResumenMxn: beneficioSocioActivo ? 0 : info.porResumen === 0 ? 1100 : info.porResumen,
    beneficioSocioActivo,
    socioFolio: user.socio_folio ? String(user.socio_folio) : null,
    socioVigenciaDesde: user.socio_vigencia_desde ? String(user.socio_vigencia_desde).slice(0, 10) : null,
    socioVigenciaHasta: user.socio_vigencia_hasta ? String(user.socio_vigencia_hasta).slice(0, 10) : null,
    credencialEmitida: Boolean(user.credencial_socio_emitida_at)
  };
}

// ======================= MI CUENTA =======================
appRouter.put('/account', async (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const userId = req.user!.userId;
  const current = await store.findUserById(userId);
  if (!current) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }

  const {
    nombre,
    apellido_paterno,
    apellido_materno,
    edad,
    sexo,
    institucion,
    hospedaje,
    pais,
    categoria_tarifa,
    current_password,
    new_password
  } = req.body ?? {};

  if (!nombre?.trim() || !apellido_paterno?.trim() || !institucion?.trim()) {
    res.status(400).json({ error: 'Nombre, apellido paterno e institución son obligatorios.' });
    return;
  }

  let newPasswordHash = String(current.password_hash);
  if (new_password) {
    if (!current_password || !verifyPassword(String(current_password), newPasswordHash)) {
      res.status(400).json({ error: 'La contraseña actual no es correcta.' });
      return;
    }
    if (String(new_password).length < 8) {
      res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    newPasswordHash = hashPassword(String(new_password));
  }

  const validCategories: TarifaCategoria[] = ['socio_activo', 'estudiante', 'profesional', 'aspirante_socio'];
  const nextCategoria: TarifaCategoria = validCategories.includes(categoria_tarifa)
    ? categoria_tarifa
    : (current.categoria_tarifa as TarifaCategoria);

  let nextEstatusValidacion = String(current.estatus_validacion);
  if (nextCategoria !== current.categoria_tarifa) {
    nextEstatusValidacion = nextCategoria === 'profesional' ? 'aprobado' : 'pendiente';
  }

  const updated = await store.updateUserProfile(userId, {
    nombre: nombre.trim(),
    apellido_paterno: apellido_paterno.trim(),
    apellido_materno: apellido_materno?.trim() || null,
    edad: edad ? Number(edad) : null,
    sexo: sexo?.trim() || null,
    institucion: institucion.trim(),
    hospedaje: hospedaje?.trim() || null,
    pais: pais?.trim() || 'México',
    categoria_tarifa: nextCategoria,
    estatus_validacion: nextEstatusValidacion,
    password_hash: newPasswordHash
  });

  const safe = { ...updated };
  delete safe.password_hash;
  res.json({ user: safe });
});

appRouter.post('/account/constancia', uploadConstancia.single('documento'), async (req: AuthenticatedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Adjunta un archivo PDF, JPG o PNG (máx. 5 MB).' });
    return;
  }
  const savedName = await saveUploadedFile('constancias', req.file);
  const docUrl = `/api/storage/constancias/${savedName}`;
  const categoria = req.body?.categoria_tarifa;
  const validCategories: TarifaCategoria[] = ['socio_activo', 'estudiante', 'profesional', 'aspirante_socio'];
  const nextCat = validCategories.includes(categoria) ? categoria : undefined;

  const updated = await getStore().updateUserConstancia(req.user!.userId, docUrl, nextCat);
  const safe = { ...updated };
  delete safe.password_hash;
  res.json({ user: safe, documento_url: docUrl });
});

appRouter.get('/account/credencial/pdf', async (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const user = await store.findUserById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  if (user.categoria_tarifa !== 'socio_activo' || user.estatus_validacion !== 'aprobado' || !user.credencial_socio_emitida_at) {
    res.status(400).json({ error: 'Tu credencial oficial de Socio Activo aún no ha sido emitida por Conciliación.' });
    return;
  }
  const inscr = await store.getLatestValidatedInscripcionPayment(req.user!.userId);
  if (!inscr) {
    res.status(400).json({ error: 'No se encontró pago de inscripción anual validado.' });
    return;
  }

  const buffer = await generateMemberCredentialPdfBuffer({
    socioFolio: String(user.socio_folio || 'SOC-2027-0001'),
    nombreCompleto: `${user.nombre} ${user.apellido_paterno} ${user.apellido_materno || ''}`.trim(),
    email: String(user.email),
    institucion: String(user.institucion || ''),
    pais: String(user.pais || 'México'),
    vigenciaDesde: String(user.socio_vigencia_desde || String(inscr.created_at || '').slice(0, 10)).slice(0, 10),
    vigenciaHasta: String(user.socio_vigencia_hasta || '').slice(0, 10),
    pagoFolio: String(inscr.folio_pago),
    pagoMontoMxn: Number(inscr.monto_mxn || 0),
    fechaEmision: String(user.credencial_socio_emitida_at).slice(0, 10)
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Credencial-${user.socio_folio || 'COLMEXEPI'}.pdf"`);
  res.send(buffer);
});

// ======================= RESÚMENES CIENTÍFICOS =======================
appRouter.get('/abstracts', async (req: AuthenticatedRequest, res) => {
  const abstracts = await getStore().listUserAbstracts(req.user!.userId);
  res.json({ abstracts });
});

appRouter.get('/abstracts/:id', async (req: AuthenticatedRequest, res) => {
  const abs = await getStore().loadAbstractWithDetails(String(req.params.id));
  if (!abs || abs.user_id !== req.user!.userId) {
    res.status(404).json({ error: 'Resumen no encontrado.' });
    return;
  }
  res.json({ abstract: abs });
});

appRouter.post('/abstracts', async (req: AuthenticatedRequest, res) => {
  const body = req.body ?? {};
  const mode: 'borrador' | 'en_revision' = body.mode === 'en_revision' ? 'en_revision' : 'borrador';
  const store = getStore();
  let authors: AuthorInput[] = Array.isArray(body.authors) ? body.authors : [];

  if (authors.length === 0) {
    const currentUser = await store.findUserById(req.user!.userId);
    if (currentUser) {
      authors = [
        {
          profesion: '',
          nombre: String(currentUser.nombre || ''),
          apellidos: `${currentUser.apellido_paterno || ''} ${currentUser.apellido_materno || ''}`.trim(),
          email: String(currentUser.email || req.user!.email),
          institucion: String(currentUser.institucion || 'COLMEXEPI'),
          rol: 'principal',
          es_ponente: true
        }
      ];
    }
  }

  const contenido = body.contenido !== undefined ? String(body.contenido || '') : String(body.introduccion || '');
  const autorizaDifusion = Boolean(body.autoriza_difusion_posterior);

  const check = validateAbstractPayload({
    titulo: String(body.titulo || ''),
    eje_id: body.eje_id ? Number(body.eje_id) : null,
    tema_id: body.tema_id ? Number(body.tema_id) : null,
    subtema_id: body.subtema_id ? Number(body.subtema_id) : null,
    palabras_clave: Array.isArray(body.palabras_clave) ? body.palabras_clave : [],
    contenido,
    metodos: String(body.metodos || ''),
    resultados: String(body.resultados || ''),
    conclusiones: String(body.conclusiones || ''),
    authors,
    autoriza_difusion_posterior: autorizaDifusion,
    mode
  });

  if (!check.valid) {
    res.status(400).json({ error: check.errors.join(' '), errors: check.errors });
    return;
  }

  const id = crypto.randomUUID();
  const folio = await store.generateNextAbstractFolio();
  const keywords = (Array.isArray(body.palabras_clave) ? body.palabras_clave : [])
    .map((k: string) => String(k).trim())
    .filter(Boolean);

  const created = await store.createAbstract(
    {
      id,
      folio,
      user_id: req.user!.userId,
      titulo: String(body.titulo).trim(),
      eje_id: body.eje_id ? Number(body.eje_id) : null,
      tema_id: body.tema_id ? Number(body.tema_id) : null,
      subtema_id: body.subtema_id ? Number(body.subtema_id) : null,
      palabras_clave: keywords,
      introduccion: check.sanitized.introduccion,
      metodos: check.sanitized.metodos,
      resultados: check.sanitized.resultados,
      conclusiones: check.sanitized.conclusiones,
      conteo_palabras: check.bodyWordCount,
      autoriza_difusion_posterior: autorizaDifusion,
      estatus: mode
    },
    authors
  );

  if (mode === 'en_revision') {
    await sendTransactionalEmail({
      to: req.user!.email,
      eventType: 'resumen_recibido',
      subject: `Confirmación de recepción de propuesta ${folio} — COLMEXEPI 2027`,
      bodyText: `Hemos recibido tu propuesta "${String(body.titulo).trim()}" con folio ${folio}.\nConteo verificado: ${check.bodyWordCount}/300 palabras.\nUso del contenido posterior al evento: ${autorizaDifusion ? 'Sí autoriza' : 'No autoriza'}.\nEl Comité Científico evaluará el trabajo en modalidad doble ciego.`
    });
  }

  res.status(201).json({ abstract: created });
});

appRouter.put('/abstracts/:id', async (req: AuthenticatedRequest, res) => {
  const absId = String(req.params.id);
  const store = getStore();
  const existing = await store.getOwnedAbstract(absId, req.user!.userId);

  if (!existing) {
    res.status(404).json({ error: 'Propuesta no encontrada.' });
    return;
  }

  if (!['borrador', 'correcciones'].includes(String(existing.estatus))) {
    res.status(400).json({ error: 'Solo puedes editar propuestas en estado Borrador o Con correcciones.' });
    return;
  }

  const body = req.body ?? {};
  const mode: 'borrador' | 'en_revision' = body.mode === 'en_revision' ? 'en_revision' : 'borrador';
  let authors: AuthorInput[] = Array.isArray(body.authors) ? body.authors : [];

  if (authors.length === 0) {
    const currentDetails = await store.loadAbstractWithDetails(absId);
    const prevAuthors = (currentDetails?.authors as AuthorInput[] | undefined) || [];
    if (prevAuthors.length > 0) {
      authors = prevAuthors;
    } else {
      const currentUser = await store.findUserById(req.user!.userId);
      if (currentUser) {
        authors = [
          {
            profesion: '',
            nombre: String(currentUser.nombre || ''),
            apellidos: `${currentUser.apellido_paterno || ''} ${currentUser.apellido_materno || ''}`.trim(),
            email: String(currentUser.email || req.user!.email),
            institucion: String(currentUser.institucion || 'COLMEXEPI'),
            rol: 'principal',
            es_ponente: true
          }
        ];
      }
    }
  }

  const contenido = body.contenido !== undefined ? String(body.contenido || '') : String(body.introduccion || '');
  const autorizaDifusion = Boolean(body.autoriza_difusion_posterior);

  const check = validateAbstractPayload({
    titulo: String(body.titulo || ''),
    eje_id: body.eje_id ? Number(body.eje_id) : null,
    tema_id: body.tema_id ? Number(body.tema_id) : null,
    subtema_id: body.subtema_id ? Number(body.subtema_id) : null,
    palabras_clave: Array.isArray(body.palabras_clave) ? body.palabras_clave : [],
    contenido,
    metodos: String(body.metodos || ''),
    resultados: String(body.resultados || ''),
    conclusiones: String(body.conclusiones || ''),
    authors,
    autoriza_difusion_posterior: autorizaDifusion,
    mode
  });

  if (!check.valid) {
    res.status(400).json({ error: check.errors.join(' '), errors: check.errors });
    return;
  }

  const keywords = (Array.isArray(body.palabras_clave) ? body.palabras_clave : [])
    .map((k: string) => String(k).trim())
    .filter(Boolean);

  const updated = await store.updateAbstract(
    absId,
    {
      titulo: String(body.titulo).trim(),
      eje_id: body.eje_id ? Number(body.eje_id) : null,
      tema_id: body.tema_id ? Number(body.tema_id) : null,
      subtema_id: body.subtema_id ? Number(body.subtema_id) : null,
      palabras_clave: keywords,
      introduccion: check.sanitized.introduccion,
      metodos: check.sanitized.metodos,
      resultados: check.sanitized.resultados,
      conclusiones: check.sanitized.conclusiones,
      conteo_palabras: check.bodyWordCount,
      autoriza_difusion_posterior: autorizaDifusion,
      estatus: mode
    },
    authors
  );

  if (mode === 'en_revision' && existing.estatus !== 'en_revision') {
    await sendTransactionalEmail({
      to: req.user!.email,
      eventType: 'resumen_recibido',
      subject: `Confirmación de envío a revisión (${existing.folio}) — COLMEXEPI 2027`,
      bodyText: `Tu propuesta "${String(body.titulo).trim()}" (${existing.folio}) fue enviada a revisión doble ciego.\nConteo verificado: ${check.bodyWordCount}/300 palabras.\nUso del contenido posterior al evento: ${autorizaDifusion ? 'Sí autoriza' : 'No autoriza'}.`
    });
  }

  res.json({ abstract: updated });
});

appRouter.delete('/abstracts/:id', async (req: AuthenticatedRequest, res) => {
  const absId = String(req.params.id);
  const store = getStore();
  const existing = await store.getOwnedAbstract(absId, req.user!.userId);
  if (!existing) {
    res.status(404).json({ error: 'Resumen no encontrado.' });
    return;
  }
  if (!['borrador', 'rechazado'].includes(String(existing.estatus))) {
    res.status(400).json({ error: 'Solo puedes eliminar resúmenes en Borrador o Rechazado.' });
    return;
  }
  await store.deleteAbstract(absId);
  res.json({ ok: true });
});

appRouter.get('/abstracts/:id/pdf', async (req: AuthenticatedRequest, res) => {
  const abs = await getStore().loadAbstractWithDetails(String(req.params.id));
  if (!abs || abs.user_id !== req.user!.userId) {
    res.status(404).json({ error: 'Resumen no encontrado.' });
    return;
  }
  const buffer = await generateAbstractPdfBuffer(abs as Parameters<typeof generateAbstractPdfBuffer>[0]);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${abs.folio}.pdf"`);
  res.send(buffer);
});

// ======================= PAGOS Y FACTURACIÓN CFDI 4.0 =======================
appRouter.get('/payments', async (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const userId = req.user!.userId;
  const user = (await store.findUserById(userId))!;
  const [payments, inscr] = await Promise.all([
    store.listUserPayments(userId),
    store.getLatestValidatedInscripcionPayment(userId)
  ]);
  const pricing = computeUserPricing(user, Boolean(inscr));

  const enriched: Array<Record<string, unknown>> = await Promise.all(
    payments.map(async (p) => {
      const [invoice, abstracts] = await Promise.all([
        store.getInvoiceByPaymentId(String(p.id)),
        store.listPaymentAbstracts(String(p.id))
      ]);
      return {
        ...p,
        monto_mxn: Number(p.monto_mxn || 0),
        invoice,
        abstracts,
        ticketPdfUrl: p.estatus === 'validado' ? `/api/app/payments/${p.id}/ticket/pdf` : null
      };
    })
  );

  const totalPagado = enriched
    .filter((p) => p.estatus === 'validado')
    .reduce((acc, p) => acc + Number(p.monto_mxn || 0), 0);
  const porAutorizar = enriched
    .filter((p) => p.estatus === 'por_autorizar')
    .reduce((acc, p) => acc + Number(p.monto_mxn || 0), 0);

  res.json({
    pricing,
    kpis: {
      totalPagado,
      porAutorizar,
      totalGeneral: totalPagado + porAutorizar
    },
    payments: enriched
  });
});

appRouter.get('/payments/:id/ticket/pdf', async (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const paymentId = String(req.params.id);
  const payment = await store.getOwnedPayment(paymentId, req.user!.userId);
  if (!payment) {
    res.status(404).json({ error: 'Pago no encontrado.' });
    return;
  }
  if (payment.estatus !== 'validado') {
    res.status(400).json({ error: 'El ticket en PDF se habilita únicamente cuando Tesorería valida el pago.' });
    return;
  }

  const [user, abstracts] = await Promise.all([
    store.findUserById(req.user!.userId),
    store.listPaymentAbstracts(paymentId)
  ]);

  const buffer = await generatePaymentTicketPdfBuffer({
    folioPago: String(payment.folio_pago),
    controlCode: String(payment.qr_acceso_token || payment.id),
    titularNombre: user ? `${user.nombre} ${user.apellido_paterno} ${user.apellido_materno || ''}`.trim() : req.user!.email,
    titularEmail: user ? String(user.email) : req.user!.email,
    institucion: user ? String(user.institucion || '') : '',
    categoria: user ? String(user.categoria_tarifa || '') : '',
    tipoPago: String(payment.tipo_pago),
    metodoPago: String(payment.metodo_pago),
    montoMxn: Number(payment.monto_mxn || 0),
    referencia: payment.referencia_externa ? String(payment.referencia_externa) : null,
    fechaRegistro: String(payment.created_at || '').slice(0, 10),
    abstracts: abstracts.map((a) => ({ folio: String(a.folio), titulo: String(a.titulo) }))
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Ticket-${payment.folio_pago}.pdf"`);
  res.send(buffer);
});

appRouter.post('/payments/offline', uploadComprobante.single('comprobante'), async (req: AuthenticatedRequest, res) => {
  try {
    const store = getStore();
    const userId = req.user!.userId;
    const { tipo_pago, metodo_pago, monto_mxn, referencia_externa } = req.body ?? {};
    let abstractIds: string[] = [];
    if (req.body?.abstract_ids) {
      abstractIds = typeof req.body.abstract_ids === 'string'
        ? JSON.parse(req.body.abstract_ids)
        : req.body.abstract_ids;
    }

    if (!['inscripcion', 'resumenes'].includes(tipo_pago)) {
      res.status(400).json({ error: 'tipo_pago inválido.' });
      return;
    }
    if (!['spei', 'en_sitio'].includes(metodo_pago)) {
      res.status(400).json({ error: 'metodo_pago debe ser spei o en_sitio.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Debes adjuntar el voucher o comprobante de transferencia (PDF/JPG/PNG, máx. 5 MB).' });
      return;
    }
    const monto = Number(monto_mxn);
    if (!Number.isFinite(monto) || monto <= 0) {
      res.status(400).json({ error: 'Ingresa un monto válido en MXN.' });
      return;
    }

    if (tipo_pago === 'resumenes') {
      if (!Array.isArray(abstractIds) || abstractIds.length === 0) {
        res.status(400).json({ error: 'Selecciona al menos un resumen aceptado para vincular al comprobante.' });
        return;
      }
      for (const absId of abstractIds) {
        const abs = await store.getAbstractPaymentCheck(absId, userId);
        if (!abs || abs.estatus !== 'aceptado') {
          res.status(400).json({ error: 'Solo se pueden vincular resúmenes dictaminados como Aceptado.' });
          return;
        }
        if (abs.estatus_pago === 'pagado' || abs.estatus_pago === 'en_validacion') {
          res.status(400).json({ error: 'Uno de los resúmenes seleccionados ya está pagado o en validación.' });
          return;
        }
      }
    }

    const paymentId = crypto.randomUUID();
    const folioPago = await store.generateNextPaymentFolio();
    const qrToken = crypto.randomUUID();
    const savedName = await saveUploadedFile('comprobantes', req.file);
    const comprobanteUrl = `/api/storage/comprobantes/${savedName}`;

    const created = await store.createOfflinePayment(
      {
        id: paymentId,
        folio_pago: folioPago,
        user_id: userId,
        tipo_pago,
        metodo_pago,
        monto_mxn: monto,
        comprobante_url: comprobanteUrl,
        referencia_externa: referencia_externa?.trim() || null,
        qr_acceso_token: qrToken
      },
      abstractIds
    );

    res.status(201).json({ payment: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error al registrar comprobante.' });
  }
});

appRouter.post('/invoices', async (req: AuthenticatedRequest, res) => {
  const { payment_id, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email_facturacion } = req.body ?? {};
  const store = getStore();

  const payment = await store.getOwnedPayment(String(payment_id || ''), req.user!.userId);
  if (!payment) {
    res.status(404).json({ error: 'Pago no encontrado para facturar.' });
    return;
  }

  const errors = validateCfdi40({ rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email_facturacion });
  if (errors.length > 0) {
    res.status(400).json({ error: errors.join(' '), errors });
    return;
  }

  const existing = await store.getInvoiceByPaymentId(String(payment_id));
  const invoice = await store.upsertInvoice({
    id: crypto.randomUUID(),
    payment_id: String(payment_id),
    rfc: rfc.trim().toUpperCase(),
    razon_social: razon_social.trim().toUpperCase(),
    regimen_fiscal: regimen_fiscal.trim(),
    codigo_postal: codigo_postal.trim(),
    uso_cfdi: uso_cfdi.trim(),
    email_facturacion: email_facturacion.trim()
  });

  res.status(existing ? 200 : 201).json({ invoice });
});
