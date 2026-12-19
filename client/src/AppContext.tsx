import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { getDirection, type Language } from './i18n';
import { readStorage, writeStorage } from './hooks';
import type { City, Crop, ScanHistoryItem } from './types';

const FALLBACK_CITY: City = {
  id: 'multan',
  name: 'Multan',
  nameUr: 'ملتان',
  province: 'Punjab',
  provinceUr: 'پنجاب',
  lat: 30.1575,
  lon: 71.5249,
};

const LANGUAGE_KEY = 'kisanDost.language';
const CITY_KEY = 'kisanDost.city';
const HISTORY_KEY = 'kisanDost.history';
const MAX_HISTORY = 10;

interface AppContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  cityId: string;
  setCityId: (cityId: string) => void;
  currentCity: City;
  cities: City[];
  crops: Crop[];
  history: ScanHistoryItem[];
  addScan: (scan: ScanHistoryItem) => void;
  removeScan: (id: string) => void;
  clearHistory: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function getInitialLanguage(): Language {
  const stored = readStorage<string | null>(LANGUAGE_KEY, null);
  if (stored === 'en' || stored === 'ur') return stored;
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('ur')) return 'ur';
  return 'en';
}

function getInitialCity(): string {
  const stored = readStorage<string | null>(CITY_KEY, null);
  return typeof stored === 'string' && stored ? stored : FALLBACK_CITY.id;
}

function getInitialHistory(): ScanHistoryItem[] {
  const stored = readStorage<ScanHistoryItem[]>(HISTORY_KEY, []);
  return Array.isArray(stored) ? stored.slice(0, MAX_HISTORY) : [];
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [cityId, setCityIdState] = useState<string>(getInitialCity);
  const [history, setHistory] = useState<ScanHistoryItem[]>(getInitialHistory);
  const [cities, setCities] = useState<City[]>([FALLBACK_CITY]);
  const [crops, setCrops] = useState<Crop[]>([]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = getDirection(language);
    writeStorage(LANGUAGE_KEY, language);
  }, [language]);

  useEffect(() => {
    writeStorage(CITY_KEY, cityId);
  }, [cityId]);

  useEffect(() => {
    writeStorage(HISTORY_KEY, history);
  }, [history]);

  useEffect(() => {
    let active = true;
    api
      .getCities()
      .then((response) => {
        if (active && response.cities.length) setCities(response.cities);
      })
      .catch(() => {
        // The fallback city keeps every page usable if the API is offline.
      });
    api
      .getCrops()
      .then((response) => {
        if (active && response.crops.length) setCrops(response.crops);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((next: Language) => setLanguageState(next), []);
  const setCityId = useCallback((next: string) => setCityIdState(next), []);
  const addScan = useCallback((scan: ScanHistoryItem) => {
    setHistory((previous) => [scan, ...previous.filter((item) => item.id !== scan.id)].slice(0, MAX_HISTORY));
  }, []);
  const removeScan = useCallback((id: string) => {
    setHistory((previous) => previous.filter((item) => item.id !== id));
  }, []);
  const clearHistory = useCallback(() => setHistory([]), []);

  const currentCity = useMemo(
    () => cities.find((city) => city.id === cityId) ?? cities[0] ?? FALLBACK_CITY,
    [cities, cityId],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      setLanguage,
      cityId,
      setCityId,
      currentCity,
      cities,
      crops,
      history,
      addScan,
      removeScan,
      clearHistory,
    }),
    [language, setLanguage, cityId, setCityId, currentCity, cities, crops, history, addScan, removeScan, clearHistory],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
