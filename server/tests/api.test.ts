import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createServerApp } from '../index.js';

let server: Server;
let baseUrl = '';

async function reqJson(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await res.json() : await res.arrayBuffer();
  return { status: res.status, headers: res.headers, body };
}

before(async () => {
  const app = await createServerApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('COLMEXEPI A.C. — SRS API & Security Tests', () => {
  let congresistaToken = '';
  let evaluadorToken = '';
  let tesoreriaToken = '';
  let superAdminToken = '';
  let createdAbstractId = '';

  it('1. Public endpoints and PDF generation work', async () => {
    const prog = await reqJson('/api/public/program');
    assert.equal(prog.status, 200);
    assert.ok((prog.body as any).sessions.length >= 10);

    const pdf = await reqJson('/api/public/program/pdf');
    assert.equal(pdf.status, 200);
    assert.ok(pdf.headers.get('content-type')?.includes('application/pdf'));

    const radar = await reqJson('/api/public/radar');
    assert.equal(radar.status, 200);
    assert.ok((radar.body as any).sessions.length >= 2);
  });

  it('2. Login for all 4 roles works and enforces RBAC', async () => {
    const login = async (email: string) => {
      const r = await reqJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: 'Colmexepi2027!' })
      });
      assert.equal(r.status, 200);
      return (r.body as any).token as string;
    };

    congresistaToken = await login('congresista@colmexepi.org.mx');
    evaluadorToken = await login('evaluador@colmexepi.org.mx');
    tesoreriaToken = await login('tesoreria@colmexepi.org.mx');
    superAdminToken = await login('admin@colmexepi.org.mx');

    // Asistente no puede acceder a /api/admin/*
    const forbiddenAdmin = await reqJson('/api/admin/dashboard', {}, congresistaToken);
    assert.equal(forbiddenAdmin.status, 403);

    // Evaluador no puede acceder a solicitudes ni pagos
    const evalSol = await reqJson('/api/admin/solicitudes', {}, evaluadorToken);
    assert.equal(evalSol.status, 403);
    const evalPagos = await reqJson('/api/admin/pagos', {}, evaluadorToken);
    assert.equal(evalPagos.status, 403);
  });

  it('3. Server-side proposal validations enforce <= 200 title words, <= 300 body words, 1 es_ponente, and autoriza_difusion_posterior', async () => {
    // Título > 200 palabras -> rechazado
    const longTitle = Array.from({ length: 201 }, (_, i) => `pal${i}`).join(' ');
    const badTitle = await reqJson(
      '/api/app/abstracts',
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: longTitle,
          contenido: '<p>Contenido válido.</p>',
          authors: [
            { nombre: 'Ana', apellidos: 'Pérez', email: 'a@x.mx', institucion: 'INSP', rol: 'principal', es_ponente: true }
          ],
          autoriza_difusion_posterior: true,
          mode: 'en_revision'
        })
      },
      congresistaToken
    );
    assert.equal(badTitle.status, 400);

    // 2 ponentes -> rechazado
    const twoPonentes = await reqJson(
      '/api/app/abstracts',
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Propuesta con doble ponente inválida',
          contenido: '<p>Contenido válido.</p>',
          authors: [
            { nombre: 'Ana', apellidos: 'Pérez', email: 'a@x.mx', institucion: 'INSP', rol: 'principal', es_ponente: true },
            { nombre: 'Luis', apellidos: 'Díaz', email: 'l@x.mx', institucion: 'UNAM', rol: 'coautor', es_ponente: true }
          ],
          autoriza_difusion_posterior: false,
          mode: 'en_revision'
        })
      },
      congresistaToken
    );
    assert.equal(twoPonentes.status, 400);

    // Contenido > 300 palabras -> rechazado
    const longBody = `<p>${Array.from({ length: 301 }, (_, i) => `word${i}`).join(' ')}</p>`;
    const badBody = await reqJson(
      '/api/app/abstracts',
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Propuesta con exceso de palabras',
          contenido: longBody,
          authors: [
            { nombre: 'Ana', apellidos: 'Pérez', email: 'a@x.mx', institucion: 'INSP', rol: 'principal', es_ponente: true }
          ],
          autoriza_difusion_posterior: false,
          mode: 'en_revision'
        })
      },
      congresistaToken
    );
    assert.equal(badBody.status, 400);

    // Propuesta válida con autor y coautor enviada a revisión
    const validRes = await reqJson(
      '/api/app/abstracts',
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Vigilancia epidemiológica territorial en Iztacalco y análisis comunitario',
          contenido: '<p>Objetivo comunitario con muestreo por conglomerados y cobertura del noventa por ciento para fortalecer respuesta rápida.</p>',
          authors: [
            { profesion: 'Dra.', nombre: 'Mariana', apellidos: 'Méndez', email: 'm@x.mx', institucion: 'INSP', rol: 'principal', es_ponente: true },
            { profesion: 'Mtro.', nombre: 'Diego', apellidos: 'Téllez', email: 'd@x.mx', institucion: 'CDMX', rol: 'coautor', es_ponente: false }
          ],
          autoriza_difusion_posterior: true,
          mode: 'en_revision'
        })
      },
      congresistaToken
    );
    assert.equal(validRes.status, 201);
    const abs = (validRes.body as any).abstract;
    createdAbstractId = abs.id;
    assert.ok(abs.folio.startsWith('COLMEXEPI-2027-'));
    assert.equal(abs.autoriza_difusion_posterior, true);
    assert.equal(abs.authors.length, 2);
  });

  it('4. Strict Double-Blind: GET /api/admin/abstracts/:id omits user_id and abstract_authors for role=evaluador', async () => {
    const assignedId = '33333333-3333-4333-8333-333333333302';
    const res = await reqJson(`/api/admin/abstracts/${assignedId}`, {}, evaluadorToken);
    assert.equal(res.status, 200);
    const abs = (res.body as any).abstract;
    assert.equal(abs.user_id, undefined);
    assert.equal(abs.abstract_authors, undefined);
    assert.equal(abs.authors, undefined);
    assert.ok(abs.titulo);

    // Evaluador doble ciego NO debe recibir datos financieros ni solicitudes en /api/admin/dashboard
    const evDash = await reqJson('/api/admin/dashboard', {}, evaluadorToken);
    assert.equal(evDash.status, 200);
    assert.equal((evDash.body as any).kpis.pagosPorConciliar, undefined);
    assert.equal((evDash.body as any).kpis.ingresosConfirmados, undefined);
    assert.equal((evDash.body as any).kpis.solicitudesPendientes, undefined);

    // Super admin sí ve abstract_authors
    const adminRes = await reqJson(`/api/admin/abstracts/${assignedId}`, {}, superAdminToken);
    assert.equal(adminRes.status, 200);
    assert.ok(Array.isArray((adminRes.body as any).abstract.abstract_authors));
  });

  it('5. Evaluator rubric approval enables payment, SPEI voucher upload, CFDI request, and Tesoreria reconciliation + invoicing', async () => {
    // Super admin asigna evaluador al nuevo resumen
    const assign = await reqJson(
      `/api/admin/abstracts/${createdAbstractId}/assign`,
      { method: 'POST', body: JSON.stringify({ evaluator_ids: ['11111111-1111-4111-8111-111111111102'] }) },
      superAdminToken
    );
    assert.equal(assign.status, 200);

    // Evaluador aprueba el trabajo
    const review = await reqJson(
      `/api/admin/abstracts/${createdAbstractId}/review`,
      {
        method: 'POST',
        body: JSON.stringify({
          score_relevancia: 5,
          score_metodologia: 5,
          score_resultados: 5,
          score_conclusiones: 5,
          modalidad_sugerida: 'oral',
          observaciones: 'Aprobado por rigor.',
          resolucion: 'aceptado'
        })
      },
      evaluadorToken
    );
    assert.equal(review.status, 200);

    // Verificar que se habilitó el pago
    const myAbs = await reqJson(`/api/app/abstracts/${createdAbstractId}`, {}, congresistaToken);
    assert.equal((myAbs.body as any).abstract.estatus, 'aceptado');
    assert.equal((myAbs.body as any).abstract.estatus_pago, 'pendiente_pago');

    // Congresista sube comprobante SPEI (sin pasarelas de plataforma)
    const fdVoucher = new FormData();
    fdVoucher.append('tipo_pago', 'resumenes');
    fdVoucher.append('metodo_pago', 'spei');
    fdVoucher.append('monto_mxn', '800');
    fdVoucher.append('referencia_externa', 'BNET-SPEI-TEST-001');
    fdVoucher.append('abstract_ids', JSON.stringify([createdAbstractId]));
    fdVoucher.append('comprobante', new Blob([Buffer.from('%PDF-1.4 demo')], { type: 'application/pdf' }), 'voucher.pdf');

    const payRes = await reqJson('/api/app/payments/offline', { method: 'POST', body: fdVoucher }, congresistaToken);
    assert.equal(payRes.status, 201);
    const paymentId = (payRes.body as any).payment.id;
    assert.equal((payRes.body as any).payment.estatus, 'por_autorizar');

    const myAbsValidating = await reqJson(`/api/app/abstracts/${createdAbstractId}`, {}, congresistaToken);
    assert.equal((myAbsValidating.body as any).abstract.estatus_pago, 'en_validacion');

    // Solicitud CFDI 4.0
    const inv = await reqJson(
      '/api/app/invoices',
      {
        method: 'POST',
        body: JSON.stringify({
          payment_id: paymentId,
          rfc: 'XAXX010101000',
          razon_social: 'PUBLICO EN GENERAL',
          regimen_fiscal: '616',
          codigo_postal: '06700',
          uso_cfdi: 'S01',
          email_facturacion: 'congresista@colmexepi.org.mx'
        })
      },
      congresistaToken
    );
    assert.equal(inv.status, 201);

    // Tesorería valida el pago en Conciliación y habilita Ticket PDF
    const valRes = await reqJson(
      `/api/admin/pagos/${paymentId}/validate`,
      { method: 'POST', body: JSON.stringify({ estatus: 'validado' }) },
      tesoreriaToken
    );
    assert.equal(valRes.status, 200);

    const myAbsPaid = await reqJson(`/api/app/abstracts/${createdAbstractId}`, {}, congresistaToken);
    assert.equal((myAbsPaid.body as any).abstract.estatus_pago, 'pagado');

    const myPays = await reqJson('/api/app/payments', {}, congresistaToken);
    assert.equal(myPays.status, 200);
    const validatedPay = (myPays.body as any).payments.find((p: any) => p.id === paymentId);
    assert.equal(validatedPay.qrDataUrl, undefined);
    assert.ok(validatedPay.ticketPdfUrl);

    const ticketPdfResp = await fetch(`${baseUrl}${validatedPay.ticketPdfUrl}`, {
      headers: { Authorization: `Bearer ${congresistaToken}` }
    });
    assert.equal(ticketPdfResp.status, 200);
    assert.equal(ticketPdfResp.headers.get('content-type'), 'application/pdf');
    const ticketText = await ticketPdfResp.text();
    assert.ok(ticketText.startsWith('%PDF-'));

    // Tesorería sube PDF y XML CFDI en Conciliación
    const fdCfdi = new FormData();
    fdCfdi.append('factura_pdf', new Blob([Buffer.from('%PDF-1.4 cfdi')], { type: 'application/pdf' }), 'factura.pdf');
    fdCfdi.append('factura_xml', new Blob([Buffer.from('<cfdi:Comprobante/>')], { type: 'application/xml' }), 'factura.xml');
    const cfdiRes = await reqJson(`/api/admin/pagos/${paymentId}/factura`, { method: 'POST', body: fdCfdi }, tesoreriaToken);
    assert.equal(cfdiRes.status, 200);
    assert.ok((cfdiRes.body as any).factura_pdf_url);
    assert.ok((cfdiRes.body as any).factura_xml_url);
  });

  it('6. Tesoreria validates fee request and logs transactional email', async () => {
    const decision = await reqJson(
      '/api/admin/solicitudes/22222222-2222-4222-8222-222222222202/decision',
      {
        method: 'POST',
        body: JSON.stringify({ estatus_validacion: 'aprobado' })
      },
      tesoreriaToken
    );
    assert.equal(decision.status, 200);

    const outbox = await reqJson('/api/admin/emails', {}, superAdminToken);
    assert.equal(outbox.status, 200);
    const events = (outbox.body as any).emails.map((e: any) => e.event_type);
    assert.ok(events.includes('resumen_recibido'));
    assert.ok(events.includes('dictamen_emitido'));
    assert.ok(events.includes('pago_factura_validado'));
    assert.ok(events.includes('validacion_tarifa'));

    const contactRes = await reqJson('/api/public/contact', {
      method: 'POST',
      body: JSON.stringify({
        nombre: 'Visitante Informes',
        email: 'visitante@ejemplo.org',
        asunto: 'Duda sobre becas',
        mensaje: 'Solicito informes sobre inscripción.'
      })
    });
    assert.equal(contactRes.status, 201);

    const outboxAfter = await reqJson('/api/admin/emails', {}, superAdminToken);
    const contactMail = (outboxAfter.body as any).emails.find((e: any) => e.event_type === 'contacto_informes');
    assert.ok(contactMail);
    assert.equal(contactMail.recipient_email, 'mesadirectiva@colmexepi.org');
  });

  it('7. Aspirante a socio: approved solicitud + validated inscription payment upgrades to socio_activo, waives abstracts, and enables annual credential PDF', async () => {
    // Registrar aspirante a socio
    const regFd = new FormData();
    regFd.append('email', 'aspirante.socio@colmexepi.org.mx');
    regFd.append('password', 'Colmexepi2027!');
    regFd.append('nombre', 'Elena');
    regFd.append('apellido_paterno', 'Vargas');
    regFd.append('institucion', 'IMSS Epidemiología');
    regFd.append('categoria_tarifa', 'aspirante_socio');
    const regRes = await reqJson('/api/auth/register', { method: 'POST', body: regFd });
    assert.equal(regRes.status, 201);
    const aspToken = (regRes.body as any).token as string;
    const aspUserId = (regRes.body as any).user.id as string;

    // Crea y envía propuesta científica y evaluador la acepta -> inicialmente pendiente_pago
    const absCreate = await reqJson(
      '/api/app/abstracts',
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Estudio epidemiológico de vigilancia centinela',
          contenido: 'Contenido completo de propuesta científica para evaluación.',
          authors: [
            {
              profesion: 'Dra.',
              nombre: 'Elena',
              apellidos: 'Vargas',
              email: 'aspirante.socio@colmexepi.org.mx',
              institucion: 'IMSS Epidemiología',
              rol: 'principal',
              es_ponente: true
            }
          ],
          autoriza_difusion_posterior: true,
          mode: 'en_revision'
        })
      },
      aspToken
    );
    assert.equal(absCreate.status, 201);
    const absId = (absCreate.body as any).abstract.id as string;

    await reqJson(
      `/api/admin/abstracts/${absId}/assign`,
      { method: 'POST', body: JSON.stringify({ evaluator_ids: ['11111111-1111-4111-8111-111111111102'] }) },
      superAdminToken
    );
    const rev = await reqJson(
      `/api/admin/abstracts/${absId}/review`,
      {
        method: 'POST',
        body: JSON.stringify({
          score_relevancia: 5,
          score_metodologia: 5,
          score_resultados: 4,
          score_conclusiones: 5,
          modalidad_sugerida: 'oral',
          observaciones: 'Aceptado.',
          resolucion: 'aceptado'
        })
      },
      evaluadorToken
    );
    assert.equal(rev.status, 200);

    const beforePay = await reqJson(`/api/app/abstracts/${absId}`, {}, aspToken);
    assert.equal((beforePay.body as any).abstract.estatus_pago, 'pendiente_pago');

    // Aspirante sube pago de inscripción ($2,200) y Tesorería lo valida + aprueba su solicitud
    const payFd = new FormData();
    payFd.append('tipo_pago', 'inscripcion');
    payFd.append('metodo_pago', 'spei');
    payFd.append('monto_mxn', '2200');
    payFd.append('referencia_externa', 'SPEI-SOCIO-2027');
    payFd.append('comprobante', new Blob([Buffer.from('%PDF-1.4 pago')], { type: 'application/pdf' }), 'inscripcion.pdf');
    const payRes = await reqJson('/api/app/payments/offline', { method: 'POST', body: payFd }, aspToken);
    assert.equal(payRes.status, 201);
    const payId = (payRes.body as any).payment.id as string;

    const valPay = await reqJson(
      `/api/admin/pagos/${payId}/validate`,
      { method: 'POST', body: JSON.stringify({ estatus: 'validado' }) },
      tesoreriaToken
    );
    assert.equal(valPay.status, 200);

    const decRes = await reqJson(
      `/api/admin/solicitudes/${aspUserId}/decision`,
      { method: 'POST', body: JSON.stringify({ estatus_validacion: 'aprobado' }) },
      tesoreriaToken
    );
    assert.equal(decRes.status, 200);
    assert.equal((decRes.body as any).categoria_tarifa, 'socio_activo');
    assert.equal((decRes.body as any).socio_activated, true);
    assert.equal((decRes.body as any).waived_abstracts, 1);

    // El resumen pasa automáticamente a exento_socio y la tarifa por resumen pasa a 0 MXN
    const afterSocio = await reqJson(`/api/app/abstracts/${absId}`, {}, aspToken);
    assert.equal((afterSocio.body as any).abstract.estatus_pago, 'exento_socio');

    const aspPayInfo = await reqJson('/api/app/payments', {}, aspToken);
    assert.equal((aspPayInfo.body as any).pricing.categoriaAplicada, 'socio_activo');
    assert.equal((aspPayInfo.body as any).pricing.porResumenMxn, 0);
    assert.equal((aspPayInfo.body as any).pricing.beneficioSocioActivo, true);

    // Conciliador genera la credencial anual de miembro y ambos pueden descargar el PDF
    const credIssue = await reqJson(`/api/admin/socios/${aspUserId}/credencial`, { method: 'POST' }, tesoreriaToken);
    assert.equal(credIssue.status, 200);
    const issuedUser = (credIssue.body as any).user;
    assert.ok(String(issuedUser.socio_folio).startsWith('SOC-2027-'));
    assert.ok(issuedUser.socio_vigencia_desde);
    assert.ok(issuedUser.socio_vigencia_hasta);

    const adminCredPdf = await fetch(`${baseUrl}/api/admin/socios/${aspUserId}/credencial/pdf`, {
      headers: { Authorization: `Bearer ${tesoreriaToken}` }
    });
    assert.equal(adminCredPdf.status, 200);
    assert.equal(adminCredPdf.headers.get('content-type'), 'application/pdf');
    assert.ok((await adminCredPdf.text()).startsWith('%PDF-'));

    const memberCredPdf = await fetch(`${baseUrl}/api/app/account/credencial/pdf`, {
      headers: { Authorization: `Bearer ${aspToken}` }
    });
    assert.equal(memberCredPdf.status, 200);
    assert.equal(memberCredPdf.headers.get('content-type'), 'application/pdf');
  });
});
