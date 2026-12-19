import { createApp } from './app.js';
import { CORS_ORIGINS, ML_SERVICE_URL, PORT } from './config.js';

const app = createApp();

const server = app.listen(PORT, () => {
  console.log('');
  console.log('  🌱 Kisan Dost API is ready');
  console.log(`  ➜  API:       http://localhost:${PORT}/api/health`);
  console.log(`  ➜  ML service: ${ML_SERVICE_URL}`);
  console.log(`  ➜  CORS:      ${CORS_ORIGINS.join(', ')}`);
  console.log('');
});

function shutdown(signal: string): void {
  console.log(`\n[api] ${signal} received, closing server...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
