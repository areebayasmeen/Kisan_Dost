import { Link } from 'react-router-dom';
import { ArrowRight, Sprout } from 'lucide-react';
import { useApp } from '../AppContext';
import { copy } from '../i18n';

export function NotFoundPage() {
  const { language } = useApp();
  const c = copy[language];
  return (
    <div className="page-stack">
      <section className="panel not-found-panel">
        <span className="not-found-art" aria-hidden="true">
          <Sprout size={42} strokeWidth={1.4} />
        </span>
        <span className="eyebrow">404</span>
        <h1>{c.notFound.title}</h1>
        <p>{c.notFound.text}</p>
        <Link to="/" className="btn btn-primary">
          {c.notFound.cta}
          <ArrowRight size={16} className="flip-rtl" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
