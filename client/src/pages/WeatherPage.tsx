import { useMemo, type CSSProperties } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Info,
  Leaf,
  MapPin,
  RefreshCw,
  SprayCan,
  ThermometerSun,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { api } from '../api';
import { WeatherIcon } from '../components/WeatherIcon';
import { errorCopy } from '../errorCopy';
import { useAsync } from '../hooks';
import {
  copy,
  formatLocalDate,
  formatNumber,
  formatPercent,
  formatTime,
  type Copy,
  type Language,
} from '../i18n';
import type { WeatherAlert, WeatherResponse } from '../types';

const ALERT_ICONS: Record<WeatherAlert['id'], LucideIcon> = {
  heat: ThermometerSun,
  rain: CloudRain,
  wind: Wind,
  storm: CloudLightning,
  disease: Leaf,
};

function degree(value: number, language: Language): string {
  return `${formatNumber(value, language, Number.isInteger(value) ? 0 : 1)}°C`;
}

function heroTone(weather: WeatherResponse): string {
  const key = weather.current.condition.key;
  if (key === 'clear' || key === 'mostly-clear') return 'tone-sunny';
  if (['rain', 'heavy-rain', 'drizzle', 'thunderstorm', 'freezing-rain'].includes(key)) return 'tone-rainy';
  return 'tone-cloudy';
}

function dayLabel(index: number, date: string, c: Copy, language: Language): string {
  if (index === 0) return c.weather.today;
  if (index === 1) return c.weather.tomorrow;
  return formatLocalDate(`${date}T12:00:00`, language, { weekday: 'short' });
}

function forecastDate(date: string, language: Language): string {
  return formatLocalDate(`${date}T12:00:00`, language, { day: 'numeric', month: 'short' });
}

function FallbackNotice({ data, onRefresh, c }: { data: WeatherResponse; onRefresh: () => void; c: Copy }) {
  if (!data.isFallback) return null;
  return (
    <div className="soft-alert soft-alert-warning weather-fallback-notice" role="status">
      <Info size={17} aria-hidden="true" />
      <span>{c.weather.sampleNotice}</span>
      <button type="button" className="text-button" onClick={onRefresh}>
        <RefreshCw size={14} aria-hidden="true" />
        {c.weather.refresh}
      </button>
    </div>
  );
}

function WeatherSkeleton() {
  return (
    <div className="weather-loading" aria-hidden="true">
      <div className="weather-skeleton-top">
        <span className="skeleton-block skeleton-weather-hero" />
        <span className="skeleton-block skeleton-weather-side" />
      </div>
      <span className="skeleton-block skeleton-weather-forecast" />
    </div>
  );
}

export function WeatherPage() {
  const { language, cityId, currentCity } = useApp();
  const c = copy[language];
  const weather = useAsync(() => api.getWeather(cityId), [cityId]);
  const data = weather.data;

  const today = data?.daily[0];
  const weekMin = useMemo(
    () => (data?.daily.length ? Math.min(...data.daily.map((day) => day.tempMin)) : 0),
    [data],
  );
  const weekMax = useMemo(
    () => (data?.daily.length ? Math.max(...data.daily.map((day) => day.tempMax)) : 1),
    [data],
  );
  const weekSpan = Math.max(1, weekMax - weekMin);

  return (
    <div className="page-stack">
      <header className="page-intro">
        <span className="eyebrow">
          <CloudSun size={14} aria-hidden="true" />
          {c.weather.eyebrow}
        </span>
        <h1 className="page-title">{c.weather.title}</h1>
        <p className="page-subtitle">{c.weather.subtitle}</p>
        <div className="intro-meta">
          <span className="meta-pill meta-pill-solid">
            <MapPin size={14} aria-hidden="true" />
            {language === 'ur' ? currentCity.nameUr : currentCity.name}
          </span>
          {data && (
            <span className="meta-pill">
              <CalendarDays size={14} aria-hidden="true" />
              {c.weather.updated} {formatLocalDate(data.fetchedAt, language, { day: 'numeric', month: 'short' })} ·{' '}
              {formatTime(data.fetchedAt, language)}
            </span>
          )}
        </div>
      </header>

      {weather.loading && !data && <WeatherSkeleton />}

      {Boolean(weather.error) && !data && (
        <div className="panel state-panel" role="alert">
          <span className="state-icon state-icon-warning">
            <AlertTriangle size={24} aria-hidden="true" />
          </span>
          <h2>{c.common.genericError}</h2>
          <p>{errorCopy(weather.error, c)}</p>
          <button type="button" className="btn btn-primary" onClick={weather.reload}>
            <RefreshCw size={16} aria-hidden="true" />
            {c.common.retry}
          </button>
        </div>
      )}

      {data && today && (
        <>
          <FallbackNotice data={data} onRefresh={weather.reload} c={c} />

          <div className="weather-top">
            <section className={`weather-hero ${heroTone(data)} ${data.current.isDay ? '' : 'is-night'}`}>
              <div className="weather-hero-decor weather-hero-decor-one" aria-hidden="true" />
              <div className="weather-hero-decor weather-hero-decor-two" aria-hidden="true" />

              <div className="weather-hero-head">
                <span className="weather-location">
                  <MapPin size={15} aria-hidden="true" />
                  {language === 'ur' ? data.location.nameUr : data.location.name}
                </span>
                <span className="weather-hero-day">
                  {formatLocalDate(new Date(), language, { weekday: 'long', day: 'numeric', month: 'long' })}
                </span>
              </div>

              <div className="weather-hero-main">
                <div className="weather-hero-copy">
                  <div className="weather-temp">
                    {formatNumber(Math.round(data.current.temperature), language)}
                    <span>°C</span>
                  </div>
                  <div className="weather-condition">{data.current.condition[language]}</div>
                  <div className="weather-range-line">
                    <span>
                      {c.weather.feelsLike} {degree(data.current.feelsLike, language)}
                    </span>
                    <span className="weather-range-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {c.weather.high} {degree(today.tempMax, language)}
                    </span>
                    <span className="weather-range-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {c.weather.low} {degree(today.tempMin, language)}
                    </span>
                  </div>
                </div>
                <div className="weather-hero-art" aria-hidden="true">
                  <span className="weather-hero-art-ring" />
                  <WeatherIcon
                    conditionKey={data.current.condition.key}
                    isNight={!data.current.isDay}
                    size={112}
                    strokeWidth={1.2}
                  />
                </div>
              </div>

              <div className="weather-facts">
                <div className="weather-fact">
                  <span className="weather-fact-icon">
                    <Droplets size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <small>{c.weather.humidity}</small>
                    <strong>{formatPercent(data.current.humidity, language)}</strong>
                  </span>
                </div>
                <div className="weather-fact">
                  <span className="weather-fact-icon">
                    <Wind size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <small>{c.weather.wind}</small>
                    <strong>
                      {formatNumber(data.current.windSpeed, language, 1)} km/h
                    </strong>
                  </span>
                </div>
                <div className="weather-fact">
                  <span className="weather-fact-icon">
                    <CloudRain size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <small>{c.weather.rainChance}</small>
                    <strong>{formatPercent(today.rainChance, language)}</strong>
                  </span>
                </div>
                <div className="weather-fact">
                  <span className="weather-fact-icon">
                    <ThermometerSun size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <small>{c.weather.uv}</small>
                    <strong>{formatNumber(today.uvIndex, language, 1)}</strong>
                  </span>
                </div>
              </div>
            </section>

            <aside className="weather-side">
              <article className={`panel spray-card spray-${data.sprayAdvice.status}`}>
                <div className="spray-card-head">
                  <span className="spray-card-icon">
                    {data.sprayAdvice.status === 'good' ? (
                      <BadgeCheck size={21} aria-hidden="true" />
                    ) : data.sprayAdvice.status === 'avoid' ? (
                      <AlertTriangle size={21} aria-hidden="true" />
                    ) : (
                      <SprayCan size={21} aria-hidden="true" />
                    )}
                  </span>
                  <span className="spray-card-label">{c.weather.sprayTitle}</span>
                </div>
                <h2>{data.sprayAdvice.title[language]}</h2>
                <p>{data.sprayAdvice.detail[language]}</p>
                <div className="spray-status-row" aria-hidden="true">
                  {['good', 'caution', 'avoid'].map((status) => (
                    <span
                      key={status}
                      className={`spray-status-dot ${data.sprayAdvice.status === status ? 'is-active' : ''} spray-status-dot-${status}`}
                    />
                  ))}
                </div>
              </article>

              <section className="weather-alerts">
                <div className="weather-side-head">
                  <h2>{c.weather.alertsTitle}</h2>
                  <span>{data.alerts.length}</span>
                </div>
                {data.alerts.length === 0 ? (
                  <div className="weather-alert-empty">
                    <CheckCircle2 size={20} aria-hidden="true" />
                    <span>{c.weather.alertsEmpty}</span>
                  </div>
                ) : (
                  <div className="weather-alert-list">
                    {data.alerts.map((alert) => {
                      const Icon = ALERT_ICONS[alert.id] ?? AlertTriangle;
                      return (
                        <article key={alert.id} className={`weather-alert weather-alert-${alert.severity}`}>
                          <span className="weather-alert-icon">
                            <Icon size={19} aria-hidden="true" />
                          </span>
                          <div>
                            <h3>{alert.title[language]}</h3>
                            <p>{alert.detail[language]}</p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </aside>
          </div>

          <section className="panel forecast-panel">
            <div className="forecast-head">
              <div>
                <h2>{c.weather.forecastTitle}</h2>
                <p>{data.current.condition[language]} · {language === 'ur' ? data.location.nameUr : data.location.name}</p>
              </div>
              <span className="forecast-legend">
                <span className="forecast-legend-bar" aria-hidden="true" />
                <span>
                  {c.weather.low} / {c.weather.high}
                </span>
              </span>
            </div>

            <div className="forecast-list">
              {data.daily.map((day, index) => {
                const start = ((day.tempMin - weekMin) / weekSpan) * 100;
                const width = Math.max(7, ((day.tempMax - day.tempMin) / weekSpan) * 100);
                return (
                  <div
                    className={`forecast-row ${index === 0 ? 'is-today' : ''}`}
                    key={day.date}
                  >
                    <div className="forecast-day">
                      <strong>{dayLabel(index, day.date, c, language)}</strong>
                      <span>{forecastDate(day.date, language)}</span>
                    </div>
                    <span className="forecast-icon">
                      <WeatherIcon conditionKey={day.condition.key} size={24} />
                    </span>
                    <div className="forecast-condition">
                      <span>{day.condition[language]}</span>
                      {day.rainChance > 0 && (
                        <small>
                          <Droplets size={12} aria-hidden="true" />
                          {formatPercent(day.rainChance, language)}
                        </small>
                      )}
                    </div>
                    <div
                      className="forecast-range"
                      role="img"
                      aria-label={`${c.weather.low} ${degree(day.tempMin, language)}, ${c.weather.high} ${degree(day.tempMax, language)}`}
                    >
                      <span className="forecast-range-track">
                        <span
                          className="forecast-range-fill"
                          style={{ '--range-start': `${start}%`, '--range-width': `${width}%` } as CSSProperties}
                        />
                      </span>
                    </div>
                    <div className="forecast-temps">
                      <span className="forecast-low">{degree(day.tempMin, language)}</span>
                      <span className="forecast-high">{degree(day.tempMax, language)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <p className="footnote-block">
            <Info size={15} aria-hidden="true" />
            {c.weather.source} · {c.weather.updated} {formatTime(data.fetchedAt, language)}
          </p>
        </>
      )}
    </div>
  );
}
