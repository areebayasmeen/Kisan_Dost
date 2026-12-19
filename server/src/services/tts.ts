import { ML_SERVICE_URL } from '../config.js';
import { ApiError } from '../errors.js';

const TTS_TIMEOUT_MS = 240_000;

function mapError(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const name = (error as { name?: string } | null)?.name;
  const message = (error as Error | null)?.message ?? 'Unknown error';
  if (name === 'TimeoutError' || name === 'AbortError') {
    throw new ApiError(504, 'TTS_TIMEOUT', 'The Urdu voice took too long to prepare. Please try again.');
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket/i.test(message)) {
    throw new ApiError(
      503,
      'TTS_UNAVAILABLE',
      'The Urdu voice service is not running. Start the ML service and try again.',
      { cause: message },
    );
  }
  throw new ApiError(502, 'TTS_FAILED', 'The Urdu voice could not be prepared.', { cause: message });
}

export async function synthesizeUrduSpeech(text: string): Promise<{ audio: Buffer; contentType: string }> {
  let response: Response;
  try {
    response = await fetch(`${ML_SERVICE_URL}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
  } catch (error) {
    mapError(error);
  }

  if (!response.ok) {
    let detail = `The Urdu voice service returned HTTP ${response.status}.`;
    try {
      const payload = (await response.json()) as { error?: unknown };
      if (typeof payload.error === 'string' && payload.error) detail = payload.error;
    } catch {
      // Keep the generic HTTP detail.
    }
    if (response.status === 400 || response.status === 422) {
      throw new ApiError(422, 'TTS_TEXT_INVALID', detail);
    }
    if (response.status === 503) {
      throw new ApiError(503, 'TTS_UNAVAILABLE', detail);
    }
    throw new ApiError(502, 'TTS_FAILED', detail);
  }

  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length === 0) {
    throw new ApiError(502, 'TTS_FAILED', 'The Urdu voice service returned empty audio.');
  }
  return { audio, contentType: response.headers.get('content-type') ?? 'audio/wav' };
}
