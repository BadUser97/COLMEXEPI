import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { CONFIG } from '../config.js';
import { getStore } from '../db/store.js';

export type EmailEventType =
  | 'cuenta_registrada'
  | 'validacion_tarifa'
  | 'resumen_recibido'
  | 'dictamen_emitido'
  | 'pago_factura_validado'
  | 'credencial_socio_emitida'
  | 'contacto_informes';

export async function sendTransactionalEmail(params: {
  to: string;
  eventType: EmailEventType;
  subject: string;
  bodyText: string;
  replyTo?: string;
}): Promise<void> {
  const store = getStore();
  let status = 'logged_outbox';

  try {
    if (CONFIG.resendApiKey) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${CONFIG.resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: CONFIG.emailFrom,
          to: [params.to],
          ...(params.replyTo ? { reply_to: params.replyTo } : {}),
          subject: params.subject,
          text: params.bodyText
        })
      });
      status = resp.ok ? 'sent_resend' : 'fallback_outbox';
    } else if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      const smtpPort = Number(process.env.SMTP_PORT || 587);
      const smtpSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465;
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      });
      await transporter.sendMail({
        from: CONFIG.emailFrom,
        to: params.to,
        ...(params.replyTo ? { replyTo: params.replyTo } : {}),
        subject: params.subject,
        text: params.bodyText
      });
      status = 'sent_smtp';
    }
  } catch (err) {
    console.error('Error enviando correo transaccional:', err instanceof Error ? err.message : err);
    status = 'fallback_outbox';
  }

  await store.logEmailOutbox({
    id: crypto.randomUUID(),
    recipient_email: params.to,
    event_type: params.eventType,
    subject: params.subject,
    body_text: params.bodyText,
    status
  });
}
