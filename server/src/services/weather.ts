import { WEATHER_CACHE_TTL_MS, WEATHER_FALLBACK_CACHE_TTL_MS } from '../config.js';
import { type City, getCity } from '../data.js';

export type WeatherKey =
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

export interface WeatherCondition {
  key: WeatherKey;
  en: string;
  ur: string;
}

export interface WeatherAlert {
  id: 'heat' | 'rain' | 'wind' | 'storm' | 'disease';
  severity: 'medium' | 'high';
  title: { en: string; ur: string };
  detail: { en: string; ur: string };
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
    title: { en: string; ur: string };
    detail: { en: string; ur: string };
  };
  source: 'open-meteo' | 'sample-fallback';
  isFallback: boolean;
  fetchedAt: string;
  timezone: string;
}

type CacheEntry = { data: WeatherResponse; expiresAt: number };
const cache = new Map<string, CacheEntry>();

function describeWeather(code: number): WeatherCondition {
  if (code === 0) return { key: 'clear', en: 'Clear sky', ur: 'صاف آسمان' };
  if (code === 1) return { key: 'mostly-clear', en: 'Mostly clear', ur: 'زیادہ تر صاف' };
  if (code === 2) return { key: 'partly-cloudy', en: 'Partly cloudy', ur: 'جزوی طور پر ابر آلود' };
  if (code === 3) return { key: 'overcast', en: 'Overcast', ur: 'مکمل ابر آلود' };
  if (code === 45 || code === 48) return { key: 'fog', en: 'Fog', ur: 'دھند' };
  if (code >= 51 && code <= 57) return { key: 'drizzle', en: 'Drizzle', ur: 'بوندا باندی' };
  if (code === 61 || code === 80) return { key: 'rain', en: 'Light rain', ur: 'ہلکی بارش' };
  if (code === 63 || code === 81) return { key: 'rain', en: 'Rain', ur: 'بارش' };
  if (code === 65 || code === 82) return { key: 'heavy-rain', en: 'Heavy rain', ur: 'تیز بارش' };
  if (code === 66 || code === 67) return { key: 'freezing-rain', en: 'Freezing rain', ur: 'منجمند بارش' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { key: 'snow', en: 'Snow', ur: 'برف باری' };
  if (code >= 95) return { key: 'thunderstorm', en: 'Thunderstorm', ur: 'گرج چمک کے ساتھ طوفان' };
  return { key: 'partly-cloudy', en: 'Partly cloudy', ur: 'جزوی طور پر ابر آلود' };
}

function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function buildAlerts(current: WeatherResponse['current'], daily: DailyWeather[]): WeatherAlert[] {
  const today = daily[0];
  if (!today) return [];
  const alerts: WeatherAlert[] = [];

  if (today.tempMax >= 37) {
    const severity = today.tempMax >= 40 ? 'high' : 'medium';
    alerts.push({
      id: 'heat',
      severity,
      title: { en: 'Heat stress risk', ur: 'گرمی کے دباؤ کا خطرہ' },
      detail: {
        en: `Daytime high near ${round(today.tempMax)}°C. Irrigate early morning or evening and avoid field work at midday.`,
        ur: `دن کا درجہ حرارت تقریباً ${round(today.tempMax)} ڈگری تک جا سکتا ہے۔ صبح سویرے یا شام کو آبپاشی کریں اور دوپہر میں کھیت کا کام کم کریں۔`,
      },
    });
  }

  if (today.rainSum >= 5 || today.rainChance >= 50) {
    const severity = today.rainSum >= 20 || today.rainChance >= 80 || today.code >= 95 ? 'high' : 'medium';
    alerts.push({
      id: 'rain',
      severity,
      title: { en: 'Rain expected', ur: 'بارش کا امکان' },
      detail: {
        en: `Up to ${round(today.rainSum, 1)} mm possible with a ${round(today.rainChance)}% chance. Delay spraying and fertiliser, and check field drainage.`,
        ur: `${round(today.rainChance)} فیصد امکان ہے اور تقریباً ${round(today.rainSum, 1)} ملی میٹر بارش ہو سکتی ہے۔ اسپرے اور کھاد ملتوی کریں اور کھیت کی نکاسی دیکھیں۔`,
      },
    });
  }

  if (today.windMax >= 25) {
    alerts.push({
      id: 'wind',
      severity: today.windMax >= 35 ? 'high' : 'medium',
      title: { en: 'Strong wind', ur: 'تیز ہوا' },
      detail: {
        en: `Winds may reach ${round(today.windMax)} km/h. Avoid spraying and secure light farm structures.`,
        ur: `ہوا کی رفتار ${round(today.windMax)} کلومیٹر فی گھنٹہ تک جا سکتی ہے۔ اسپرے نہ کریں اور ہلکے ڈھانچے محفوظ کریں۔`,
      },
    });
  }

  if (today.code >= 95) {
    alerts.push({
      id: 'storm',
      severity: 'high',
      title: { en: 'Thunderstorm risk', ur: 'گرج چمک کا خطرہ' },
      detail: {
        en: 'Keep workers and livestock away from open fields while the storm passes.',
        ur: 'طوفان کے دوران کھیتوں میں کام کرنے والوں اور مویشیوں کو کھلے میدان سے دور رکھیں۔',
      },
    });
  }

  if (current.humidity >= 80 && today.tempMax >= 20 && today.tempMax <= 34) {
    alerts.push({
      id: 'disease',
      severity: 'medium',
      title: { en: 'Fungal disease risk', ur: 'فنگس بیماری کا خطرہ' },
      detail: {
        en: 'High humidity can favour leaf diseases. Scout lower leaves and avoid evening irrigation.',
        ur: 'زیادہ نمی پتوں کی بیماریوں کو بڑھا سکتی ہے۔ نچلے پتوں کا معائنہ کریں اور شام کو آبپاشی نہ کریں۔',
      },
    });
  }

  const order = { high: 0, medium: 1 } as const;
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 4);
}

function buildSprayAdvice(weather: Omit<WeatherResponse, 'alerts' | 'sprayAdvice' | 'source' | 'isFallback' | 'fetchedAt'>): WeatherResponse['sprayAdvice'] {
  const today = weather.daily[0];
  if (!today) {
    return {
      status: 'caution',
      title: { en: 'Check conditions', ur: 'موسم دیکھیں' },
      detail: { en: 'Weather data is incomplete. Check wind and rain before spraying.', ur: 'موسم کی معلومات ادھوری ہیں۔ اسپرے سے پہلے ہوا اور بارش دیکھیں۔' },
    };
  }
  if (today.code >= 95 || today.rainSum >= 10 || today.windMax >= 30) {
    return {
      status: 'avoid',
      title: { en: 'Avoid spraying today', ur: 'آج اسپرے نہ کریں' },
      detail: {
        en: 'Rain, strong wind or a storm would wash away or drift the spray. Wait for a calmer window.',
        ur: 'بارش، تیز ہوا یا طوفان اسپرے کو بہا یا اڑا سکتا ہے۔ پرسکون موسم کا انتظار کریں۔',
      },
    };
  }
  if (today.rainChance >= 50 || today.windMax >= 20 || today.tempMax >= 38) {
    return {
      status: 'caution',
      title: { en: 'Spray with care', ur: 'احتیاط سے اسپرے کریں' },
      detail: {
        en: 'Spray early in the morning. Rain, wind or heat may reduce effectiveness.',
        ur: 'صبح سویرے اسپرے کریں۔ بارش، ہوا یا گرمی دوا کا اثر کم کر سکتی ہے۔',
      },
    };
  }
  return {
    status: 'good',
    title: { en: 'Good spray window', ur: 'اسپرے کے لیے اچھا موقع' },
    detail: {
      en: 'Low rain risk and light wind today. Spray early morning and follow the product label.',
      ur: 'آج بارش کا امکان کم اور ہوا ہلکی ہے۔ صبح سویرے اسپرے کریں اور دوا کے لیبل پر عمل کریں۔',
    },
  };
}

function buildWeatherResponse(
  city: City,
  source: WeatherResponse['source'],
  payload: {
    current: WeatherResponse['current'];
    daily: DailyWeather[];
  },
): WeatherResponse {
  const base = {
    location: { ...city, country: 'Pakistan' },
    current: payload.current,
    daily: payload.daily,
    timezone: 'Asia/Karachi',
  };
  return {
    ...base,
    alerts: buildAlerts(payload.current, payload.daily),
    sprayAdvice: buildSprayAdvice(base),
    source,
    isFallback: source === 'sample-fallback',
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchOpenMeteo(city: City): Promise<WeatherResponse> {
  const params = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset',
    timezone: 'Asia/Karachi',
    forecast_days: '7',
  });

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    headers: { 'User-Agent': 'KisanDost/1.0 (crop advisory demo)' },
    signal: AbortSignal.timeout(9_000),
  });
  if (!response.ok) throw new Error(`Open-Meteo returned ${response.status}`);
  const json = (await response.json()) as {
    current?: Record<string, unknown>;
    daily?: Record<string, unknown[]>;
  };
  if (!json.current || !json.daily) throw new Error('Open-Meteo returned an incomplete payload');

  const current = json.current;
  const daily = json.daily;
  const code = Number(current.weather_code ?? 0);
  const currentWeather: WeatherResponse['current'] = {
    temperature: round(Number(current.temperature_2m ?? 0), 1),
    feelsLike: round(Number(current.apparent_temperature ?? current.temperature_2m ?? 0), 1),
    humidity: round(Number(current.relative_humidity_2m ?? 0)),
    windSpeed: round(Number(current.wind_speed_10m ?? 0), 1),
    windDirection: round(Number(current.wind_direction_10m ?? 0)),
    precipitation: round(Number(current.precipitation ?? 0), 1),
    isDay: Number(current.is_day ?? 1) === 1,
    code,
    condition: describeWeather(code),
  };

  const days = (daily.time ?? []) as string[];
  const dailyWeather: DailyWeather[] = days.map((date, index) => {
    const dayCode = Number(daily.weather_code?.[index] ?? 0);
    return {
      date: String(date),
      code: dayCode,
      condition: describeWeather(dayCode),
      tempMax: round(Number(daily.temperature_2m_max?.[index] ?? 0), 1),
      tempMin: round(Number(daily.temperature_2m_min?.[index] ?? 0), 1),
      rainChance: round(Number(daily.precipitation_probability_max?.[index] ?? 0)),
      rainSum: round(Number(daily.precipitation_sum?.[index] ?? 0), 1),
      windMax: round(Number(daily.wind_speed_10m_max?.[index] ?? 0), 1),
      uvIndex: round(Number(daily.uv_index_max?.[index] ?? 0), 1),
      sunrise: String(daily.sunrise?.[index] ?? ''),
      sunset: String(daily.sunset?.[index] ?? ''),
    };
  });

  return buildWeatherResponse(city, 'open-meteo', { current: currentWeather, daily: dailyWeather });
}

function pktDate(offsetDays = 0): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const today = new Date(`${formatter.format(new Date())}T00:00:00Z`);
  today.setUTCDate(today.getUTCDate() + offsetDays);
  return today.toISOString().slice(0, 10);
}

function buildFallback(city: City): WeatherResponse {
  const month = new Date().getUTCMonth() + 1;
  const isWinter = month <= 2 || month >= 11;
  const baseTemp = isWinter ? 20 : 33;
  const seed = city.id.length + city.lat;
  const codes = [1, 2, 2, 0, 1, 3, 2];
  const daily: DailyWeather[] = codes.map((code, index) => {
    const tempMax = round(baseTemp + ((seed + index * 3) % 5) - 2, 1);
    return {
      date: pktDate(index),
      code,
      condition: describeWeather(code),
      tempMax,
      tempMin: round(tempMax - 11, 1),
      rainChance: index === 3 ? 10 : 5 + ((index * 7 + Math.floor(seed)) % 20),
      rainSum: 0,
      windMax: round(8 + ((index * 5 + Math.floor(seed)) % 11), 1),
      uvIndex: isWinter ? 3 : 8,
      sunrise: `${pktDate(index)}T06:40`,
      sunset: `${pktDate(index)}T17:30`,
    };
  });
  const current: WeatherResponse['current'] = {
    temperature: daily[0]!.tempMin + 6,
    feelsLike: daily[0]!.tempMin + 6,
    humidity: 45,
    windSpeed: 9,
    windDirection: 120,
    precipitation: 0,
    isDay: true,
    code: 1,
    condition: describeWeather(1),
  };
  return buildWeatherResponse(city, 'sample-fallback', { current, daily });
}

export async function getWeather(cityId?: string | null): Promise<WeatherResponse> {
  const city = getCity(cityId);
  const cached = cache.get(city.id);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const data = await fetchOpenMeteo(city);
    cache.set(city.id, { data, expiresAt: Date.now() + WEATHER_CACHE_TTL_MS });
    return data;
  } catch (error) {
    console.warn(`[weather] Open-Meteo unavailable for ${city.name}; using sample fallback. ${(error as Error).message}`);
    const data = buildFallback(city);
    cache.set(city.id, { data, expiresAt: Date.now() + WEATHER_FALLBACK_CACHE_TTL_MS });
    return data;
  }
}
