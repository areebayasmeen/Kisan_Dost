import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  CloudSun,
  Home,
  MapPin,
  MessageCircle,
  Mic,
  ScanLine,
  Store,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { copy, formatLocalDate } from '../i18n';
import { Brand } from './Brand';

const MOBILE_NAV = ['home', 'scan', 'mandi', 'weather', 'assistant'] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { language, setLanguage, setCityId, currentCity, cities } = useApp();
  const c = copy[language];
  const today = formatLocalDate(new Date(), language, { weekday: 'long', day: 'numeric', month: 'long' });

  const navItems = [
    { key: 'home', to: '/', icon: Home, label: c.nav.home, end: true },
    { key: 'scan', to: '/scan', icon: ScanLine, label: c.nav.scan, end: false },
    { key: 'mandi', to: '/mandi', icon: Store, label: c.nav.mandi, end: false },
    { key: 'weather', to: '/weather', icon: CloudSun, label: c.nav.weather, end: false },
    { key: 'assistant', to: '/assistant', icon: MessageCircle, label: c.nav.assistant, end: false },
    { key: 'learn', to: '/learn', icon: BookOpen, label: c.nav.learn, end: false },
  ];

  const mobileNav = navItems.filter((item) =>
    (MOBILE_NAV as readonly string[]).includes(item.key),
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {language === 'ur' ? 'مواد پر جائیں' : 'Skip to content'}
      </a>

      <aside className="sidebar">
        <Brand light />
        <div className="sidebar-label">{c.nav.menu}</div>
        <nav className="sidebar-nav" aria-label={c.nav.mainNavigation}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `sidebar-link ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <NavLink to="/assistant" className="voice-card">
          <span className="voice-card-icon">
            <Mic size={18} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="voice-card-copy">
            <strong>{c.nav.voiceCardTitle}</strong>
            <span>{c.nav.voiceCardText}</span>
          </span>
          <span className="voice-card-cta">
            {c.nav.voiceCardCta}
            <ArrowUpRight size={15} aria-hidden="true" />
          </span>
        </NavLink>

        <p className="sidebar-footer">{c.brand.sidebarFooter}</p>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-mobile-brand">
            <Brand compact />
          </div>

          <div className="topbar-context">
            <span className="topbar-date">{today}</span>
            <span className="topbar-divider" aria-hidden="true" />
            <label className="city-picker">
              <MapPin size={15} strokeWidth={1.9} aria-hidden="true" />
              <span className="sr-only">{c.topbar.location}</span>
              <select
                value={currentCity.id}
                onChange={(event) => setCityId(event.target.value)}
                aria-label={c.topbar.location}
              >
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {language === 'ur' ? city.nameUr : city.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
            </label>
          </div>

          <div className="topbar-actions">
            <div className="language-toggle" role="group" aria-label={c.topbar.language}>
              <button
                type="button"
                className={language === 'en' ? 'is-active' : ''}
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                aria-label={c.topbar.switchEnglish}
              >
                EN
              </button>
              <button
                type="button"
                className={language === 'ur' ? 'is-active' : ''}
                onClick={() => setLanguage('ur')}
                aria-pressed={language === 'ur'}
                aria-label={c.topbar.switchUrdu}
                lang="ur"
              >
                اردو
              </button>
            </div>
            <NavLink to="/assistant" className="topbar-mic" aria-label={c.topbar.assistantShortcut}>
              <Mic size={18} strokeWidth={1.9} aria-hidden="true" />
            </NavLink>
          </div>
        </header>

        <main id="main" className="page-shell">
          {children}
        </main>

        <footer className="app-footer">
          <span>{c.common.disclaimer}</span>
        </footer>
      </div>

      <nav className="bottom-nav" aria-label={c.nav.mainNavigation}>
        {mobileNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.key}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `bottom-link ${isActive ? 'is-active' : ''}`}
            >
              <span className="bottom-link-icon">
                <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
