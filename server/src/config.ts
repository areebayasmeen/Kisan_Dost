import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = path.resolve(__dirname, '../..');
export const SHARED_DIR = path.join(REPO_ROOT, 'shared');
export const CLIENT_DIST = path.join(REPO_ROOT, 'client', 'dist');

export const PORT = Number(process.env.PORT ?? 8787);
export const ML_SERVICE_URL = (process.env.ML_SERVICE_URL ?? 'http://127.0.0.1:8001').replace(/\/+$/, '');
export const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
export const WEATHER_FALLBACK_CACHE_TTL_MS = 2 * 60 * 1000;
export const ML_REQUEST_TIMEOUT_MS = Number(process.env.ML_REQUEST_TIMEOUT_MS ?? 180_000);

export const CORS_ORIGINS = (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
