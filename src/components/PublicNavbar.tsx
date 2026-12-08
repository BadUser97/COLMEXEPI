import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export function PublicNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const location = useLocation();
  const { user } = useAuth();

  // Fallback ligero para navegadores sin @container scroll-state()
  useEffect(() => {
    if (typeof window === 'undefined' || typeof CSS === 'undefined') return;
    if (CSS.supports('container-type', 'scroll-state')) return;

    let lastY = window.scrollY;
    const onScroll = () => {
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.max(0, Math.min(window.scrollY, maxY));
      if (y === lastY) return;
      setHiddenOnScroll(y > lastY && y > 76 && !menuOpen);
      lastY = y;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [menuOpen]);

  const portalHref =
    user && ['evaluador', 'tesoreria', 'super_admin'].includes(user.role)
      ? '/admin/inicio'
      : user
        ? '/app/inicio'
        : '/registro';

  return (
    <header className={`site-header${hiddenOnScroll ? ' is-hidden' : ''}`}>
      <a href="#contenido-principal" className="skip-link">
        Saltar al contenido principal
      </a>
      <div className="header-inner">
        <Link to="/" className="site-brand">
          <img
            src="/images/logo.jpg"
            alt="Logotipo oficial COLMEXEPI A.C. — Primer Congreso de Epidemiología"
            width={64}
            height={38}
            style={{
              borderRadius: '6px',
              border: '1px solid #B89D67',
              objectFit: 'cover',
              background: '#1F3322'
            }}
          />
          <div>
            <div className="site-brand-title">COLMEXEPI A.C.</div>
            <div className="site-brand-sub">Congreso Nacional 2027</div>
          </div>
        </Link>

        <nav aria-label="Navegación principal">
          <button
            type="button"
            className="btn btn-outline btn-sm menu-toggle-btn"
            aria-expanded={menuOpen}
            aria-controls="public-nav-menu"
            onClick={() => setMenuOpen((v) => !v)}
            style={{ background: '#253A26', color: '#fff', borderColor: '#B89D67' }}
          >
            {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            <span>Menú</span>
          </button>

          <ul id="public-nav-menu" className={`nav-links${menuOpen ? ' is-open' : ''}`}>
            <li>
              <a href="/#esencia" onClick={() => setMenuOpen(false)}>
                Esencia
              </a>
            </li>
            <li>
              <a href="/#programa" onClick={() => setMenuOpen(false)}>
                Programa
              </a>
            </li>
            <li>
              <a href="/#sede" onClick={() => setMenuOpen(false)}>
                Sede CDMX
              </a>
            </li>
            <li>
              <a href="/#contacto" onClick={() => setMenuOpen(false)}>
                Contacto
              </a>
            </li>
            <li>
              <Link
                to="/mi-congreso"
                aria-current={location.pathname === '/mi-congreso' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                Mi Congreso
              </Link>
            </li>
            <li>
              <Link
                to={portalHref}
                className="btn btn-primary btn-sm"
                onClick={() => setMenuOpen(false)}
                style={{ borderRadius: '999px', paddingInline: '1rem' }}
              >
                {!user && <UserPlus size={15} aria-hidden="true" />}
                {user ? 'Ir a Mi Portal' : 'Inscribirme'}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
