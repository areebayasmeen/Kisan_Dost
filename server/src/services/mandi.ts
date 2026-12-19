import { type City, cities, getCity } from '../data.js';

export interface MandiCrop {
  id: 'cotton' | 'wheat' | 'basmati' | 'irri';
  name: string;
  nameUr: string;
  basePrice: number;
  unit: { en: string; ur: string };
  accent: string;
}

export const mandiCrops: MandiCrop[] = [
  {
    id: 'cotton',
    name: 'Cotton (Phutti)',
    nameUr: 'کپاس (پھٹی)',
    basePrice: 9300,
    unit: { en: 'PKR / 40 kg', ur: 'روپے فی 40 کلو' },
    accent: '#C98A3D',
  },
  {
    id: 'wheat',
    name: 'Wheat',
    nameUr: 'گندم',
    basePrice: 4100,
    unit: { en: 'PKR / 40 kg', ur: 'روپے فی 40 کلو' },
    accent: '#D6A934',
  },
  {
    id: 'basmati',
    name: 'Basmati Paddy',
    nameUr: 'باسمتی دھان',
    basePrice: 5650,
    unit: { en: 'PKR / 40 kg', ur: 'روپے فی 40 کلو' },
    accent: '#4E9C61',
  },
  {
    id: 'irri',
    name: 'IRRI Paddy',
    nameUr: 'آئی آر آر آئی دھان',
    basePrice: 3950,
    unit: { en: 'PKR / 40 kg', ur: 'روپے فی 40 کلو' },
    accent: '#8EAD55',
  },
];

export interface MandiMarketRow {
  cityId: string;
  marketName: { en: string; ur: string };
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
    id: MandiCrop['id'];
    name: string;
    nameUr: string;
    unit: { en: string; ur: string };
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
  insight: { en: string; ur: string };
}

export function formatPkr(value: number): string {
  return new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(value);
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

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function unitNoise(key: string): number {
  return (hashString(key) % 10_000) / 10_000;
}

function cityOffset(cropId: MandiCrop['id'], cityId: string): number {
  const cropBias: Record<MandiCrop['id'], number> = {
    cotton: 0.006,
    wheat: 0,
    basmati: 0.004,
    irri: -0.004,
  };
  return (unitNoise(`${cropId}:${cityId}:market`) - 0.5) * 0.04 + cropBias[cropId];
}

function dailyFactor(cropId: MandiCrop['id'], cityId: string, date: string): number {
  return (unitNoise(`${cropId}:${cityId}:${date}`) - 0.5) * 0.045;
}

function priceFor(crop: MandiCrop, city: City, dateOffset: number): number {
  const date = pktDate(dateOffset);
  const raw = crop.basePrice * (1 + cityOffset(crop.id, city.id)) * (1 + dailyFactor(crop.id, city.id, date));
  return Math.max(500, Math.round(raw / 50) * 50);
}

function toRow(crop: MandiCrop, city: City, localCityId: string): MandiMarketRow {
  const price = priceFor(crop, city, 0);
  const previousPrice = priceFor(crop, city, -1);
  const series = Array.from({ length: 7 }, (_, index) => priceFor(crop, city, index - 6));
  const change = price - previousPrice;
  return {
    cityId: city.id,
    marketName: { en: `${city.name} Mandi`, ur: `${city.nameUr} منڈی` },
    province: city.province,
    provinceUr: city.provinceUr,
    price,
    previousPrice,
    change,
    changePct: previousPrice === 0 ? 0 : Math.round((change / previousPrice) * 1000) / 10,
    high: Math.max(...series),
    low: Math.min(...series),
    sevenDay: series,
    isLocal: city.id === localCityId,
  };
}

function getCrop(cropId: string): MandiCrop {
  const crop = mandiCrops.find((item) => item.id === cropId.toLowerCase());
  if (!crop) {
    throw new Error(`Unknown mandi crop: ${cropId}`);
  }
  return crop;
}

export function getMandiCrops(): MandiCrop[] {
  return mandiCrops;
}

export function getMandiPrices(cropInput: string, cityId?: string | null): MandiPricesResponse {
  const crop = getCrop(cropInput);
  const localCity = getCity(cityId);
  const markets = cities
    .map((city) => toRow(crop, city, localCity.id))
    .sort((a, b) => b.price - a.price);
  const bestMarket = markets[0] ?? null;
  const localMarket = markets.find((market) => market.isLocal) ?? null;
  const averagePrice = Math.round(markets.reduce((total, market) => total + market.price, 0) / markets.length);
  const localName = localCity.name;
  const localNameUr = localCity.nameUr;

  let insight: { en: string; ur: string };
  if (bestMarket && localMarket && bestMarket.cityId !== localMarket.cityId) {
    const difference = bestMarket.price - localMarket.price;
    insight = {
      en: `${bestMarket.marketName.en} is paying PKR ${formatPkr(difference)} more per 40 kg than ${localName} today.`,
      ur: `آج ${bestMarket.marketName.ur} کا ریٹ ${localNameUr} منڈی سے ${formatPkr(difference)} روپے فی 40 کلو زیادہ ہے۔`,
    };
  } else if (bestMarket) {
    insight = {
      en: `${localName} has the strongest rate for ${crop.name.toLowerCase()} in today's board.`,
      ur: `آج کے بورڈ میں ${crop.nameUr} کی سب سے اچھی قیمت ${localNameUr} میں ہے۔`,
    };
  } else {
    insight = {
      en: 'Check local mandi rates before selling.',
      ur: 'فروخت سے پہلے مقامی منڈی کے ریٹ چیک کریں۔',
    };
  }

  return {
    crop: {
      id: crop.id,
      name: crop.name,
      nameUr: crop.nameUr,
      unit: crop.unit,
      accent: crop.accent,
    },
    priceDate: pktDate(),
    generatedAt: new Date().toISOString(),
    isIndicative: true,
    source: 'kisan-dost-indicative-model',
    markets,
    bestMarket,
    averagePrice,
    localMarket,
    insight,
  };
}

export interface MandiOverviewRow {
  crop: MandiCrop;
  localMarket: MandiMarketRow | null;
  bestMarket: MandiMarketRow | null;
  changePct: number;
  averagePrice: number;
}

export function getMandiOverview(cityId?: string | null): {
  priceDate: string;
  isIndicative: true;
  rows: MandiOverviewRow[];
} {
  const localCity = getCity(cityId);
  return {
    priceDate: pktDate(),
    isIndicative: true,
    rows: mandiCrops.map((crop) => {
      const response = getMandiPrices(crop.id, localCity.id);
      return {
        crop,
        localMarket: response.localMarket,
        bestMarket: response.bestMarket,
        changePct: response.localMarket?.changePct ?? 0,
        averagePrice: response.averagePrice,
      };
    }),
  };
}
