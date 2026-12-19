import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './AppContext';
import { AppShell } from './components/AppShell';
import { copy } from './i18n';
import { AssistantPage } from './pages/AssistantPage';
import { HomePage } from './pages/HomePage';
import { LearnPage } from './pages/LearnPage';
import { MandiPage } from './pages/MandiPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ScanPage } from './pages/ScanPage';
import { WeatherPage } from './pages/WeatherPage';

export default function App() {
  const location = useLocation();
  const { language } = useApp();
  const c = copy[language];

  const pageTitle =
    location.pathname === '/'
      ? c.nav.home
      : location.pathname.startsWith('/scan')
        ? c.nav.scan
        : location.pathname.startsWith('/mandi')
          ? c.nav.mandi
          : location.pathname.startsWith('/weather')
            ? c.nav.weather
            : location.pathname.startsWith('/assistant')
              ? c.nav.assistant
              : location.pathname.startsWith('/learn')
                ? c.nav.learn
                : c.notFound.title;

  useEffect(() => {
    document.title = `${pageTitle} · ${c.brand.name}`;
  }, [pageTitle, c.brand.name]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <AppShell>
      <div className="page-enter" key={location.pathname}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/mandi" element={<MandiPage />} />
          <Route path="/weather" element={<WeatherPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </AppShell>
  );
}
