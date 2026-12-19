export type Language = 'en' | 'ur';
export type CropId = 'cotton' | 'wheat' | 'rice';
export type MandiCropId = 'cotton' | 'wheat' | 'basmati' | 'irri';

export interface Localized {
  en: string;
  ur: string;
}

export interface LocalizedList {
  en: string[];
  ur: string[];
}

export interface City {
  id: string;
  name: string;
  nameUr: string;
  province: string;
  provinceUr: string;
  lat: number;
  lon: number;
}

export interface Crop {
  id: CropId;
  name: string;
  nameUr: string;
  scientificName: string;
  season: string;
  seasonUr: string;
  accent: string;
  image: string;
}

export interface Disease {
  id: string;
  crop: CropId;
  label: string;
  severity: 'none' | 'low' | 'medium' | 'high';
  isHealthy: boolean;
  name: Localized;
  summary: Localized;
  symptoms: LocalizedList;
  treatment: LocalizedList;
  prevention: LocalizedList;
  voice: Localized;
}

export interface WeatherCondition {
  key:
    | 'clear'
    | 'mostly-clear'
    | 'partly-cloudy'
    | 'overcast'
    | 'fog'
    | 'drizzle'
    | 'rain'
    | 'heavy-rain'
    | 'freezing-rain'
    | 'snow'
    | 'thunderstorm';
  en: string;
  ur: string;
}

export interface WeatherAlert {
  id: 'heat' | 'rain' | 'wind' | 'storm' | 'disease';
  severity: 'medium' | 'high';
  title: Localized;
  detail: Localized;
}

export interface DailyWeather {
  date: string;
  code: number;
  condition: WeatherCondition;
  tempMax: number;
  tempMin: number;
  rainChance: number;
  rainSum: number;
  windMax: number;
  uvIndex: number;
  sunrise: string;
  sunset: string;
}

export interface WeatherResponse {
  location: City & { country: string };
  current: {
    temperature: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
    windDirection: number;
    precipitation: number;
    isDay: boolean;
    code: number;
    condition: WeatherCondition;
  };
  daily: DailyWeather[];
  alerts: WeatherAlert[];
  sprayAdvice: {
    status: 'good' | 'caution' | 'avoid';
    title: Localized;
    detail: Localized;
  };
  source: 'open-meteo' | 'sample-fallback';
  isFallback: boolean;
  fetchedAt: string;
  timezone: string;
}

export interface MandiCrop {
  id: MandiCropId;
  name: string;
  nameUr: string;
  basePrice: number;
  unit: Localized;
  accent: string;
}

export interface MandiMarketRow {
  cityId: string;
  marketName: Localized;
  province: string;
  provinceUr: string;
  price: number;
  previousPrice: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  sevenDay: number[];
  isLocal: boolean;
}

export interface MandiPricesResponse {
  crop: {
    id: MandiCropId;
    name: string;
    nameUr: string;
    unit: Localized;
    accent: string;
  };
  priceDate: string;
  generatedAt: string;
  isIndicative: true;
  source: 'kisan-dost-indicative-model';
  markets: MandiMarketRow[];
  bestMarket: MandiMarketRow | null;
  averagePrice: number;
  localMarket: MandiMarketRow | null;
  insight: Localized;
}

export interface MandiOverviewRow {
  crop: MandiCrop;
  localMarket: MandiMarketRow | null;
  bestMarket: MandiMarketRow | null;
  changePct: number;
  averagePrice: number;
}

export interface MandiOverviewResponse {
  priceDate: string;
  isIndicative: true;
  city: City;
  rows: MandiOverviewRow[];
}

export interface ScanTopPrediction {
  diseaseId: string;
  label: string;
  confidence: number;
  name: Localized;
  isHealthy: boolean;
}

export interface ScanResult {
  id: string;
  createdAt: string;
  crop: CropId;
  diseaseId: string;
  label: string;
  confidence: number;
  lowConfidence: boolean;
  isHealthy: boolean;
  severity: Disease['severity'];
  disease: Disease;
  topPredictions: ScanTopPrediction[];
  model: {
    repo: string;
    name: string;
    architecture: string;
    source: string;
    url: string;
  };
  inferenceMs: number;
  disclaimer: Localized;
}

export interface ScanResponse {
  scan: ScanResult;
}

export type AssistantAction = 'scan' | 'weather' | 'mandi' | null;

export interface AssistantResponse {
  intent: string;
  reply: Localized;
  replyLanguage: Language;
  suggestedAction: AssistantAction;
  meta?: { cityId?: string; cropId?: string };
}

export interface ScanHistoryItem {
  id: string;
  createdAt: string;
  crop: CropId;
  diseaseId: string;
  name: Localized;
  isHealthy: boolean;
  lowConfidence: boolean;
  confidence: number;
  severity: Disease['severity'];
  thumbnail?: string;
}

export interface DiseasesResponse {
  version: string;
  disclaimer: Localized;
  diseases: Disease[];
}

export interface CitiesResponse {
  cities: City[];
}

export interface CropsResponse {
  crops: Crop[];
}

export interface MandiCropsResponse {
  crops: MandiCrop[];
}
