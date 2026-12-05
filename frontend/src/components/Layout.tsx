import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="logo-mark" aria-hidden>
      <rect width="32" height="32" rx="8" className="logo-bg" />
      <path d="M8 9 H24 V14 H13 V23 H8 Z" className="logo-stone" />
      <path d="M13 14 H24 M13 14 V23" className="logo-edge" />
    </svg>
  );
}

export function Header() {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`app-header no-print ${scrolled ? 'scrolled' : ''} ${pathname === '/' ? 'on-landing' : ''}`}>
      <div className="header-inner">
        <Link to="/" className="brand">
          <Logo />
          <span>
            Counter<strong>Quote</strong>
          </span>
        </Link>
        <nav className="main-nav">
          <NavLink to="/jobs">Jobs</NavLink>
          <NavLink to="/price-book">Price book</NavLink>
        </nav>
        <Link to="/jobs/new" className="button header-cta">New quote</Link>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="app-footer no-print">
      <div className="footer-inner">
        <span className="brand small-brand"><Logo /> CounterQuote</span>
        <span className="muted small">Draw it, price it, save it. Sample rates; every shop sets its own.</span>
        <nav className="footer-nav">
          <Link to="/jobs">Jobs</Link>
          <Link to="/price-book">Price book</Link>
          <Link to="/jobs/new">New quote</Link>
        </nav>
      </div>
    </footer>
  );
}

/** Re-mounts its children on every route change so each page fades in. */
export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return <div key={pathname} className="page">{children}</div>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden />
      {label && <span>{label}</span>}
    </span>
  );
}

export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={`skeleton ${className}`} style={style} aria-hidden />;
}
