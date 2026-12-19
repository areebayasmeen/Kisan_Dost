import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import {
  cities,
  crops,
  diseaseDocument,
  getCity,
  getDiseaseById,
  getDiseasesForCrop,
  isCropId,
  normalizeCropId,
} from './data.js';
import { ApiError } from './errors.js';
import { askAssistant } from './services/assistant.js';
import { getMandiCrops, getMandiOverview, getMandiPrices } from './services/mandi.js';
import { getMlHealth, predictCrop } from './services/ml.js';
import { synthesizeUrduSpeech } from './services/tts.js';
import { getWeather } from './services/weather.js';

export const apiRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      callback(new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Please upload a JPG, PNG or WEBP leaf photo.'));
      return;
    }
    callback(null, true);
  },
});

function mapUploadError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new ApiError(413, 'FILE_TOO_LARGE', 'That image is larger than 10 MB. Please choose a smaller photo.');
    }
    return new ApiError(400, 'UPLOAD_ERROR', 'The photo could not be uploaded. Please try another image.');
  }
  return new ApiError(400, 'UPLOAD_ERROR', 'The photo could not be uploaded. Please try another image.');
}

apiRouter.get('/health', async (_request, response) => {
  const ml = await getMlHealth();
  response.json({
    status: 'ok',
    service: 'kisan-dost-api',
    version: '1.0.0',
    time: new Date().toISOString(),
    ml: { online: ml.online },
  });
});

apiRouter.get('/crops', (_request, response) => {
  response.json({ crops });
});

apiRouter.get('/cities', (_request, response) => {
  response.json({ cities });
});

apiRouter.get('/diseases', (request, response) => {
  const crop = typeof request.query.crop === 'string' ? normalizeCropId(request.query.crop) : null;
  response.json({
    version: diseaseDocument.version,
    disclaimer: diseaseDocument.disclaimer,
    diseases: getDiseasesForCrop(crop ?? undefined),
  });
});

apiRouter.get('/weather', async (request, response) => {
  const cityId = typeof request.query.cityId === 'string' ? request.query.cityId : undefined;
  const weather = await getWeather(cityId);
  response.json(weather);
});

apiRouter.get('/mandi/crops', (_request, response) => {
  response.json({ crops: getMandiCrops() });
});

apiRouter.get('/mandi/prices', (request, response) => {
  const crop = typeof request.query.crop === 'string' ? request.query.crop : '';
  const cityId = typeof request.query.cityId === 'string' ? request.query.cityId : undefined;
  if (!getMandiCrops().some((item) => item.id === crop)) {
    throw new ApiError(400, 'INVALID_CROP', 'Choose a valid mandi crop: cotton, wheat, basmati or irri.');
  }
  response.json(getMandiPrices(crop, cityId));
});

apiRouter.get('/mandi/overview', (request, response) => {
  const cityId = typeof request.query.cityId === 'string' ? request.query.cityId : undefined;
  response.json({ ...getMandiOverview(cityId), city: getCity(cityId) });
});

apiRouter.post('/scan', (request, response, next) => {
  upload.single('image')(request, response, (uploadError: unknown) => {
    if (uploadError) {
      next(mapUploadError(uploadError));
      return;
    }

    void (async () => {
      try {
        const cropValue = typeof request.body?.crop === 'string' ? request.body.crop.trim().toLowerCase() : '';
        if (!isCropId(cropValue)) {
          throw new ApiError(400, 'INVALID_CROP', 'Choose cotton, wheat or rice before scanning.');
        }
        if (!request.file) {
          throw new ApiError(400, 'IMAGE_REQUIRED', 'Please attach a clear leaf photo.');
        }

        const result = await predictCrop(
          { buffer: request.file.buffer, mimeType: request.file.mimetype, fileName: request.file.originalname || 'leaf.jpg' },
          cropValue,
        );

        const disease = getDiseaseById(result.diseaseId);
        if (!disease) {
          throw new ApiError(502, 'UNKNOWN_DISEASE', 'The model predicted a class that is not in the crop guide.');
        }

        const topPredictions = result.topPredictions.map((prediction) => {
          const info = getDiseaseById(prediction.diseaseId);
          return {
            diseaseId: prediction.diseaseId,
            label: prediction.label,
            confidence: prediction.confidence,
            name: info?.name ?? { en: prediction.label, ur: prediction.label },
            isHealthy: info?.isHealthy ?? false,
          };
        });

        response.json({
          scan: {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            crop: cropValue,
            diseaseId: disease.id,
            label: disease.label,
            confidence: result.confidence,
            lowConfidence: result.lowConfidence,
            isHealthy: disease.isHealthy,
            severity: disease.severity,
            disease,
            topPredictions,
            model: result.model,
            inferenceMs: result.inferenceMs,
            disclaimer: diseaseDocument.disclaimer,
          },
        });
      } catch (error) {
        next(error);
      }
    })();
  });
});

apiRouter.post('/assistant/ask', async (request, response) => {
  const body = request.body as { message?: unknown; language?: unknown; cityId?: unknown } | undefined;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    throw new ApiError(400, 'MESSAGE_REQUIRED', 'Type or say a question first.');
  }
  if (message.length > 600) {
    throw new ApiError(400, 'MESSAGE_TOO_LONG', 'Please keep the question under 600 characters.');
  }
  const language = typeof body?.language === 'string' ? body.language : 'en';
  const cityId = typeof body?.cityId === 'string' ? body.cityId : undefined;
  const answer = await askAssistant({ message, language, cityId });
  // Reply in the language the farmer wrote in, independent of the UI language.
  // This keeps an Urdu question from being answered with English text.
  const replyLanguage = /[\u0600-\u06FF]/.test(message) ? 'ur' : 'en';
  response.json({ ...answer, replyLanguage });
});

apiRouter.post('/tts', async (request, response) => {
  const body = request.body as { text?: unknown } | undefined;
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text) {
    throw new ApiError(400, 'TTS_TEXT_REQUIRED', 'Provide the Urdu text to speak.');
  }
  if (text.length > 1600) {
    throw new ApiError(400, 'TTS_TEXT_TOO_LONG', 'The text is too long to speak at once.');
  }
  const speech = await synthesizeUrduSpeech(text);
  response.status(200);
  response.setHeader('Content-Type', speech.contentType);
  response.setHeader('Content-Length', String(speech.audio.length));
  response.setHeader('Cache-Control', 'no-store');
  response.send(speech.audio);
});

export function apiNotFound(request: Request, _response: Response, next: NextFunction): void {
  next(new ApiError(404, 'NOT_FOUND', `No API route matches ${request.method} ${request.path}.`));
}
