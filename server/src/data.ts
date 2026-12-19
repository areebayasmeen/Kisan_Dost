import fs from 'node:fs';
import path from 'node:path';
import { SHARED_DIR } from './config.js';

export type Lang = 'en' | 'ur';

export interface LocalizedText {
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
  id: 'cotton' | 'wheat' | 'rice';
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
  crop: Crop['id'];
  label: string;
  severity: 'none' | 'low' | 'medium' | 'high';
  isHealthy: boolean;
  name: LocalizedText;
  summary: LocalizedText;
  symptoms: LocalizedList;
  treatment: LocalizedList;
  prevention: LocalizedList;
  voice: LocalizedText;
}

export interface DiseaseDocument {
  version: string;
  disclaimer: LocalizedText;
  diseases: Disease[];
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(SHARED_DIR, file), 'utf8')) as T;
}

export const cities = readJson<City[]>('cities.json');
export const crops = readJson<Crop[]>('crops.json');

const diseaseFiles = ['diseases.json', 'diseases-rice.json', 'diseases-wheat.json'];
const cropOrder: Record<Crop['id'], number> = { cotton: 0, rice: 1, wheat: 2 };
const combined = diseaseFiles.flatMap((file) => readJson<{ diseases: Disease[] }>(file).diseases);

export const diseaseDocument: DiseaseDocument = {
  version: readJson<{ version: string }>('diseases.json').version,
  disclaimer: readJson<{ disclaimer: LocalizedText }>('diseases.json').disclaimer,
  diseases: [...combined].sort((a, b) => cropOrder[a.crop] - cropOrder[b.crop]),
};

const diseaseById = new Map(diseaseDocument.diseases.map((disease) => [disease.id, disease]));

export function getDiseaseById(id: string): Disease | undefined {
  return diseaseById.get(id);
}

export function getDiseasesForCrop(crop?: string): Disease[] {
  if (!crop) return diseaseDocument.diseases;
  return diseaseDocument.diseases.filter((disease) => disease.crop === crop);
}

export function getCity(cityId: string | undefined | null): City {
  if (!cityId) return cities[0]!;
  const city = cities.find((item) => item.id === cityId.toLowerCase());
  return city ?? cities[0]!;
}

export function isCropId(value: string): value is Crop['id'] {
  return crops.some((crop) => crop.id === value);
}

export function normalizeCropId(value: string): Crop['id'] | null {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'paddy' || normalized === 'rice') return 'rice';
  const found = crops.find((crop) => crop.name.toLowerCase() === normalized || crop.id === normalized);
  return found?.id ?? null;
}
