import { useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CloudSun,
  Droplets,
  Leaf,
  MessageCircle,
  Mic,
  Minus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Sprout,
  Store,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { api } from '../api';
import { CropIcon } from '../components/CropIcon';
import { WeatherIcon } from '../components/WeatherIcon';
import { errorCopy } from '../errorCopy';
import { useAsync } from '../hooks';
import {
  copy,
  formatLocalDate,
  formatNumber,
  formatPercent,
  formatPkr,
  type Copy,
} from '../i18n';
import { cropOrder, cropVisuals } from '../cropVisuals';
import type { CropId } from '../types';

type TipKey = 'rabi' | 'kharif' | 'monsoon' | 'harvest';

function tipKeyForMonth(month: number): TipKey {
  if (month >= 11 || month <= 2) return 'rabi';
  if (month <= 6) return 'kharif';
  if (month <= 9) return 'monsoon';
  return 'harvest';
}

function degree(value: number, language: 'en' | 'ur'): string {
  return `${formatNumber(value, language, Number.isInteger(value) ? 0 : 1)}°C`;
}

function changeIcon(change: number) {
  if (change > 0) return TrendingUp;
  if (change < 0) return TrendingDown;
  return Minus;
}

function changeClass(change: number): string {
  if (change > 0) return 'is-up';
  if (change < 0) return 'is-down';
  return 'is-flat';
}

function LoadingLines({ count = 2 }: { count?: number }) {
  return (
    <div className="skeleton-stack" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <span key={index} className="skeleton-line" />
      ))}
    </div>
  );
}

function cardErrorMessage(error: unknown, current: Copy): string {
  return errorCopy(error, current);
}

export function HomePage() {
  const { language, cityId, currentCity, history, clearHistory } = useApp();
  const c = copy[language];
  const weather = useAsync(() => api.getWeather(cityId), [cityId]);
  const mandi = useAsync(() => api.getMandiOverview(cityId), [cityId]);
  const diseases = useAsync(() => api.getDiseases(), []);

  const cityName = language === 'ur' ? currentCity.nameUr : currentCity.name;
  const tip = c.home.tips[tipKeyForMonth(new Date().getMonth() + 1)];
  const weatherNow = weather.data;
  const mandiNow = mandi.data;
  const cottonRow = mandiNow?.rows.find((row) => row.crop.id === 'cotton') ?? null;
  const overviewRows = mandiNow?.rows.filter((row) => row.crop.id !== 'irri') ?? [];

  const diseaseCounts = useMemo(() => {
    const counts: Record<CropId, number> = { cotton: 0, wheat: 0, rice: 0 };
    diseases.data?.diseases.forEach((disease) => {
      counts[disease.crop] += 1;
    });
    return counts;
  }, [diseases.data]);

  const handleClear = () => {
    if (window.confirm(c.home.recent.clearConfirm)) clearHistory();
  };

  return (
    <div className="page-stack">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow eyebrow-light">
            <Sparkles size={14} aria-hidden="true" />
            {c.home.eyebrow}
          </span>
          <h1 className="hero-title">
            {c.home.title} <em>{c.home.titleAccent}</em>
          </h1>
          <p className="hero-subtitle">{c.home.subtitle}</p>
          <div className="hero-actions">
            <Link to="/scan" className="btn btn-lime btn-lg">
              <ScanLine size={19} strokeWidth={1.9} aria-hidden="true" />
              {c.home.ctaScan}
            </Link>
            <Link to="/assistant" className="btn btn-ghost-light btn-lg">
              <Mic size={19} strokeWidth={1.9} aria-hidden="true" />
              {c.home.ctaAsk}
            </Link>
          </div>
          <div className="hero-proof">
            <div className="hero-proof-item">
              <strong>{c.home.proofCrops}</strong>
              <span>{c.home.proofCropsSub}</span>
            </div>
            <div className="hero-proof-item">
              <strong>{c.home.proofConditions}</strong>
              <span>{c.home.proofConditionsSub}</span>
            </div>
            <div className="hero-proof-item">
              <strong>{c.home.proofVoice}</strong>
              <span>{c.home.proofVoiceSub}</span>
            </div>
          </div>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="hero-orbit hero-orbit-one" />
          <div className="hero-orbit hero-orbit-two" />
          <div className="hero-phone">
            <div className="hero-phone-top">
              <div>
                <span className="hero-phone-eyebrow">{c.home.mock.preview}</span>
                <strong>{c.home.mock.title}</strong>
              </div>
              <span className="hero-phone-tag">{c.home.mock.crop}</span>
            </div>
            <div className="hero-phone-photo">
              <img src="/samples/cotton-bacterial-blight.jpg" alt="" />
              <span className="scan-corner scan-corner-tl" />
              <span className="scan-corner scan-corner-tr" />
              <span className="scan-corner scan-corner-bl" />
              <span className="scan-corner scan-corner-br" />
              <span className="hero-scan-line" />
            </div>
            <div className="hero-phone-result">
              <span className="hero-phone-status">
                <span className="status-dot" />
                {c.home.mock.disease}
              </span>
              <span className="hero-phone-confidence">
                97% {c.home.mock.match}
              </span>
            </div>
            <div className="hero-phone-advice">
              <CheckCircle2 size={15} />
              {c.home.mock.advice}
            </div>
          </div>

          <div className="float-card float-weather">
            <span className="float-card-icon float-card-icon-sky">
              {weatherNow ? (
                <WeatherIcon
                  conditionKey={weatherNow.current.condition.key}
                  isNight={!weatherNow.current.isDay}
                  size={18}
                />
              ) : (
                <CloudSun size={18} />
              )}
            </span>
            <div>
              <small>
                {c.home.mock.floatWeather} · {cityName}
              </small>
              <strong>
                {weatherNow
                  ? `${degree(weatherNow.current.temperature, language)} · ${weatherNow.current.condition[language]}`
                  : c.home.mock.waiting}
              </strong>
            </div>
          </div>

          <div className="float-card float-mandi">
            <span className="float-card-icon float-card-icon-lime">
              <CropIcon crop="cotton" size={18} />
            </span>
            <div>
              <small>
                {c.home.mock.floatMandi} · {cityName}
              </small>
              <strong>
                {cottonRow?.localMarket
                  ? formatPkr(cottonRow.localMarket.price, language)
                  : c.home.mock.waiting}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">{c.home.glance.eyebrow}</span>
            <h2 className="section-title">{c.home.glance.title}</h2>
          </div>
        </div>

        <div className="glance-grid">
          <article className="glance-card glance-weather">
            <div className="glance-card-head">
              <span className="glance-card-label">
                <CloudSun size={17} aria-hidden="true" />
                {c.home.glance.weather}
              </span>
              <Link to="/weather" className="text-link" aria-label={c.common.viewWeather}>
                {c.common.viewWeather}
                <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
              </Link>
            </div>
            {weather.loading && !weatherNow && <LoadingLines count={3} />}
            {Boolean(weather.error) && !weatherNow && (
              <div className="card-error">
                <p>{cardErrorMessage(weather.error, c)}</p>
                <button type="button" className="btn btn-small btn-soft" onClick={weather.reload}>
                  <RefreshCw size={14} aria-hidden="true" />
                  {c.common.retry}
                </button>
              </div>
            )}
            {weatherNow && (
              <div className="weather-glance-body">
                <div className="weather-glance-main">
                  <span className="weather-glance-icon">
                    <WeatherIcon
                      conditionKey={weatherNow.current.condition.key}
                      isNight={!weatherNow.current.isDay}
                      size={34}
                      strokeWidth={1.5}
                    />
                  </span>
                  <div>
                    <div className="weather-glance-temp">
                      {degree(weatherNow.current.temperature, language)}
                    </div>
                    <p className="weather-glance-condition">
                      {weatherNow.current.condition[language]} · {cityName}
                    </p>
                  </div>
                </div>
                <div className="weather-glance-meta">
                  <span>
                    <Droplets size={15} aria-hidden="true" />
                    {c.home.glance.humidity} {formatPercent(weatherNow.current.humidity, language)}
                  </span>
                  {weatherNow.daily[0] && (
                    <span>
                      {c.weather.high} {degree(weatherNow.daily[0].tempMax, language)} · {c.weather.low}{' '}
                      {degree(weatherNow.daily[0].tempMin, language)}
                    </span>
                  )}
                </div>
                <div className="glance-alert">
                  <Leaf size={15} aria-hidden="true" />
                  <span>
                    {weatherNow.alerts[0]
                      ? `${weatherNow.alerts[0].title[language]} — ${weatherNow.alerts[0].detail[language]}`
                      : c.home.glance.noAlerts}
                  </span>
                </div>
              </div>
            )}
          </article>

          <article className="glance-card glance-mandi">
            <div className="glance-card-head">
              <span className="glance-card-label">
                <Store size={17} aria-hidden="true" />
                {c.home.glance.mandi}
              </span>
              <Link to="/mandi" className="text-link" aria-label={c.common.viewMandi}>
                {c.common.viewMandi}
                <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
              </Link>
            </div>
            {mandi.loading && !mandiNow && <LoadingLines count={3} />}
            {Boolean(mandi.error) && !mandiNow && (
              <div className="card-error">
                <p>{cardErrorMessage(mandi.error, c)}</p>
                <button type="button" className="btn btn-small btn-soft" onClick={mandi.reload}>
                  <RefreshCw size={14} aria-hidden="true" />
                  {c.common.retry}
                </button>
              </div>
            )}
            {mandiNow && (
              <div className="mandi-glance-list">
                {overviewRows.slice(0, 3).map((row) => {
                  const local = row.localMarket;
                  if (!local) return null;
                  const ChangeIcon = changeIcon(local.change);
                  return (
                    <div className="mandi-glance-row" key={row.crop.id}>
                      <span className={`crop-badge crop-badge-${row.crop.id === 'basmati' || row.crop.id === 'irri' ? 'rice' : row.crop.id}`}>
                        <CropIcon crop={row.crop.id} size={16} />
                      </span>
                      <div className="mandi-glance-name">
                        <span>{language === 'ur' ? row.crop.nameUr : row.crop.name}</span>
                        <small>{c.home.glance.localRates}</small>
                      </div>
                      <div className="mandi-glance-price">
                        <strong>{formatPkr(local.price, language)}</strong>
                        <span className={`delta ${changeClass(local.change)}`}>
                          <ChangeIcon size={12} aria-hidden="true" />
                          {formatPercent(Math.abs(local.changePct), language, 1)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <p className="micro-note">
                  {c.home.glance.bestRate}:{' '}
                  {mandiNow.rows
                    .flatMap((row) => (row.bestMarket ? [row.bestMarket] : []))
                    .sort((a, b) => b.price - a.price)
                    .slice(0, 1)
                    .map((market) => `${market.marketName[language]} — ${formatPkr(market.price, language)}`)[0] ?? c.home.mock.waiting}
                </p>
              </div>
            )}
          </article>

          <article className="glance-card glance-tip">
            <div className="glance-card-head">
              <span className="glance-card-label">
                <Sprout size={17} aria-hidden="true" />
                {c.home.glance.tip}
              </span>
              <span className="tip-sprig" aria-hidden="true">
                <Leaf size={34} strokeWidth={1.2} />
              </span>
            </div>
            <div className="tip-body">
              <h3>{tip.title}</h3>
              <p>{tip.text}</p>
            </div>
            <Link to="/learn" className="text-link text-link-dark">
              {c.home.crops.explore}
              <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
            </Link>
          </article>
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">{c.home.quick.eyebrow}</span>
            <h2 className="section-title">{c.home.quick.title}</h2>
          </div>
        </div>
        <div className="quick-grid">
          <Link to="/scan" className="quick-card quick-card-scan">
            <span className="quick-icon">
              <ScanLine size={22} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h3>{c.home.quick.scanTitle}</h3>
            <p>{c.home.quick.scanText}</p>
            <span className="quick-open">
              {c.home.quick.open}
              <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
            </span>
          </Link>
          <Link to="/mandi" className="quick-card quick-card-mandi">
            <span className="quick-icon">
              <Store size={22} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h3>{c.home.quick.mandiTitle}</h3>
            <p>{c.home.quick.mandiText}</p>
            <span className="quick-open">
              {c.home.quick.open}
              <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
            </span>
          </Link>
          <Link to="/weather" className="quick-card quick-card-weather">
            <span className="quick-icon">
              <CloudSun size={22} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h3>{c.home.quick.weatherTitle}</h3>
            <p>{c.home.quick.weatherText}</p>
            <span className="quick-open">
              {c.home.quick.open}
              <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
            </span>
          </Link>
          <Link to="/assistant" className="quick-card quick-card-assistant">
            <span className="quick-icon">
              <MessageCircle size={22} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h3>{c.home.quick.assistantTitle}</h3>
            <p>{c.home.quick.assistantText}</p>
            <span className="quick-open">
              {c.home.quick.open}
              <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
            </span>
          </Link>
          <Link to="/learn" className="quick-card quick-card-learn">
            <span className="quick-icon">
              <BookOpen size={22} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h3>{c.home.quick.learnTitle}</h3>
            <p>{c.home.quick.learnText}</p>
            <span className="quick-open">
              {c.home.quick.open}
              <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">{c.home.recent.eyebrow}</span>
            <h2 className="section-title">{c.home.recent.title}</h2>
          </div>
          {history.length > 0 && (
            <button type="button" className="btn btn-small btn-soft" onClick={handleClear}>
              {c.home.recent.clear}
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-panel-icon">
              <ScanLine size={28} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <div>
              <h3>{c.home.recent.emptyTitle}</h3>
              <p>{c.home.recent.emptyText}</p>
            </div>
            <Link to="/scan" className="btn btn-primary">
              {c.home.recent.scanFirst}
            </Link>
          </div>
        ) : (
          <div className="history-grid">
            {history.slice(0, 4).map((item) => {
              const statusLabel = item.lowConfidence
                ? c.home.recent.lowConfidence
                : item.isHealthy
                  ? c.home.recent.healthy
                  : c.home.recent.issue;
              const statusClass = item.lowConfidence
                ? 'is-low'
                : item.isHealthy
                  ? 'is-healthy'
                  : 'is-issue';
              return (
                <article className="history-card" key={item.id}>
                  <div className="history-photo">
                    <img
                      src={item.thumbnail || cropVisuals[item.crop].image}
                      alt=""
                      loading="lazy"
                    />
                    <span className={`history-status ${statusClass}`}>{statusLabel}</span>
                  </div>
                  <div className="history-body">
                    <span className="history-crop">
                      <CropIcon crop={item.crop} size={14} />
                      {c.crops[item.crop].name}
                    </span>
                    <h3>{item.name[language]}</h3>
                    <div className="history-meta">
                      <span>{formatPercent(item.confidence * 100, language)}</span>
                      <span>{formatLocalDate(item.createdAt, language, { day: 'numeric', month: 'short' })}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="home-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">{c.home.crops.eyebrow}</span>
            <h2 className="section-title">{c.home.crops.title}</h2>
            <p className="section-subtitle">{c.home.crops.text}</p>
          </div>
          <Link to="/learn" className="btn btn-soft btn-small">
            {c.home.crops.explore}
          </Link>
        </div>
        <div className="crop-strip">
          {cropOrder.map((cropId) => {
            const visual = cropVisuals[cropId];
            const cropName = c.crops[cropId].name;
            return (
              <Link
                to={`/learn?crop=${cropId}`}
                key={cropId}
                className={`crop-card crop-card-${cropId}`}
                style={{ '--crop-accent': visual.accent } as CSSProperties}
              >
                <img src={visual.image} alt="" />
                <span className="crop-card-shade" />
                <span className="crop-card-season">{c.crops[cropId].season}</span>
                <span className="crop-card-body">
                  <strong>{cropName}</strong>
                  <span>
                    {diseases.data ? `${diseaseCounts[cropId]} ${c.home.crops.conditions}` : '…'}
                  </span>
                </span>
                <span className="crop-card-arrow">
                  <ArrowUpRight size={17} className="flip-rtl" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
