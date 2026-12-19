import type {
  AssistantResponse,
  CitiesResponse,
  CropId,
  CropsResponse,
  DiseasesResponse,
  Language,
  MandiCropId,
  MandiCropsResponse,
  MandiOverviewResponse,
  MandiPricesResponse,
  ScanResponse,
  WeatherResponse,
} from './types';

const API_BASE = '/api';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 0) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (error) {
    throw new ApiClientError(
      'NETWORK_ERROR',
      error instanceof Error ? error.message : 'Network request failed',
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errorPayload =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload as { error?: { code?: string; message?: string } }).error
        : undefined;
    throw new ApiClientError(
      errorPayload?.code ?? `HTTP_${response.status}`,
      errorPayload?.message ?? `Request failed with status ${response.status}`,
      response.status,
    );
  }

  return payload as T;
}

export const api = {
  getCities(): Promise<CitiesResponse> {
    return request<CitiesResponse>('/cities');
  },
  getCrops(): Promise<CropsResponse> {
    return request<CropsResponse>('/crops');
  },
  getDiseases(crop?: CropId): Promise<DiseasesResponse> {
    return request<DiseasesResponse>(crop ? `/diseases?crop=${encodeURIComponent(crop)}` : '/diseases');
  },
  getWeather(cityId: string): Promise<WeatherResponse> {
    return request<WeatherResponse>(`/weather?cityId=${encodeURIComponent(cityId)}`);
  },
  getMandiCrops(): Promise<MandiCropsResponse> {
    return request<MandiCropsResponse>('/mandi/crops');
  },
  getMandiPrices(crop: MandiCropId, cityId: string): Promise<MandiPricesResponse> {
    return request<MandiPricesResponse>(
      `/mandi/prices?crop=${encodeURIComponent(crop)}&cityId=${encodeURIComponent(cityId)}`,
    );
  },
  getMandiOverview(cityId: string): Promise<MandiOverviewResponse> {
    return request<MandiOverviewResponse>(`/mandi/overview?cityId=${encodeURIComponent(cityId)}`);
  },
  askAssistant(message: string, cityId: string, language: Language): Promise<AssistantResponse> {
    return request<AssistantResponse>('/assistant/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, cityId, language }),
    });
  },
  scan(file: File, crop: CropId): Promise<ScanResponse> {
    const form = new FormData();
    form.append('crop', crop);
    form.append('image', file, file.name || 'leaf.jpg');
    return request<ScanResponse>('/scan', { method: 'POST', body: form });
  },
};
