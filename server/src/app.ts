import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type ErrorRequestHandler, type Request, type Response, type NextFunction } from 'express';
import { CLIENT_DIST, CORS_ORIGINS, ML_SERVICE_URL, REPO_ROOT } from './config.js';
import { ApiError } from './errors.js';
import { apiNotFound, apiRouter } from './routes.js';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || CORS_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    }),
  );

  app.use((request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('X-Frame-Options', 'SAMEORIGIN');
    if (request.path.startsWith('/api')) response.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  app.use('/api', apiRouter);
  app.use('/api', apiNotFound);

  const indexFile = path.join(CLIENT_DIST, 'index.html');
  const hasClientBuild = fs.existsSync(indexFile);

  if (hasClientBuild) {
    app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
    app.use((request, response, next) => {
      if (request.method !== 'GET' || !(request.headers.accept ?? '').includes('text/html')) {
        next();
        return;
      }
      response.setHeader('Cache-Control', 'no-cache');
      response.sendFile(indexFile);
    });
  } else {
    app.get('/', (_request, response) => {
      response.json({
        service: 'Kisan Dost API',
        status: 'running',
        docs: 'Start the client with "npm run dev:client" or build it with "npm run build".',
        api: ['/api/health', '/api/weather?cityId=multan', '/api/mandi/prices?crop=cotton&cityId=multan', '/api/assistant/ask', '/api/scan'],
      });
    });
  }

  app.use((request: Request, _response: Response, next: NextFunction) => {
    next(new ApiError(404, 'NOT_FOUND', `No route matches ${request.method} ${request.path}.`));
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (response.headersSent) return;

    if (error instanceof ApiError) {
      response.status(error.statusCode).json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      });
      return;
    }

    const errorLike = error as { status?: number; type?: string; message?: string };
    if (errorLike.type === 'entity.parse.failed' || errorLike.status === 400) {
      response.status(400).json({ error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON.' } });
      return;
    }

    console.error('[api] Unhandled error', error);
    response.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on the server. Please try again.',
      },
    });
  };

  app.use(errorHandler);
  return app;
}

export const bootstrapInfo = {
  repoRoot: REPO_ROOT,
  mlServiceUrl: ML_SERVICE_URL,
};
