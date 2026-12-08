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

let cachedSmtpTransporter: nodemailer.Transporter | null = null;
let cachedSmtpKey = '';

function getSmtpTransporter(): nodemailer.Transporter | null {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465;
  const key = `${host}|${smtpPort}|${smtpSecure}|${user}|${pass}`;

  if (!cachedSmtpTransporter || cachedSmtpKey !== key) {
    cachedSmtpTransporter = nodemailer.createTransport({
      host,
      port: smtpPort,
      secure: smtpSecure,
      pool: true,
      maxConnections: 3,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      auth: { user, pass }
    });
    cachedSmtpKey = key;
  }

  return cachedSmtpTransporter;
}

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
    if (process.env.NODE_ENV === 'test') {
      status = 'logged_outbox';
    } else if (CONFIG.resendApiKey) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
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
    } else {
      const transporter = getSmtpTransporter();
      if (transporter) {
        await transporter.sendMail({
          from: CONFIG.emailFrom,
          to: params.to,
          ...(params.replyTo ? { replyTo: params.replyTo } : {}),
          subject: params.subject,
          text: params.bodyText
        });
        status = 'sent_smtp';
      }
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
