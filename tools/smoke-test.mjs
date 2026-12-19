#!/usr/bin/env node

/**
 * Kisan Dost smoke test.
 * Requires the API server (port 8787 by default) and ML service (port 8001) to be running,
 * with the model files already downloaded. Run from the repository root:
 *
 *   npm run smoke
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787';
const checks = [];

function pass(message) {
  checks.push({ ok: true, message });
  console.log(`  ✓ ${message}`);
}

function fail(message) {
  checks.push({ ok: false, message });
  console.log(`  ✗ ${message}`);
}

async function api(name, route, options) {
  let response;
  try {
    response = await fetch(`${BASE}${route}`, options);
  } catch (error) {
    throw new Error(`${name}: could not reach ${BASE}${route} (${error.message})`);
  }
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(`${name}: HTTP ${response.status} ${payload?.error?.message ?? text.slice(0, 200)}`);
  }
  return payload;
}

async function run() {
  console.log(`\nKisan Dost smoke test -> ${BASE}\n`);

  const health = await api('health', '/api/health');
  pass(`API health: ${health.status}; ML online: ${health.ml?.online}`);
  if (health.ml?.online !== true) {
    fail('ML service is not online. Start it with "npm run dev:ml" or "cd ml && python app.py".');
    return;
  }

  const weather = await api('weather', '/api/weather?cityId=multan');
  pass(
    `weather: ${weather.location.name}, ${weather.current.temperature}°C, source ${weather.source}, ${weather.daily.length} forecast days`,
  );

  const mandi = await api('mandi', '/api/mandi/prices?crop=cotton&cityId=multan');
  pass(
    `mandi: ${mandi.markets.length} markets, local ${mandi.localMarket?.price}, best ${mandi.bestMarket?.marketName?.en}`,
  );

  const answer = await api('assistant', '/api/assistant/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'What is the cotton price in Multan?', cityId: 'multan' }),
  });
  pass(`assistant: intent=${answer.intent}; ${String(answer.reply?.en ?? '').slice(0, 100)}…`);

  const urduQuestion = 'آج موسم کیسا ہے؟';
  const urduAnswer = await api('assistant', '/api/assistant/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: urduQuestion, cityId: 'peshawar' }),
  });
  const hasUrduReply = /[\u0600-\u06FF]/.test(urduAnswer.reply?.ur ?? '');
  const usesSelectedCity = String(urduAnswer.reply?.ur ?? '').includes('پشاور');
  if (urduAnswer.replyLanguage === 'ur' && hasUrduReply && usesSelectedCity) {
    pass('assistant: Urdu question -> Urdu reply from the selected district');
  } else {
    fail(
      `assistant language/district: replyLanguage=${urduAnswer.replyLanguage}, hasUrdu=${hasUrduReply}, city=${usesSelectedCity}`,
    );
  }
  const isGeneralWeather = /currently/i.test(urduAnswer.reply?.en ?? '');
  if (isGeneralWeather) {
    pass('assistant: general weather question returns the current condition (not a rain-only number)');
  } else {
    fail('assistant: general weather question did not use the current-condition answer');
  }
  const rainAnswer = await api('assistant', '/api/assistant/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'کیا آج بارش ہوگی؟', cityId: 'peshawar' }),
  });
  const isRainAnswer = String(rainAnswer.reply?.ur ?? '').includes('بارش کا امکان');
  if (rainAnswer.replyLanguage === 'ur' && isRainAnswer) {
    pass('assistant: rain question returns an Urdu rain-chance answer');
  } else {
    fail('assistant: rain question did not return the expected Urdu rain answer');
  }
  const givesAdvice = /spray/i.test(urduAnswer.reply?.en ?? '');
  if (givesAdvice) {
    pass('assistant: weather answer includes a practical spray recommendation');
  } else {
    fail('assistant: weather answer does not include a spray recommendation');
  }

  let ttsResponse = null;
  try {
    ttsResponse = await fetch(`${BASE}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'آج بارش کا امکان کم ہے اور موسم صاف ہے۔' }),
    });
    const audio = Buffer.from(await ttsResponse.arrayBuffer());
    if (ttsResponse.ok && ttsResponse.headers.get('content-type')?.includes('audio/wav') && audio.length > 20000) {
      pass(`tts: Urdu audio returned (${audio.length} bytes, ${ttsResponse.headers.get('content-type')})`);
    } else {
      fail(`tts: HTTP ${ttsResponse.status}, ${audio.length} bytes, ${ttsResponse.headers.get('content-type')}`);
    }
  } catch (error) {
    fail(`tts: ${error.message}`);
  }

  const samples = [
    {
      crop: 'cotton',
      file: 'cotton-bacterial-blight.jpg',
      expected: 'cotton_bacterial_blight',
    },
    { crop: 'rice', file: 'rice-leaf-blast.jpg', expected: 'rice_leaf_blast' },
    { crop: 'wheat', file: 'wheat-leaf-blight.jpg', expected: 'wheat_leaf_blight' },
  ];

  for (const sample of samples) {
    const filePath = path.join(ROOT, 'client', 'public', 'samples', sample.file);
    if (!fs.existsSync(filePath)) {
      fail(`missing sample ${filePath}`);
      continue;
    }
    const form = new FormData();
    form.append('crop', sample.crop);
    form.append('image', new Blob([fs.readFileSync(filePath)], { type: 'image/jpeg' }), sample.file);
    try {
      const response = await api('scan', '/api/scan', { method: 'POST', body: form });
      const scan = response.scan;
      const suffix = scan.diseaseId === sample.expected ? '' : ` (expected ${sample.expected})`;
      if (scan.diseaseId === sample.expected) {
        pass(`scan ${sample.crop}: ${scan.diseaseId} @ ${(scan.confidence * 100).toFixed(1)}% in ${scan.inferenceMs}ms`);
      } else {
        fail(`scan ${sample.crop}: got ${scan.diseaseId}${suffix}`);
      }
    } catch (error) {
      fail(`scan ${sample.crop}: ${error.message}`);
    }
  }
}

try {
  await run();
} catch (error) {
  fail(error.message);
}

const failed = checks.filter((check) => !check.ok).length;
console.log(`\n${checks.length - failed} passed, ${failed} failed.\n`);
process.exit(failed ? 1 : 0);
