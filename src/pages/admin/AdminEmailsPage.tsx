import { useEffect, useState } from 'react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { apiFetch } from '../../utils/api.ts';

export function AdminEmailsPage() {
  const [emails, setEmails] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ emails: any[] }>('/api/admin/emails')
      .then((d) => setEmails(d.emails))
      .catch(() => {});
  }, []);

  return (
    <DashboardLayout mode="admin">
      <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '0.35rem' }}>Registro de Correos Transaccionales</h1>
      <p style={{ color: 'var(--text-muted)', marginBlockEnd: '1.25rem' }}>
        Bitácora de disparadores automáticos: registro de cuenta, validación de tarifa, recepción de resumen, dictamen científico y validación de pago/CFDI.
      </p>

      <div className="table-wrapper responsive-stack" tabIndex={0} role="region" aria-labelledby="emails-cap">
        <table className="data-table">
          <caption id="emails-cap">Últimos {emails.length} correos disparados</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Evento</th>
              <th scope="col">Destinatario</th>
              <th scope="col">Asunto</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {emails.map((em) => (
              <tr key={em.id}>
                <td data-label="Fecha" style={{ whiteSpace: 'nowrap' }}>{em.created_at}</td>
                <td data-label="Evento"><span className="badge badge-navy">{em.event_type}</span></td>
                <td data-label="Destinatario">{em.recipient_email}</td>
                <td data-label="Asunto">{em.subject}</td>
                <td data-label="Estado"><span className="badge badge-approved">{em.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardLayout>
  );
}
