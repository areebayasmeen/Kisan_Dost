import { Link } from 'react-router-dom';
import { useApp } from '../AppContext';
import { copy } from '../i18n';

export function LeafMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-hidden="true"
      className={className}
    >
      <rect width="48" height="48" rx="14" fill="#D8F36B" />
      <circle cx="35.5" cy="12.5" r="4.8" fill="#F0B24A" />
      <path
        d="M12.4 34.9c-1.6-7.6 1.1-14.1 8-19.2 4.3-3 9.1-4.5 14.2-5.2.7 5-.3 9.9-3.1 14.5-4.2 7.2-10.8 11.2-19.1 9.9Z"
        fill="#0E3B2D"
      />
      <path
        d="M15.4 33.9c5.3-4.6 10.7-10 15.4-17.5"
        fill="none"
        stroke="#D8F36B"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M21.5 28.1c1.7.4 3.1 1.4 4.1 2.8M25.8 24c1.8.4 3.3 1.4 4.4 2.9M29.7 19.7c1.6.3 3 1 4 2.3"
        fill="none"
        stroke="#D8F36B"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Brand({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const { language } = useApp();
  const current = copy[language];
  return (
    <Link
      to="/"
      className={`brand ${light ? 'brand-light' : ''} ${compact ? 'brand-compact' : ''}`}
      aria-label={current.brand.name}
    >
      <LeafMark size={compact ? 36 : 44} />
      <span className="brand-text">
        <span className="brand-name">{current.brand.name}</span>
        {!compact && <span className="brand-tagline">{current.brand.tagline}</span>}
      </span>
    </Link>
  );
}
