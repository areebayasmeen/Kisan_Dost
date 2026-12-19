import { ML_REQUEST_TIMEOUT_MS, ML_SERVICE_URL } from '../config.js';
import { ApiError } from '../errors.js';

export interface MlModelInfo {
  repo: string;
  name: string;
  architecture: string;
  source: string;
  url: string;
}

export interface MlTopPrediction {
  diseaseId: string;
  label: string;
  confidence: number;
}

export interface MlPredictionResult {
  crop: string;
  diseaseId: string;
  label: string;
  confidence: number;
  lowConfidence: boolean;
  topPredictions: MlTopPrediction[];
  model: MlModelInfo;
  inferenceMs: number;
}

type UploadedImage = { buffer: Buffer; mimeType: string; fileName: string };

function mapNetworkError(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const name = (error as { name?: string } | null)?.name;
  const message = (error as Error | null)?.message ?? 'Unknown error';
  if (name === 'TimeoutError' || name === 'AbortError') {
    throw new ApiError(504, 'ML_TIMEOUT', 'The crop doctor took too long to respond. Please try again.');
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket/i.test(message)) {
    throw new ApiError(
      503,
      'ML_UNAVAILABLE',
      'The crop doctor service is not running. Start the ML service on port 8001 and try again.',
      { cause: message },
    );
  }
  throw new ApiError(502, 'ML_BAD_GATEWAY', 'The crop doctor service returned an unexpected error.', {
    cause: message,
  });
}

function isPrediction(value: unknown): value is MlPredictionResult {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.crop === 'string' &&
    typeof candidate.diseaseId === 'string' &&
    typeof candidate.label === 'string' &&
    typeof candidate.confidence === 'number' &&
    Array.isArray(candidate.topPredictions) &&
    candidate.model !== null &&
    typeof candidate.model === 'object'
  );
}

export async function predictCrop(image: UploadedImage, crop: string): Promise<MlPredictionResult> {
  const form = new FormData();
  form.append('crop', crop);
  form.append('image', new Blob([new Uint8Array(image.buffer)], { type: image.mimeType }), image.fileName);

  let response: Response;
  try {
    response = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(ML_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    mapNetworkError(error);
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `The crop doctor service returned HTTP ${response.status}.`;
    if (response.status === 400 || response.status === 413 || response.status === 422) {
      throw new ApiError(422, 'IMAGE_NOT_READABLE', detail);
    }
    throw new ApiError(502, 'ML_BAD_GATEWAY', detail);
  }

  if (!isPrediction(payload)) {
    throw new ApiError(502, 'ML_INVALID_RESPONSE', 'The crop doctor service returned an invalid prediction.');
  }

  return payload;
}

export async function getMlHealth(): Promise<{ online: boolean; models?: unknown; detail?: string }> {
  try {
    const response = await fetch(`${ML_SERVICE_URL}/health`, { signal: AbortSignal.timeout(1_500) });
    if (!response.ok) return { online: false, detail: `HTTP ${response.status}` };
    const payload = (await response.json()) as { models?: unknown };
    return { online: true, models: payload.models };
  } catch (error) {
    return { online: false, detail: (error as Error).message };
  }
}
