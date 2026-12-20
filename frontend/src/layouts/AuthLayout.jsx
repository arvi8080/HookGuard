import { Link } from 'react-router-dom';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';

export default function AuthLayout({ children, title, caption, footer }) {
  return (
    <main className="auth-page">
      <section className="auth-visual">
        <Link to="/login" className="brand brand-light">
          <span className="brand-mark"><ShieldCheck size={22} strokeWidth={2.5} /></span>
          <span>hookguard</span>
        </Link>
        <div className="auth-visual-copy">
          <div className="auth-kicker"><span /> WEBHOOK OPERATIONS, MADE CLEAR</div>
          <h1>Know every event<br />made its way.</h1>
          <p>One calm place to manage endpoints, track delivery health, and stay ahead of retries.</p>
        </div>
        <div className="auth-visual-footer">
          <span>Reliable event delivery</span>
          <ArrowUpRight size={17} />
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <Link to="/login" className="brand">
            <span className="brand-mark"><ShieldCheck size={21} /></span>
            <span>hookguard</span>
          </Link>
        </div>
        <div className="auth-form-wrap">
          <div className="auth-heading">
            <span className="eyebrow">{caption}</span>
            <h2>{title}</h2>
          </div>
          {children}
          <div className="auth-switch">{footer}</div>
        </div>
        <div className="auth-legal">© {new Date().getFullYear()} HookGuard · Secure webhook operations</div>
      </section>
    </main>
  );
}
