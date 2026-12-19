import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Info,
  RefreshCw,
  ScanLine,
  Sprout,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { api } from '../api';
import { CropIcon } from '../components/CropIcon';
import { errorCopy } from '../errorCopy';
import { useAsync } from '../hooks';
import { copy } from '../i18n';
import type { CropId, Disease } from '../types';

const CROP_TABS: CropId[] = ['cotton', 'wheat', 'rice'];

function isCropId(value: string | null): value is CropId {
  return value === 'cotton' || value === 'wheat' || value === 'rice';
}

function GuideCard({
  disease,
  expanded,
  onToggle,
  language,
  c,
}: {
  disease: Disease;
  expanded: boolean;
  onToggle: () => void;
  language: 'en' | 'ur';
  c: (typeof copy)['en'];
}) {
  const detailsId = `guide-${disease.id}`;
  return (
    <article className={`guide-card guide-card-${disease.crop} ${expanded ? 'is-open' : ''}`}>
      <div className="guide-card-top">
        <span className="guide-crop-tag">
          <CropIcon crop={disease.crop} size={14} />
          {c.crops[disease.crop].name}
        </span>
        <span className={`severity-pill severity-${disease.severity}`}>{c.severity[disease.severity]}</span>
      </div>
      <h2>{disease.name[language]}</h2>
      <p className="guide-summary">{disease.summary[language]}</p>
      <button
        type="button"
        className="guide-toggle"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={detailsId}
      >
        {expanded ? c.learn.hideGuide : c.learn.viewGuide}
        {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
      </button>
      {expanded && (
        <div className="guide-details" id={detailsId}>
          <div className="guide-detail-block">
            <h3>{c.learn.symptoms}</h3>
            <ul>
              {disease.symptoms[language].map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="guide-detail-block guide-detail-do">
            <h3>{c.learn.treatment}</h3>
            <ul>
              {disease.treatment[language].map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="guide-detail-block">
            <h3>{c.learn.prevention}</h3>
            <ul>
              {disease.prevention[language].map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </article>
  );
}

export function LearnPage() {
  const { language } = useApp();
  const c = copy[language];
  const [searchParams, setSearchParams] = useSearchParams();
  const cropParam = searchParams.get('crop');
  const [crop, setCrop] = useState<CropId | 'all'>(isCropId(cropParam) ? cropParam : 'all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const diseases = useAsync(() => api.getDiseases(), []);

  useEffect(() => {
    if (isCropId(cropParam) && cropParam !== crop) {
      setCrop(cropParam);
      setExpandedId(null);
    }
  }, [cropParam, crop]);

  const selectCrop = (next: CropId | 'all') => {
    setCrop(next);
    setExpandedId(null);
    if (next === 'all') setSearchParams({}, { replace: true });
    else setSearchParams({ crop: next }, { replace: true });
  };

  const all = diseases.data?.diseases ?? [];
  const visible = crop === 'all' ? all : all.filter((disease) => disease.crop === crop);
  const countFor = (cropId: CropId | 'all') =>
    cropId === 'all' ? all.length : all.filter((disease) => disease.crop === cropId).length;

  const tabs: { id: CropId | 'all'; label: string }[] = [
    { id: 'all', label: c.learn.all },
    ...CROP_TABS.map((cropId) => ({ id: cropId, label: c.crops[cropId].name })),
  ];

  return (
    <div className="page-stack">
      <header className="page-intro">
        <span className="eyebrow">
          <BookOpen size={14} aria-hidden="true" />
          {c.learn.eyebrow}
        </span>
        <h1 className="page-title">{c.learn.title}</h1>
        <p className="page-subtitle">{c.learn.subtitle}</p>
        <div className="intro-meta">
          <Link to="/scan" className="btn btn-primary">
            <ScanLine size={17} aria-hidden="true" />
            {c.learn.scanCta}
          </Link>
          {diseases.data && (
            <span className="meta-pill">
              {all.length} {c.learn.conditions}
            </span>
          )}
        </div>
      </header>

      <div className="segmented-scroll guide-tabs" role="group" aria-label={c.learn.eyebrow}>
        {tabs.map((tab) => {
          const active = crop === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`segmented-tab ${active ? 'is-active' : ''}`}
              onClick={() => selectCrop(tab.id)}
              aria-pressed={active}
            >
              {tab.id === 'all' ? (
                <Sprout size={17} aria-hidden="true" />
              ) : (
                <CropIcon crop={tab.id} size={17} />
              )}
              {tab.label}
              {diseases.data && <span className="segment-count">{countFor(tab.id)}</span>}
            </button>
          );
        })}
      </div>

      {diseases.loading && !diseases.data && (
        <div className="guide-grid" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <span className="skeleton-block guide-skeleton" key={index} />
          ))}
        </div>
      )}

      {Boolean(diseases.error) && !diseases.data && (
        <div className="panel state-panel" role="alert">
          <span className="state-icon state-icon-warning">
            <AlertTriangle size={24} aria-hidden="true" />
          </span>
          <h2>{c.common.genericError}</h2>
          <p>{errorCopy(diseases.error, c)}</p>
          <button type="button" className="btn btn-primary" onClick={diseases.reload}>
            <RefreshCw size={16} aria-hidden="true" />
            {c.common.retry}
          </button>
        </div>
      )}

      {diseases.data && (
        <>
          <div className="guide-grid">
            {visible.map((disease) => (
              <GuideCard
                key={disease.id}
                disease={disease}
                expanded={expandedId === disease.id}
                onToggle={() => setExpandedId((current) => (current === disease.id ? null : disease.id))}
                language={language}
                c={c}
              />
            ))}
          </div>
          <p className="footnote-block">
            <Info size={15} aria-hidden="true" />
            {diseases.data.disclaimer[language]}
          </p>
        </>
      )}
    </div>
  );
}
