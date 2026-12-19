# Kisan Dost — AI Farmer's Assistant

**Kisan Dost** ("Farmer's Friend") is a mobile-first, bilingual farm companion that helps small-scale farmers:

- **spot crop disease from a leaf photo** using pretrained Vision Transformer models,
- **understand what to do next** with plain-language treatment and prevention steps in English and Urdu,
- **check indicative mandi rates** for cotton, wheat and paddy,
- **plan around the weather** with live conditions, a 7-day forecast, spray timing and field alerts, and
- **ask questions by voice** in Urdu, with spoken Urdu replies.

It is an installable PWA with a React frontend, an Express API and a local Python ML service. No paid AI API or API key is needed.

<p align="center">
  <img src="docs/screenshots/home.png" alt="Kisan Dost home dashboard in English" width="90%" />
</p>

## Screenshots

| Crop Doctor diagnosis | Mandi Board |
| --- | --- |
| ![Crop Doctor result for Bacterial Blight](docs/screenshots/scan-result.png) | ![Mandi Board with indicative cotton prices](docs/screenshots/mandi.png) |
| **Kisan Assistant** | **Weather in Urdu (RTL)** |
| ![Kisan Assistant with an Urdu reply and automatic Urdu voice](docs/screenshots/assistant.png) | ![Weather page in Urdu](docs/screenshots/urdu-weather.png) |

<img src="docs/screenshots/mobile-home.png" alt="Kisan Dost mobile home screen" width="300" />

More screenshots are in [`docs/screenshots`](docs/screenshots).

## What is included

| Requirement | How Kisan Dost implements it |
| --- | --- |
| Identify cotton, wheat and rice leaf diseases from images | Three fine-tuned, pretrained ViT checkpoints served by the Python ML service |
| Treatment and prevention advice | 20 bilingual condition guides shared by the API, ML service and frontend |
| Voice assistance in Urdu | Urdu questions get Urdu answers; Urdu replies auto-play. Uses an installed Urdu browser voice, or the server's pretrained MMS-TTS Urdu voice when the device has no Urdu voice. Speech input uses browser recognition (`ur-PK`). |
| Nearby mandi prices | 10-market board for Cotton, Wheat, Basmati Paddy and IRRI Paddy with 7-day trends |
| Local weather and alerts | Open-Meteo current weather, 7-day forecast, heat/rain/wind/storm/disease alerts and spray advice |
| Mobile application | Installable, responsive PWA with a mobile bottom navigation and desktop sidebar |
| Client and server | React 19 client, Express 5 API and a Python Flask/PyTorch ML microservice |

### The 20 conditions

| Crop | Conditions detected |
| --- | --- |
| Cotton (7) | Bacterial Blight, Curl Virus, Healthy Leaf, Herbicide Growth Damage, Leaf Hopper Jassids, Leaf Redding, Leaf Variegation |
| Rice (8) | Bacterial Leaf Blight, Brown Spot, Healthy Rice Leaf, Leaf Blast, Leaf Scald, Narrow Brown Leaf Spot, Rice Hispa, Sheath Blight |
| Wheat (5) | BlackPoint, FusariumFootRot, HealthyLeaf, LeafBlight, WheatBlast |

## Architecture

```mermaid
flowchart LR
  Farmer([Farmer]) --> UI["React PWA<br/>client"]
  UI -->|"same-origin /api"| API["Express 5 API<br/>server"]
  UI --> Voice["Web Speech API<br/>ur-PK input + installed Urdu voice"]
  API --> Guide["shared/<br/>crop, disease, city data"]
  API --> Weather["Open-Meteo<br/>live weather"]
  API --> Mandi["Indicative mandi model"]
  API --> Assistant["Grounded intent + retrieval<br/>assistant"]
  API -->|"multipart image + crop"| ML["Flask ML service<br/>ml/"]
  API -->|"Urdu text for /api/tts"| ML
  ML --> Cotton["ViT_Cotton"]
  ML --> Rice["Rice leaf ViT"]
  ML --> Wheat["Rice-Wheat-Corn ViT<br/>wheat heads only"]
  ML --> TTS["MMS-TTS Urdu VITS"]
  ML --> HF[("Hugging Face<br/>model weights")]
```

**Request flow for a scan**

1. The client sends the leaf photo and crop to `POST /api/scan`.
2. Express validates the type/size, then forwards the image to the local ML service.
3. The ML service loads the crop's ViT checkpoint lazily, filters logits to that crop's labels, applies softmax and returns the top three predictions.
4. Express enriches the result with the bilingual guide entry and returns treatment, prevention, symptoms and the voice summary.
5. The browser shows the result, saves a compact scan thumbnail in local history and can read the Urdu advice aloud using an installed Urdu voice or the server voice.

Models are downloaded on first use (or ahead of time with `npm run warm:models`) and cached under `ml/.cache`. No training happens at runtime or in this repository.

## Pretrained models

| Crop | Checkpoint | Architecture | Labels used | Licence |
| --- | --- | --- | --- | --- |
| Cotton | [YaswanthReddy23/ViT_Cotton](https://huggingface.co/YaswanthReddy23/ViT_Cotton) | ViT-Base (`google/vit-base-patch16-224-in21k`) | 7 | Apache-2.0 |
| Rice | [cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft](https://huggingface.co/cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft) | ViT-Base | 8 | Apache-2.0 |
| Wheat | [Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS](https://huggingface.co/Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS) | ViT-Base multi-crop head | 5 wheat heads | MIT |

The wheat checkpoint also has rice and corn heads; the ML service filters those out and re-normalises the wheat probabilities.

**Urdu voice model**

| Purpose | Checkpoint | Architecture | Licence |
| --- | --- | --- | --- |
| Server-side Urdu speech synthesis | [facebook/mms-tts-urd-script_arabic](https://huggingface.co/facebook/mms-tts-urd-script_arabic) | VITS (MMS-TTS) | CC-BY-NC-4.0 |

The model is used only when the browser/device has no installed Urdu voice (or as an explicit voice button play). The CC-BY-NC-4.0 licence is **non-commercial**; if you need a commercial deployment, replace the TTS model, set `TTS_ENABLED=0` and rely on licensed/installed device voices, or obtain separate permission from Meta. See [`docs/SOURCES.md`](docs/SOURCES.md) for model, dataset, weather and font credits.

## Quick start

### Prerequisites

- Node.js **20.19+** and npm (tested with Node 26.13 and npm 11.20)
- Python **3.10+** with pip (tested with Python 3.15)
- Internet access for the first model download and for live weather
- A Chromium-based browser is recommended for Urdu speech input (Chrome or Edge); spoken Urdu output also works without an installed Urdu voice thanks to the server voice

### Install

```bash
# from this folder
npm install
```

Create a Python environment and install the ML dependencies:

**Windows (PowerShell)**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r ml/requirements.txt
```

**macOS / Linux**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r ml/requirements.txt
```

> If PowerShell blocks activation, run the ML service separately with `.venv\Scripts\python.exe ml\app.py` and use `npm run dev:server` and `npm run dev:client` in other terminals.

Download the three crop checkpoints and the Urdu voice model ahead of time (about **1.1 GB** total; the first run can take a few minutes):

```bash
npm run warm:models
```

### Run in development

Make sure the Python virtual environment is still active, then:

```bash
npm run dev
```

This starts three processes with logs labelled `ML`, `API` and `WEB`:

| Service | URL |
| --- | --- |
| React + Vite client | <http://localhost:5173> |
| Express API | <http://127.0.0.1:8787> |
| Python ML service | <http://127.0.0.1:8001> |

Open **<http://localhost:5173>**.

Vite proxies `/api` to the Express server during development. The Flask service is deliberately not exposed to the browser; only the Express API talks to it.

### Run a production build

```bash
npm run build
```

In one terminal, start the ML service (with the virtual environment active):

```bash
cd ml
python app.py
```

In another terminal, from the repository root:

```bash
npm start
```

Open **<http://localhost:8787>**. Express serves the built client, the API and the SPA fallback from one port; the ML service still runs separately on `8001`.

### First-run tips

- The first prediction for each crop downloads that model if `warm:models` was skipped. The request limit is 180 seconds by default.
- The first Urdu voice reply downloads the 145 MB MMS-TTS model if `warm:models` was skipped; later replies load from cache.
- To run the ML service without network access after warming it, set `HF_HUB_OFFLINE=1` in the environment before starting `ml/app.py`.
- Weather is live from Open-Meteo. If that service is unreachable, the API returns a **sample forecast** flagged `isFallback: true`; the UI shows a notice.

## Usage tour

### Crop Doctor

1. Choose **Cotton**, **Wheat** or **Rice**.
2. Take a photo, choose one from the gallery, drag a file onto the drop area, or use a labelled sample.
3. Press **Diagnose leaf**.
4. Review the condition, confidence, immediate actions, prevention steps, top matches and model attribution.
5. Press **Listen in Urdu** to hear the Urdu voice summary, or **Scan another leaf**.
6. Successful scans are saved automatically to local scan history (shown on **Home**).

Images larger than 10 MB or files that are not JPG/PNG/WEBP are rejected. The server keeps uploaded bytes in memory only for the request; scan history thumbnails live in the browser's `localStorage`.

### Mandi Board

- Choose Cotton, Wheat, Basmati Paddy or IRRI Paddy.
- Compare 10 markets; your selected district's market is always highlighted.
- The initial view shows the top five plus your local market when it sits outside the top five; **Show all 10 markets** expands the board.
- The summary cards show your local rate, the best rate and the board average, with 7-day sparklines.
- **All mandi figures are indicative demo data**, not official AMIS or market-committee prices. The board and API label them accordingly.

### Weather

- The top-bar district picker changes the weather for all pages.
- The hero card shows current conditions and four field facts.
- Farm alerts cover heat, expected rain, strong wind, thunderstorms and (in humid conditions) fungal disease risk.
- The **Spray window** card gives a simple good/caution/avoid recommendation.
- The 7-day forecast shows condition, rain probability and the day's temperature range.
- Weather data is sourced from Open-Meteo and cached server-side for 10 minutes.

### Kisan Assistant

- Type a question, choose a suggested prompt, or tap the microphone to speak in Urdu.
- **The assistant replies in the language you write in**, even if the surrounding interface is in English. An Urdu question gets an Urdu answer and is **spoken aloud automatically**; an English question gets an English answer.
- **Speak Urdu replies** is on by default and can be switched off for silent use. Every answer also has a speaker button to replay its Urdu audio.
- If the device has an installed Urdu browser voice, that voice is used instantly. If not (the common case on desktops), Kisan Dost generates Urdu audio on the server with MMS-TTS and plays it in the browser, so you hear full Urdu speech instead of a fallback voice reading only digits.
- Example questions: _"Will it rain today?"_, _"What is the cotton price in Multan?"_, _"Is today good for spraying?"_, _"میری کپاس کے پتے پیلے ہو رہے ہیں"_.
- Weather answers include the current condition or rain chance plus a practical spray recommendation, rather than only a list of numbers.
- Suggested actions on answers can open the Crop Doctor, the Mandi Board or Weather.
- Conversations are stored in local browser storage (last 30 messages) and can be cleared with **New chat**.
- This is a grounded retrieval/intent assistant, not a general-purpose LLM. It only answers from Kisan Dost's weather, mandi, crop guide and field-tip data.

### Crop Guide

The **Crop Guide** lists all 20 conditions with symptoms, treatment and prevention. Filter by crop and expand a card to read the guide.

### Language and voice

- Use the **EN / اردو** toggle in the top bar. The whole interface switches language and direction (LTR/RTL), and dates/numbers are formatted for the selected locale. The language of an assistant answer follows the language of the question, so Urdu and English users can share one device.
- Voice recognition requests Urdu (`ur-PK`) and depends on browser support: Chrome/Edge are best, and microphone access needs `localhost` or HTTPS. If speech recognition is unavailable, typing still works.
- Voice output no longer depends on an installed Urdu voice: Kisan Dost first uses an installed Urdu browser voice, then falls back to the server-side MMS-TTS voice (`POST /api/tts`, WAV audio). The server voice is CC-BY-NC-4.0 and can be disabled with `TTS_ENABLED=0`.
- Browser speech recognition may process audio with the browser vendor; Kisan Dost never receives or stores your microphone audio. Server-side TTS sends only the Urdu reply text to the local ML service.
- Automatic playback can be blocked by some mobile browsers if they consider it autoplay. If that happens, the app shows a notice and you can tap the speaker icon on the answer to play it.
- Server voice generation runs locally on CPU and can take a few seconds for a longer reply; a device with an installed Urdu voice responds immediately. A short sample is available here: [Urdu weather reply (WAV)](docs/audio/urdu-weather-sample.wav).

## Configuration

Copy [`server/.env.example`](server/.env.example) to `server/.env` if you need to change defaults.

| Variable | Default | Used by |
| --- | --- | --- |
| `PORT` | `8787` | API server |
| `ML_SERVICE_URL` | `http://127.0.0.1:8001` | API server |
| `ML_REQUEST_TIMEOUT_MS` | `180000` | API server → ML request timeout |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | API server CORS allow-list |
| `ML_HOST` | `127.0.0.1` | Flask ML service |
| `ML_PORT` | `8001` | Flask ML service |
| `ML_DEVICE` | `cpu` | Set to `cuda` to use a GPU when PyTorch has CUDA |
| `ML_WARMUP` | _(empty)_ | e.g. `all`, `cotton`, `rice`, `wheat` or `tts` to load models in a background thread on startup |
| `ML_LOW_CONFIDENCE` | `0.6` | Confidence below this (or a top-two margin below 0.08) sets the low-confidence flag |
| `TTS_ENABLED` | `1` | Set to `0` to disable the server-side MMS-TTS voice (browser Urdu voices still work) |
| `TTS_MODEL_ID` | `facebook/mms-tts-urd-script_arabic` | Urdu VITS checkpoint used by the server voice |
| `MAX_TTS_CHARS` | `1600` | Maximum characters accepted by the TTS endpoint |
| `HF_HOME` | `ml/.cache` | Hugging Face cache used for model weights |
| `HF_HUB_OFFLINE` | _(empty)_ | Set to `1` after warming models to avoid any Hugging Face network calls |

The Python service reads environment variables directly (it does not load a `.env` file). Set them in the shell or IDE run configuration.

## API reference

All browser-facing routes are under `/api`. JSON errors have the shape `{ "error": { "code": "...", "message": "..." } }`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API health and whether the ML service is online |
| `GET` | `/api/crops` | Crop metadata (name, season, image) |
| `GET` | `/api/cities` | Districts used by weather and mandi |
| `GET` | `/api/diseases?crop=cotton` | Bilingual condition guide; optional crop filter |
| `GET` | `/api/weather?cityId=multan` | Current weather, 7-day forecast, alerts, spray advice |
| `GET` | `/api/mandi/prices?crop=cotton&cityId=multan` | Market rows, local/best/average, insight; crop is `cotton`, `wheat`, `basmati` or `irri` |
| `GET` | `/api/mandi/overview?cityId=multan` | One summary row per mandi crop |
| `POST` | `/api/scan` | `multipart/form-data` with fields `crop` and `image` |
| `POST` | `/api/assistant/ask` | JSON `{ "message": "...", "cityId": "multan", "language": "en" }`; the reply includes `replyLanguage` (`en` or `ur`) detected from the question |
| `POST` | `/api/tts` | JSON `{ "text": "..." }` → WAV audio (`audio/wav`) spoken in Urdu; up to 1,600 characters |

Example scan request:

```bash
curl -X POST http://127.0.0.1:8787/api/scan \
  -F "crop=cotton" \
  -F "image=@client/public/samples/cotton-bacterial-blight.jpg"
```

The ML service exposes its own endpoints on port 8001: `GET /health`, `POST /predict` (multipart `image` + `crop`), `POST /tts` (JSON `{ "text": "..." }` → WAV), and `POST /warmup?crop=all`. The browser never calls port 8001 directly. See the health payload for the TTS model state and licence.

### Useful scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start ML, API and Vite concurrently |
| `npm run dev:ml` / `dev:server` / `dev:client` | Start one service |
| `npm run build` | Build server and client |
| `npm start` | Serve the production build from Express on port 8787 |
| `npm run check` | Type-check server and client |
| `npm run setup:ml` | `pip install -r ml/requirements.txt` |
| `npm run warm:models` | Download and load the three crop models and the Urdu voice model |
| `npm run smoke` | Run the end-to-end API + model smoke test (services must be running) |
| `python tools/generate_icons.py` | Regenerate the PWA icons and app icons |

## Project structure

```text
kisan-dost/
├─ client/                     # React 19 + TypeScript + Vite PWA
│  ├─ public/                  # manifest, icons, service worker, samples, crop photos
│  └─ src/
│     ├─ pages/                # Home, Crop Doctor, Mandi, Weather, Assistant, Crop Guide
│     ├─ components/           # shell, icons, sparkline, confidence ring
│     ├─ AppContext.tsx        # language, district, scan history
│     ├─ useVoice.ts           # Urdu speech recognition + synthesis hooks
│     ├─ i18n.ts               # English and Urdu copy
│     ├─ api.ts                # typed API client
│     └─ styles.css            # responsive design system
├─ server/                     # Express 5 + TypeScript API
│  └─ src/
│     ├─ services/             # weather, mandi, assistant, ML proxy
│     ├─ routes.ts             # /api routes
│     └─ app.ts
├─ ml/                         # Flask + PyTorch + Transformers ML service
│  ├─ app.py                   # lazy model loading, prediction and TTS routes
│  ├─ tts.py                   # MMS-TTS Urdu voice synthesis (WAV output)
│  ├─ warm_models.py           # pre-download / pre-load models
│  ├─ requirements.txt
│  └─ test_images/             # manual evaluation photos
├─ shared/                     # source-of-truth JSON: diseases, crops, cities
├─ tools/                      # smoke test, icon generator
├─ docs/                       # screenshots, an Urdu voice sample and source credits
├─ package.json                # npm workspaces + orchestration scripts
└─ README.md
```

## Testing and verification

```bash
npm run check      # TypeScript checks for client and server
npm run smoke      # requires API + ML services; verifies weather, mandi, assistant, TTS and all three crop models
```

The smoke test checks:

- API health and ML connectivity,
- live/sample weather and the 10-market mandi board,
- grounded English and Urdu assistant answers, including reply-language detection and the selected district,
- a general weather question returning the current condition (not just a rain number) and a practical spray recommendation,
- Urdu WAV speech synthesis,
- cotton, rice and wheat sample scans with expected predictions.

The UI was also checked in Chrome at widths from 320 px to 1440 px for horizontal overflow, mobile composer/navigation overlap and the assistant/hero layout. The Urdu question → Urdu answer → automatic server voice flow was exercised with a browser that had no Urdu voice installed.

## Responsible use and current limits

- **Screening, not a guaranteed diagnosis.** The models were trained on public datasets; field photos, lighting, background and new diseases can reduce reliability. Low-confidence results are flagged and the guide recommends local confirmation.
- **Crop coverage is deliberately limited** to cotton, wheat and rice. Other crops will be misclassified.
- **Advice is general.** It avoids pesticide dosing and refers severe outbreaks to local agriculture officers. Always follow product labels and local regulations.
- **Mandi rates are synthetic/indicative** and must not be used as official prices.
- **Weather fallback is marked.** An unavailable Open-Meteo response shows a sample forecast, not a claim of live data.
- **The assistant is a domain retrieval assistant**, not a large language model, and cannot handle topics outside its data.
- **No accounts or server-side persistence.** Scan history and chat live in browser storage. This is a local/demo architecture; a production deployment needs authentication, rate limiting, TLS, a database, model monitoring and an official mandi feed.
- **Model downloads** require a one-time internet connection and roughly 1.1 GB of disk cache under `ml/.cache`.
- **The server-side Urdu voice is CC-BY-NC-4.0 (non-commercial).** It can be disabled with `TTS_ENABLED=0`; the app then uses installed/device Urdu voices. For commercial use, replace or license the TTS model.
- **Generated speech is synthetic.** It can mispronounce local names, numbers or dialect words; always rely on the written answer for prices and safety-critical advice.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `ML_UNAVAILABLE` / "Crop Doctor service is not running" | Start the ML service. Check <http://127.0.0.1:8001/health> and `ML_SERVICE_URL`. |
| First scan is slow or times out | Run `npm run warm:models`; the first run downloads weights. `ML_REQUEST_TIMEOUT_MS` can be raised. |
| `IMAGE_NOT_READABLE` | Use a clear JPG, PNG or WEBP. Very large/corrupt images are rejected. |
| Scan endpoint returns 503 from ML | The model download failed or there is no network. Check the ML console and run `npm run warm:models` again. |
| Microphone button shows an "unsupported" note | Use Chrome/Edge on `localhost` or HTTPS and allow microphone permission. |
| No audible Urdu reply | Check the browser console and `POST /api/tts`; the first TTS call may be downloading the 145 MB voice model. The Urdu text is always visible. If autoplay was blocked, tap the speaker icon on the answer. Use `TTS_ENABLED=0` only if you want browser/device voices instead. |
| `TTS_UNAVAILABLE` or voice preparing for a long time | Start the ML service and run `npm run warm:models`. Check <http://127.0.0.1:8001/health> for `tts.loaded`. |
| Weather card shows a sample-data notice | Open-Meteo could not be reached; press refresh. Other features are unaffected. |
| `npm run dev` fails with a Python error | Start the Python environment as described above; `dev` expects `python` to have Flask, torch and transformers installed. |
| Client dev server cannot reach the API | Check that Express is on port 8787 and that the Vite proxy target matches it. |

## Credits

Model, dataset, TTS, weather and font sources are listed in [`docs/SOURCES.md`](docs/SOURCES.md). The leaf mark, app icons, UI and crop guidance were created for this project.

## Licence

No project-level licence has been declared yet. Add one that is compatible with the third-party model and dataset terms before redistribution. The Urdu voice model (`facebook/mms-tts-urd-script_arabic`) is CC-BY-NC-4.0, which restricts commercial use. Kisan Dost is not affiliated with Hugging Face, Meta, the model authors, Project-AgML, Open-Meteo or the dataset authors.
