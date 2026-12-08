import React, { useEffect, useState } from 'react';
import { Award, Download, FileCheck2, Save, Upload } from 'lucide-react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';

export function MiCuentaPage() {
  const { user, setUserDirect, refreshUser } = useAuth();
  const [form, setForm] = useState({
    nombre: user?.nombre || '',
    apellido_paterno: user?.apellido_paterno || '',
    apellido_materno: user?.apellido_materno || '',
    edad: user?.edad ? String(user.edad) : '',
    sexo: user?.sexo || '',
    institucion: user?.institucion || '',
    hospedaje: user?.hospedaje || '',
    pais: user?.pais || 'México',
    categoria_tarifa: user?.categoria_tarifa || 'profesional',
    current_password: '',
    new_password: ''
  });
  const [docFile, setDocFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      nombre: user.nombre || '',
      apellido_paterno: user.apellido_paterno || '',
      apellido_materno: user.apellido_materno || '',
      edad: user.edad ? String(user.edad) : '',
      sexo: user.sexo || '',
      institucion: user.institucion || '',
      hospedaje: user.hospedaje || '',
      pais: user.pais || 'México',
      categoria_tarifa: user.categoria_tarifa || 'profesional'
    }));
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const data = await apiFetch<{ user: any }>('/api/app/account', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          edad: form.edad ? Number(form.edad) : null,
          current_password: form.current_password || undefined,
          new_password: form.new_password || undefined
        })
      });
      setUserDirect(data.user);
      setForm((f) => ({ ...f, current_password: '', new_password: '' }));
      setMsg({ ok: true, text: 'Datos personales actualizados correctamente.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al actualizar.' });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      setMsg({ ok: false, text: 'Selecciona primero un archivo PDF, JPG o PNG.' });
      return;
    }
    setUploading(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('documento', docFile);
      fd.append('categoria_tarifa', form.categoria_tarifa);
      const data = await apiFetch<{ user: any }>('/api/app/account/constancia', {
        method: 'POST',
        body: fd
      });
      setUserDirect(data.user);
      setDocFile(null);
      setMsg({ ok: true, text: 'Constancia cargada en bucket-constancias. Enviada a validación de Tesorería.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Error al subir documento.' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <DashboardLayout mode="app">
      <h1 style={{ fontSize: '1.65rem', marginBlockEnd: '1.25rem' }}>Mi Cuenta y Acreditación de Tarifa</h1>

      {msg && (
        <p
          role="status"
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            background: msg.ok ? '#DCFCE7' : '#FEE2E2',
            color: msg.ok ? '#166534' : '#991B1B',
            marginBlockEnd: '1.25rem'
          }}
        >
          {msg.text}
        </p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
        <form className="card" onSubmit={handleSaveProfile}>
          <h2>Datos Personales e Institución</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="mc-nombre">Nombre(s) *</label>
              <input id="mc-nombre" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mc-ap1">Apellido paterno *</label>
              <input id="mc-ap1" required value={form.apellido_paterno} onChange={(e) => setForm({ ...form, apellido_paterno: e.target.value })} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="mc-ap2">Apellido materno</label>
              <input id="mc-ap2" value={form.apellido_materno} onChange={(e) => setForm({ ...form, apellido_materno: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mc-edad">Edad</label>
              <input id="mc-edad" type="number" min={18} max={110} value={form.edad} onChange={(e) => setForm({ ...form, edad: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mc-sexo">Sexo</label>
              <select id="mc-sexo" value={form.sexo} onChange={(e) => setForm({ ...form, sexo: e.target.value })}>
                <option value="">Prefiero no indicar</option>
                <option value="Femenino">Femenino</option>
                <option value="Masculino">Masculino</option>
                <option value="Otro">Otro</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="mc-inst">Institución de procedencia *</label>
            <input id="mc-inst" required value={form.institucion} onChange={(e) => setForm({ ...form, institucion: e.target.value })} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="mc-hosp">Hospedaje en CDMX</label>
              <input id="mc-hosp" value={form.hospedaje} onChange={(e) => setForm({ ...form, hospedaje: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mc-pais">País</label>
              <input id="mc-pais" value={form.pais} onChange={(e) => setForm({ ...form, pais: e.target.value })} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="mc-cat">Categoría de tarifa</label>
            <select id="mc-cat" value={form.categoria_tarifa} onChange={(e) => setForm({ ...form, categoria_tarifa: e.target.value as any })}>
              <option value="profesional">Profesional / Público General</option>
              <option value="estudiante">Estudiante Vigente</option>
              <option value="socio_activo">Socio Activo COLMEXEPI</option>
              <option value="aspirante_socio">Aspirante a Socio COLMEXEPI</option>
            </select>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border)', marginBlock: '1.25rem' }} />
          <h3>Cambiar contraseña (opcional)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="mc-curpwd">Contraseña actual</label>
              <input id="mc-curpwd" type="password" autoComplete="current-password" value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mc-newpwd">Nueva contraseña</label>
              <input id="mc-newpwd" type="password" autoComplete="new-password" minLength={8} value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={18} aria-hidden="true" />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>

        <form className="card" onSubmit={handleUploadDoc}>
          <h2>Constancia / Credencial Vigente</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Sube tu credencial escolar, constancia de estudios o credencial de Socio Activo COLMEXEPI (PDF, JPG o PNG, máx. 5 MB) para acreditar tarifa preferencial.
          </p>

          <div style={{ marginBlockEnd: '1rem', padding: '0.85rem', borderRadius: '8px', background: 'var(--canvas)', border: '1px solid var(--border)' }}>
            <div>
              <strong>Estatus actual:</strong>{' '}
              <span className={`badge ${user?.estatus_validacion === 'aprobado' ? 'badge-approved' : user?.estatus_validacion === 'rechazado' ? 'badge-rejected' : 'badge-pending'}`}>
                {user?.estatus_validacion}
              </span>
            </div>
            {user?.motivo_rechazo && (
              <div style={{ marginBlockStart: '0.5rem', color: '#991B1B', fontSize: '0.88rem' }}>
                <strong>Motivo de rechazo:</strong> {user.motivo_rechazo}
              </div>
            )}
            {user?.documento_url && (
              <div style={{ marginBlockStart: '0.6rem' }}>
                <a href={user.documento_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                  <FileCheck2 size={16} aria-hidden="true" /> Ver documento cargado
                </a>
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="mc-doc">Archivo comprobatorio (PDF/JPG/PNG)</label>
            <input
              id="mc-doc"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            />
          </div>

          <button type="submit" className="btn btn-olive" disabled={uploading}>
            <Upload size={18} aria-hidden="true" />
            {uploading ? 'Subiendo...' : 'Subir constancia a validación'}
          </button>

          {user?.categoria_tarifa === 'socio_activo' && user?.estatus_validacion === 'aprobado' && (
            <div style={{ marginBlockStart: '1.5rem', padding: '1rem', borderRadius: '8px', background: '#F0FDF4', border: '1px solid #16A34A' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBlockEnd: '0.5rem', color: '#166534' }}>
                <Award size={18} aria-hidden="true" /> Credencial y Beneficios de Socio Activo
              </h3>
              <p style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', color: '#166534' }}>
                Folio de socio: <strong>{user.socio_folio || 'Por asignar'}</strong>
                {user.socio_vigencia_desde && user.socio_vigencia_hasta
                  ? ` • Vigencia anual: ${String(user.socio_vigencia_desde).slice(0, 10)} al ${String(user.socio_vigencia_hasta).slice(0, 10)}`
                  : ''}
              </p>
              {user.credencial_socio_emitida_at ? (
                <a href="/api/app/account/credencial/pdf" target="_blank" rel="noreferrer" className="btn btn-olive btn-sm">
                  <Download size={15} aria-hidden="true" /> Descargar Credencial de Socio (PDF)
                </a>
              ) : (
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Una vez validado tu pago anual de inscripción, el área de Conciliación emitirá tu credencial oficial descargable.
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </DashboardLayout>
  );
}
