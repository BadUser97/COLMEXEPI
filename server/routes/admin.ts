import { Router } from 'express';
import { getStore } from '../db/store.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../utils/auth.js';
import { sendTransactionalEmail } from '../services/emailService.js';
import { saveUploadedFile, uploadFacturaFiles } from '../services/storageService.js';
import { generateMemberCredentialPdfBuffer } from '../services/pdfService.js';

export const adminRouter = Router();
adminRouter.use(requireAuth);
adminRouter.use(requireRole('evaluador', 'tesoreria', 'super_admin'));

// ======================= 1. DASHBOARD EJECUTIVO =======================
adminRouter.get('/dashboard', async (req: AuthenticatedRequest, res) => {
  const role = req.user!.role;
  const kpis = await getStore().getDashboardKpis(role, req.user!.userId);
  res.json({ role, kpis });
});

// ======================= 2. DICTAMEN DOBLE CIEGO =======================
adminRouter.get('/evaluators', requireRole('super_admin'), async (_req, res) => {
  const evaluators = await getStore().listEvaluators();
  res.json({ evaluators });
});

adminRouter.get('/abstracts', requireRole('evaluador', 'super_admin'), async (req: AuthenticatedRequest, res) => {
  const store = getStore();
  if (req.user!.role === 'evaluador') {
    const abstracts = await store.listEvaluatorAbstracts(req.user!.userId);
    res.json({ abstracts, doubleBlind: true });
    return;
  }

  const abstracts = await store.listAdminAbstracts();
  res.json({ abstracts, doubleBlind: false });
});

/**
 * REGLA CRÍTICA DE SEGURIDAD (SRS Sección 4.1):
 * En GET /api/admin/abstracts/:id, si role === 'evaluador', el backend DEBE omitir
 * del JSON los campos user_id, datos de contacto y la relación abstract_authors
 * para garantizar el doble ciego real a nivel servidor.
 */
adminRouter.get('/abstracts/:id', requireRole('evaluador', 'super_admin'), async (req: AuthenticatedRequest, res) => {
  const absId = String(req.params.id);
  const store = getStore();

  if (req.user!.role === 'evaluador') {
    const result = await store.getEvaluatorAbstractDetail(absId, req.user!.userId);
    if (result.notFound) {
      res.status(404).json({ error: 'Resumen no encontrado.' });
      return;
    }
    if (result.forbidden) {
      res.status(403).json({ error: 'Este resumen no está asignado a tu cuenta de evaluador.' });
      return;
    }
    res.json({ abstract: result.abstract, doubleBlind: true });
    return;
  }

  const abs = await store.getAdminAbstractDetail(absId);
  if (!abs) {
    res.status(404).json({ error: 'Resumen no encontrado.' });
    return;
  }
  res.json({ abstract: abs, doubleBlind: false });
});

adminRouter.post('/abstracts/:id/assign', requireRole('super_admin'), async (req, res) => {
  const absId = String(req.params.id);
  const { evaluator_ids } = req.body ?? {};
  const list: string[] = Array.isArray(evaluator_ids) ? evaluator_ids.map(String) : [];

  if (list.length === 0 || list.length > 2) {
    res.status(400).json({ error: 'Asigna entre 1 y 2 revisores por resumen.' });
    return;
  }

  const result = await getStore().assignEvaluators(absId, list);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

adminRouter.post('/abstracts/:id/review', requireRole('evaluador', 'super_admin'), async (req: AuthenticatedRequest, res) => {
  const absId = String(req.params.id);
  const {
    score_relevancia,
    score_metodologia,
    score_resultados,
    score_conclusiones,
    modalidad_sugerida,
    observaciones,
    resolucion
  } = req.body ?? {};

  const scores = [score_relevancia, score_metodologia, score_resultados, score_conclusiones].map(Number);
  if (scores.some((s) => !Number.isInteger(s) || s < 1 || s > 5)) {
    res.status(400).json({ error: 'Todos los criterios de la rúbrica deben tener calificación entera entre 1 y 5.' });
    return;
  }

  const modalidad = modalidad_sugerida === 'cartel' ? 'cartel' : 'oral';
  const store = getStore();
  const result = await store.saveAbstractReview({
    abstractId: absId,
    reviewerId: req.user!.userId,
    role: req.user!.role,
    scores: [scores[0], scores[1], scores[2], scores[3]],
    modalidad,
    observaciones: observaciones || null,
    resolucion
  });

  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }

  const abs = result.abstract!;
  if (['aceptado', 'correcciones', 'rechazado'].includes(resolucion)) {
    const nextModalidad = resolucion === 'aceptado' ? modalidad : null;
    const authorUser = await store.findUserById(String(abs.user_id));

    if (authorUser) {
      await sendTransactionalEmail({
        to: String(authorUser.email),
        eventType: 'dictamen_emitido',
        subject: `Dictamen de Comité Científico (${abs.folio}) — COLMEXEPI 2027`,
        bodyText: `Estimado(a) ${authorUser.nombre},\n\nEl Comité Científico ha emitido el dictamen para tu resumen "${abs.titulo}" (${abs.folio}):\nResultado: ${String(resolucion).toUpperCase()}${nextModalidad ? `\nModalidad asignada: ${nextModalidad.toUpperCase()}` : ''}\nObservaciones: ${observaciones || 'Sin observaciones adicionales.'}\n${resolucion === 'aceptado' ? '\nEl pago correspondiente ya se encuentra habilitado en tu portal (/app/pagos).' : ''}\n\nCOLMEXEPI A.C.`
      });
    }
  }

  res.json({ ok: true });
});

// ======================= 3. APROBACIÓN DE SOLICITUDES Y TARIFAS =======================
adminRouter.get('/solicitudes', requireRole('tesoreria', 'super_admin'), async (_req, res) => {
  const solicitudes = await getStore().listSolicitudes();
  res.json({ solicitudes });
});

adminRouter.post('/solicitudes/:userId/decision', requireRole('tesoreria', 'super_admin'), async (req, res) => {
  const targetUserId = String(req.params.userId);
  const { estatus_validacion, motivo_rechazo } = req.body ?? {};
  if (!['aprobado', 'rechazado'].includes(estatus_validacion)) {
    res.status(400).json({ error: 'estatus_validacion debe ser aprobado o rechazado.' });
    return;
  }
  if (estatus_validacion === 'rechazado' && !motivo_rechazo?.trim()) {
    res.status(400).json({ error: 'Indica el motivo específico del rechazo.' });
    return;
  }

  const target = await getStore().decideSolicitud(
    targetUserId,
    estatus_validacion,
    estatus_validacion === 'rechazado' ? motivo_rechazo.trim() : null
  );
  if (!target) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }

  await sendTransactionalEmail({
    to: target.email,
    eventType: 'validacion_tarifa',
    subject: `Actualización de validación de tarifa (${target.categoria_tarifa}) — COLMEXEPI 2027`,
    bodyText: `Hola ${target.nombre},\n\nTu solicitud para acreditar la categoría "${target.categoria_tarifa}" ha sido ${estatus_validacion.toUpperCase()}.${
      estatus_validacion === 'rechazado'
        ? `\nMotivo: ${motivo_rechazo}`
        : target.socio_activated
          ? '\nAl contar con pago de inscripción validado y solicitud aprobada, tu estatus cambió a SOCIO ACTIVO COLMEXEPI y tus resúmenes científicos aceptados quedan exentos de pago ($0 MXN).'
          : '\nYa puedes realizar tus pagos con tarifa preferencial en /app/pagos.'
    }\n\nCOLMEXEPI A.C.`
  });

  res.json({
    ok: true,
    categoria_tarifa: target.categoria_tarifa,
    socio_activated: Boolean(target.socio_activated),
    waived_abstracts: Number(target.waived_abstracts || 0)
  });
});

// ======================= 4. CONCILIACIÓN DE PAGOS, TICKETS PDF, CREDENCIAL DE SOCIO Y CFDI =======================
adminRouter.get('/pagos', requireRole('tesoreria', 'super_admin'), async (_req, res) => {
  const pagos = await getStore().listAdminPagos();
  res.json({ pagos });
});

adminRouter.post('/pagos/:id/validate', requireRole('tesoreria', 'super_admin'), async (req, res) => {
  const pagoId = String(req.params.id);
  const { estatus } = req.body ?? {};
  if (!['validado', 'rechazado'].includes(estatus)) {
    res.status(400).json({ error: 'estatus debe ser validado o rechazado.' });
    return;
  }

  const store = getStore();
  const payment = await store.validatePago(pagoId, estatus);
  if (!payment) {
    res.status(404).json({ error: 'Pago no encontrado.' });
    return;
  }

  const user = await store.findUserById(String(payment.user_id));
  if (user) {
    await sendTransactionalEmail({
      to: String(user.email),
      eventType: 'pago_factura_validado',
      subject: `Comprobante ${payment.folio_pago} ${estatus.toUpperCase()} — COLMEXEPI 2027`,
      bodyText: `Hola ${user.nombre},\n\nTu pago ${payment.folio_pago} ($${Number(payment.monto_mxn).toFixed(2)} MXN) ha sido marcado como ${estatus.toUpperCase()}.${
        estatus === 'validado'
          ? `\nTu Ticket de Acceso en PDF ya está disponible para descarga en tu portal (/app/pagos).${
              payment.socioActivated
                ? '\n¡Membresía de Socio Activo COLMEXEPI habilitada! El pago de tus resúmenes científicos aceptados ha quedado exento ($0 MXN) y Conciliación puede emitir tu credencial anual.'
                : ''
            }`
          : ''
      }\n\nCOLMEXEPI A.C.`
    });
  }

  res.json({
    ok: true,
    socioActivated: Boolean(payment.socioActivated),
    waivedAbstracts: Number(payment.waivedAbstracts || 0)
  });
});

adminRouter.post('/socios/:userId/credencial', requireRole('tesoreria', 'super_admin'), async (req, res) => {
  const userId = String(req.params.userId);
  const result = await getStore().issueSocioCredential(userId);
  if (result.error || !result.user || !result.payment) {
    res.status(result.status || 400).json({ error: result.error || 'No fue posible generar la credencial.' });
    return;
  }

  const u = result.user;
  await sendTransactionalEmail({
    to: String(u.email),
    eventType: 'credencial_socio_emitida',
    subject: `Credencial de Socio Activo COLMEXEPI (${u.socio_folio}) — Vigencia anual`,
    bodyText: `Hola ${u.nombre},\n\nConciliación ha emitido tu Credencial Oficial de Socio Activo COLMEXEPI A.C. (Folio: ${u.socio_folio}).\nVigencia anual vinculada a tu pago ${result.payment.folio_pago}: del ${u.socio_vigencia_desde} al ${u.socio_vigencia_hasta}.\nAdemás, cuentas con exención total ($0 MXN) en tus resúmenes científicos aceptados.\nPuedes descargar tu credencial PDF desde /app/cuenta.\n\nCOLMEXEPI A.C.`
  });

  res.json({
    ok: true,
    user: u,
    credencial_pdf_url: `/api/admin/socios/${userId}/credencial/pdf`
  });
});

adminRouter.get('/socios/:userId/credencial/pdf', requireRole('tesoreria', 'super_admin'), async (req, res) => {
  const userId = String(req.params.userId);
  const store = getStore();
  let user = await store.findUserById(userId);
  let inscr = await store.getLatestValidatedInscripcionPayment(userId);

  if (!user || !user.credencial_socio_emitida_at || !user.socio_folio || !user.socio_vigencia_hasta) {
    const issued = await store.issueSocioCredential(userId);
    if (issued.error || !issued.user || !issued.payment) {
      res.status(issued.status || 400).json({ error: issued.error || 'No fue posible generar la credencial.' });
      return;
    }
    user = issued.user;
    inscr = issued.payment;
  }

  if (!inscr) {
    res.status(400).json({ error: 'No se encontró pago de inscripción anual validado.' });
    return;
  }

  const buffer = await generateMemberCredentialPdfBuffer({
    socioFolio: String(user.socio_folio),
    nombreCompleto: `${user.nombre} ${user.apellido_paterno} ${user.apellido_materno || ''}`.trim(),
    email: String(user.email),
    institucion: String(user.institucion || ''),
    pais: String(user.pais || 'México'),
    vigenciaDesde: String(user.socio_vigencia_desde || String(inscr.created_at || '').slice(0, 10)).slice(0, 10),
    vigenciaHasta: String(user.socio_vigencia_hasta || '').slice(0, 10),
    pagoFolio: String(inscr.folio_pago),
    pagoMontoMxn: Number(inscr.monto_mxn || 0),
    fechaEmision: String(user.credencial_socio_emitida_at || new Date().toISOString()).slice(0, 10)
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Credencial-${user.socio_folio}.pdf"`);
  res.send(buffer);
});

adminRouter.post(
  '/pagos/:id/factura',
  requireRole('tesoreria', 'super_admin'),
  uploadFacturaFiles.fields([
    { name: 'factura_pdf', maxCount: 1 },
    { name: 'factura_xml', maxCount: 1 }
  ]),
  async (req, res) => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const pdfFile = files?.factura_pdf?.[0];
    const xmlFile = files?.factura_xml?.[0];

    if (!pdfFile || !xmlFile) {
      res.status(400).json({ error: 'Debes adjuntar ambos archivos de la factura CFDI (.pdf y .xml).' });
      return;
    }

    const pagoId = String(req.params.id);
    const store = getStore();
    const existingInv = await store.getInvoiceByPaymentId(pagoId);
    if (!existingInv) {
      res.status(404).json({ error: 'Este pago no tiene solicitud de factura CFDI 4.0 registrada.' });
      return;
    }

    const [savedPdf, savedXml] = await Promise.all([
      saveUploadedFile('comprobantes', pdfFile),
      saveUploadedFile('comprobantes', xmlFile)
    ]);
    const pdfUrl = `/api/storage/comprobantes/${savedPdf}`;
    const xmlUrl = `/api/storage/comprobantes/${savedXml}`;

    const invoice = (await store.emitFactura(pagoId, pdfUrl, xmlUrl))!;

    await sendTransactionalEmail({
      to: String(invoice.email_facturacion),
      eventType: 'pago_factura_validado',
      subject: `Factura CFDI 4.0 Emitida (${invoice.rfc}) — COLMEXEPI 2027`,
      bodyText: `Tu factura CFDI 4.0 para ${invoice.razon_social} (RFC: ${invoice.rfc}) ha sido emitida y adjuntada en formato PDF y XML en tu portal (/app/pagos).\n\nCOLMEXEPI A.C.`
    });

    res.json({ ok: true, factura_pdf_url: pdfUrl, factura_xml_url: xmlUrl });
  }
);

adminRouter.get('/emails', requireRole('super_admin'), async (_req, res) => {
  const emails = await getStore().listEmailOutbox(50);
  res.json({ emails });
});
