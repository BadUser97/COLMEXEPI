import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../utils/api.ts';

function SplitAuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="auth-split-shell">
      <aside className="auth-aside">
        <div>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.85rem', color: '#fff', textDecoration: 'none', marginBlockEnd: '1.75rem', maxInlineSize: '100%' }}>
            <img
              src="/images/logo.jpg"
              alt="Logotipo COLMEXEPI A.C."
              width={92}
              height={52}
              style={{ borderRadius: '8px', border: '2px solid #B89D67', objectFit: 'cover', flexShrink: 0 }}
            />
            <div style={{ minInlineSize: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>COLMEXEPI A.C.</div>
              <div style={{ fontSize: '0.82rem', color: '#E6C98F' }}>Colegio Mexicano de Epidemiología A.C.</div>
            </div>
          </Link>

          <h1 style={{ color: '#FFFFFF', fontSize: '2rem', marginBlockEnd: '0.85rem' }}>{title}</h1>
          <p style={{ color: '#E5E7EB', maxInlineSize: '44ch', margin: 0 }}>{subtitle}</p>
        </div>

        <div style={{ background: 'rgba(20, 33, 61, 0.72)', border: '1px solid #B89D67', borderRadius: '10px', padding: '1rem 1.25rem', fontSize: '0.88rem' }}>
          <strong style={{ color: '#E6C98F' }}>Primer Congreso Mexicano de Epidemiología</strong>
          <div>Pre-congreso: 6 de abril de 2027 • Congreso: 7 al 9 de abril de 2027</div>
          <div>Sede: Utopía Mixiuhca, Ciudad de México</div>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-card-wrap">{children}</div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (['evaluador', 'tesoreria', 'super_admin'].includes(user.role)) {
        navigate('/admin/inicio');
      } else {
        navigate('/app/inicio');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Colmexepi2027!');
  };

  return (
    <SplitAuthShell
      title="Acceso a Mi Congreso"
      subtitle="Inicia sesión para gestionar tus resúmenes científicos, revisar dictámenes del comité, realizar pagos o acceder al Backoffice."
    >
      <div className="card">
        <h2 style={{ marginBlockEnd: '0.25rem' }}>Iniciar sesión</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBlockEnd: '1.25rem' }}>
          ¿Aún no tienes cuenta? <Link to="/registro">Regístrate aquí</Link>
        </p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="login-pwd">Contraseña</label>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <input
                id="login-pwd"
                name="password"
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                required
                style={{ flex: 1 }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-pressed={showPwd}
                aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                onClick={() => setShowPwd((v) => !v)}
              >
                {showPwd ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" style={{ background: '#FEE2E2', color: '#991B1B', padding: '0.65rem', borderRadius: '6px', fontSize: '0.9rem' }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            <LogIn size={18} aria-hidden="true" />
            {submitting ? 'Verificando...' : 'Entrar al portal'}
          </button>
        </form>

        {/* Accesos rápidos de demostración para comité y administración */}
        <div style={{ marginBlockStart: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy)', marginBlockEnd: '0.5rem' }}>
            Cuentas de demostración Backoffice (contraseña: Colmexepi2027!):
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => fillDemo('evaluador@colmexepi.org.mx')}>
              Evaluador (Doble Ciego)
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => fillDemo('tesoreria@colmexepi.org.mx')}>
              Tesorería / Admisión
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => fillDemo('admin@colmexepi.org.mx')}>
              Super Admin
            </button>
          </div>
          <p style={{ margin: '0.6rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Para ingresar como congresista, <Link to="/registro">crea una cuenta nueva aquí</Link>.
          </p>
        </div>
      </div>
    </SplitAuthShell>
  );
}

export function RegisterPage() {
  const { setUserDirect } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    nombre: '',
    apellido_paterno: '',
    apellido_materno: '',
    email: '',
    password: '',
    institucion: '',
    pais: 'México',
    categoria_tarifa: 'profesional'
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('documento', file);

      const data = await apiFetch<{ token: string; user: any }>('/api/auth/register', {
        method: 'POST',
        body: fd
      });
      setUserDirect(data.user, data.token);
      navigate('/app/inicio');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar cuenta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SplitAuthShell
      title="Registro al Congreso"
      subtitle="Completa tu perfil institucional y acredita tu categoría de tarifa para enviar resúmenes científicos e inscribirte."
    >
      <div className="card">
        <h2 style={{ marginBlockEnd: '0.25rem' }}>Crear cuenta de congresista</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBlockEnd: '1.25rem' }}>
          ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
        </p>

        <form onSubmit={handleSubmit}>
          <div className="auth-form-grid">
            <div className="field">
              <label htmlFor="reg-nombre">Nombre(s) *</label>
              <input
                id="reg-nombre"
                required
                autoComplete="given-name"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="reg-ap1">Apellido paterno *</label>
              <input
                id="reg-ap1"
                required
                autoComplete="family-name"
                value={form.apellido_paterno}
                onChange={(e) => setForm({ ...form, apellido_paterno: e.target.value })}
              />
            </div>
          </div>

          <div className="auth-form-grid">
            <div className="field">
              <label htmlFor="reg-ap2">Apellido materno</label>
              <input
                id="reg-ap2"
                value={form.apellido_materno}
                onChange={(e) => setForm({ ...form, apellido_materno: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="reg-pais">País</label>
              <input
                id="reg-pais"
                value={form.pais}
                onChange={(e) => setForm({ ...form, pais: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="reg-inst">Institución de procedencia *</label>
            <input
              id="reg-inst"
              required
              autoComplete="organization"
              value={form.institucion}
              onChange={(e) => setForm({ ...form, institucion: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="reg-cat">Categoría de tarifa *</label>
            <select
              id="reg-cat"
              value={form.categoria_tarifa}
              onChange={(e) => setForm({ ...form, categoria_tarifa: e.target.value })}
            >
              <option value="profesional">Profesional / Público General ($2,800 MXN)</option>
              <option value="estudiante">Estudiante Vigente ($1,200 MXN — requiere constancia)</option>
              <option value="socio_activo">Socio Activo COLMEXEPI ($1,800 MXN — exenta pago de resúmenes + credencial anual)</option>
              <option value="aspirante_socio">Aspirante a Socio COLMEXEPI ($2,200 MXN — al aprobarse y pagar pasa a Socio Activo)</option>
            </select>
          </div>

          {form.categoria_tarifa !== 'profesional' && (
            <div className="field">
              <label htmlFor="reg-doc">Constancia / Credencial / Solicitud (PDF, JPG, PNG máx. 5 MB)</label>
              <input
                id="reg-doc"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <span className="hint">También podrás cargarla o actualizarla después en Mi Cuenta.</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="reg-email">Correo electrónico *</label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="reg-pwd">Contraseña (mínimo 8 caracteres) *</label>
            <input
              id="reg-pwd"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          {error && (
            <p role="alert" style={{ background: '#FEE2E2', color: '#991B1B', padding: '0.65rem', borderRadius: '6px', fontSize: '0.9rem' }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            <UserPlus size={18} aria-hidden="true" />
            {submitting ? 'Registrando...' : 'Completar registro'}
          </button>
        </form>
      </div>
    </SplitAuthShell>
  );
}
