import { useEffect, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Info,
  MapPin,
  Minus,
  RefreshCw,
  Sparkles,
  Store,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { api } from '../api';
import { CropIcon } from '../components/CropIcon';
import { Sparkline } from '../components/Sparkline';
import { errorCopy } from '../errorCopy';
import { useAsync } from '../hooks';
import { copy, formatLocalDate, formatPercent, formatPkr, type Copy, type Language } from '../i18n';
import type { MandiCropId, MandiMarketRow, MandiPricesResponse } from '../types';

const TABS: { id: MandiCropId; accent: string; soft: string }[] = [
  { id: 'cotton', accent: '#B87832', soft: '#F4E8D8' },
  { id: 'wheat', accent: '#B58A1D', soft: '#F8EFD4' },
  { id: 'basmati', accent: '#3D8652', soft: '#E3F1E6' },
  { id: 'irri', accent: '#6C8B3D', soft: '#EAF1DC' },
];

function isMandiCrop(value: string | null): value is MandiCropId {
  return value === 'cotton' || value === 'wheat' || value === 'basmati' || value === 'irri';
}

function ChangeIcon({ change, size = 14 }: { change: number; size?: number }) {
  if (change > 0) return <TrendingUp size={size} aria-hidden="true" />;
  if (change < 0) return <TrendingDown size={size} aria-hidden="true" />;
  return <Minus size={size} aria-hidden="true" />;
}

function changeClass(change: number): string {
  if (change > 0) return 'is-up';
  if (change < 0) return 'is-down';
  return 'is-flat';
}

function priceDateLabel(data: MandiPricesResponse, language: 'en' | 'ur'): string {
  return formatLocalDate(`${data.priceDate}T12:00:00`, language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function changeText(market: MandiMarketRow, language: Language, c: Copy): string {
  if (market.change === 0) return c.mandi.flat;
  return `${market.change > 0 ? '+' : '−'}${formatPkr(Math.abs(market.change), language)} · ${
    market.change > 0 ? '+' : '−'
  }${formatPercent(Math.abs(market.changePct), language, 1)}`;
}

function SummaryCard({
  variant,
  label,
  market,
  unit,
  c,
  language,
  extra,
  averagePrice,
  averageSeries,
}: {
  variant: 'local' | 'best' | 'average';
  label: string;
  market?: MandiMarketRow | null;
  unit: string;
  c: Copy;
  language: Language;
  extra?: string;
  averagePrice?: number;
  averageSeries?: number[];
}) {
  const icon =
    variant === 'local' ? <MapPin size={17} aria-hidden="true" /> : variant === 'best' ? <TrendingUp size={17} aria-hidden="true" /> : <BarChart3 size={17} aria-hidden="true" />;
  return (
    <article className={`mandi-stat mandi-stat-${variant}`}>
      <span className="mandi-stat-label">
        {icon}
        {label}
      </span>
      {market ? (
        <>
          <div className="mandi-stat-market">{market.marketName[language]}</div>
          <div className="mandi-stat-price">
            <strong>{formatPkr(market.price, language)}</strong>
            <small>{unit}</small>
          </div>
          <div className="mandi-stat-foot">
            <span className={`delta ${changeClass(market.change)}`}>
              <ChangeIcon change={market.change} />
              {market.change === 0
                ? c.mandi.flat
                : `${formatPercent(Math.abs(market.changePct), language, 1)} ${c.mandi.vsYesterday}`}
            </span>
            <Sparkline
              values={market.sevenDay}
              width={112}
              height={34}
              color={variant === 'local' ? '#D8F36B' : market.change >= 0 ? '#2F8F63' : '#C9593E'}
            />
          </div>
        </>
      ) : (
        <>
          <div className="mandi-stat-market">{extra}</div>
          <div className="mandi-stat-price">
            <strong>{formatPkr(averagePrice ?? 0, language)}</strong>
            <small>{unit}</small>
          </div>
          <div className="mandi-stat-foot">
            <span className="delta is-flat">
              <BarChart3 size={14} aria-hidden="true" />
              {c.mandi.sevenDay}
            </span>
            <Sparkline values={averageSeries ?? []} width={112} height={34} color="#2F8F63" />
          </div>
        </>
      )}
    </article>
  );
}

export function MandiPage() {
  const { language, cityId, currentCity } = useApp();
  const c = copy[language];
  const [searchParams, setSearchParams] = useSearchParams();
  const cropParam = searchParams.get('crop');
  const [crop, setCrop] = useState<MandiCropId>(isMandiCrop(cropParam) ? cropParam : 'cotton');
  const [showAll, setShowAll] = useState(false);
  const prices = useAsync(() => api.getMandiPrices(crop, cityId), [crop, cityId]);

  useEffect(() => {
    if (isMandiCrop(cropParam) && cropParam !== crop) {
      setCrop(cropParam);
      setShowAll(false);
    }
  }, [cropParam, crop]);

  const selectCrop = (next: MandiCropId) => {
    setCrop(next);
    setShowAll(false);
    setSearchParams({ crop: next }, { replace: true });
  };

  const data = prices.data;
  const markets = data?.markets ?? [];
  const local = data?.localMarket ?? null;
  const best = data?.bestMarket ?? null;
  const topMarkets = markets.slice(0, 5);
  const localIsInTop = local ? topMarkets.some((market) => market.cityId === local.cityId) : false;
  const visibleMarkets = showAll
    ? markets
    : local && !localIsInTop
      ? [...topMarkets, local]
      : topMarkets;
  const averageSeries = markets.length
    ? Array.from({ length: 7 }, (_, index) =>
        Math.round(markets.reduce((total, market) => total + (market.sevenDay[index] ?? 0), 0) / markets.length),
      )
    : [];
  const cityName = language === 'ur' ? currentCity.nameUr : currentCity.name;
  const unit = data?.crop.unit[language] ?? 'PKR / 40 kg';

  return (
    <div className="page-stack">
      <header className="page-intro">
        <span className="eyebrow">
          <Store size={14} aria-hidden="true" />
          {c.mandi.eyebrow}
        </span>
        <h1 className="page-title">{c.mandi.title}</h1>
        <p className="page-subtitle">{c.mandi.subtitle}</p>
        <div className="intro-meta">
          <span className="meta-pill meta-pill-solid">{c.mandi.indicative}</span>
          <span className="meta-pill">
            <MapPin size={14} aria-hidden="true" />
            {cityName}
          </span>
          {data && (
            <span className="meta-pill">
              <CalendarDays size={14} aria-hidden="true" />
              {priceDateLabel(data, language)}
            </span>
          )}
        </div>
      </header>

      <div className="mandi-filter-row">
        <span className="filter-label">{c.mandi.cropLabel}</span>
        <div className="segmented-scroll" role="group" aria-label={c.mandi.cropLabel}>
          {TABS.map((tab) => {
            const active = crop === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`segmented-tab ${active ? 'is-active' : ''}`}
                onClick={() => selectCrop(tab.id)}
                aria-pressed={active}
                style={{ '--tab-accent': tab.accent, '--tab-soft': tab.soft } as CSSProperties}
              >
                <CropIcon crop={tab.id} size={17} />
                {c.mandi.crops[tab.id].name}
              </button>
            );
          })}
        </div>
      </div>

      {prices.loading && !data && (
        <div className="page-loading" aria-live="polite">
          <div className="stat-skeleton-grid">
            <span className="skeleton-block" />
            <span className="skeleton-block" />
            <span className="skeleton-block" />
          </div>
          <span className="skeleton-block skeleton-board" />
        </div>
      )}

      {Boolean(prices.error) && !data && (
        <div className="panel state-panel" role="alert">
          <span className="state-icon state-icon-warning">
            <AlertTriangle size={24} aria-hidden="true" />
          </span>
          <h2>{c.common.genericError}</h2>
          <p>{errorCopy(prices.error, c)}</p>
          <button type="button" className="btn btn-primary" onClick={prices.reload}>
            <RefreshCw size={16} aria-hidden="true" />
            {c.common.retry}
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="mandi-stats">
            <SummaryCard
              variant="local"
              label={c.mandi.yourMandi}
              market={local}
              unit={unit}
              c={c}
              language={language}
            />
            <SummaryCard
              variant="best"
              label={c.mandi.bestMandi}
              market={best}
              unit={unit}
              c={c}
              language={language}
            />
            <SummaryCard
              variant="average"
              label={c.mandi.boardAvg}
              unit={unit}
              c={c}
              language={language}
              extra={c.mandi.acrossMarkets}
              averagePrice={data.averagePrice}
              averageSeries={averageSeries}
            />
            {data.bestMarket && (
              <article className="mandi-insight">
                <span className="mandi-insight-icon">
                  <Sparkles size={18} aria-hidden="true" />
                </span>
                <div>
                  <span className="mandi-insight-label">{c.mandi.insight}</span>
                  <p>{data.insight[language]}</p>
                </div>
              </article>
            )}
          </div>

          <section className="panel board-panel">
            <div className="board-head">
              <div>
                <h2>{c.mandi.boardTitle}</h2>
                <p>{c.mandi.sorted}</p>
              </div>
              <span className="board-count">{c.mandi.acrossMarkets}</span>
            </div>

            <div className="market-head" aria-hidden="true">
              <span />
              <span>{c.mandi.market}</span>
              <span>{c.mandi.sevenDay}</span>
              <span>{c.mandi.vsYesterday}</span>
            </div>

            <div className="market-board">
              {visibleMarkets.map((market) => {
                const isBest = best?.cityId === market.cityId;
                return (
                  <article
                    key={market.cityId}
                    className={`market-row ${market.isLocal ? 'is-local' : ''} ${isBest ? 'is-best' : ''}`}
                  >
                    <span className="market-rank">
                      {String(markets.findIndex((item) => item.cityId === market.cityId) + 1).padStart(2, '0')}
                    </span>
                    <div className="market-name-cell">
                      <span className="market-name">{market.marketName[language]}</span>
                      <span className="market-tags">
                        {market.isLocal && <span className="tiny-pill tiny-pill-local">{c.mandi.yourMarket}</span>}
                        {isBest && <span className="tiny-pill tiny-pill-best">{c.mandi.bestPrice}</span>}
                        <span className="market-province">
                          {language === 'ur' ? market.provinceUr : market.province}
                        </span>
                      </span>
                    </div>
                    <div className="market-spark">
                      <Sparkline
                        values={market.sevenDay}
                        width={112}
                        height={34}
                        color={market.change >= 0 ? '#2F8F63' : '#C9593E'}
                      />
                    </div>
                    <div className="market-price-cell">
                      <strong>{formatPkr(market.price, language)}</strong>
                      <span className="market-unit">{unit}</span>
                      <span className={`delta ${changeClass(market.change)}`}>
                        <ChangeIcon change={market.change} />
                        {changeText(market, language, c)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            {markets.length > 5 && (
              <div className="board-foot">
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setShowAll((value) => !value)}
                >
                  {showAll ? c.mandi.showLess : c.mandi.showAll}
                  {showAll ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </button>
                <span className="micro-note">{c.mandi.localNote}</span>
              </div>
            )}
          </section>
        </>
      )}

      <p className="footnote-block">
        <Info size={15} aria-hidden="true" />
        {c.mandi.disclaimer}
      </p>
    </div>
  );
}
