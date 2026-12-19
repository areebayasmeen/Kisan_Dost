"""Kisan Dost crop doctor microservice.

Runs three fine-tuned Vision Transformer image classifiers from Hugging Face:
  * cotton  -> YaswanthReddy23/ViT_Cotton
  * rice    -> cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft
  * wheat   -> Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS (wheat labels only)

It also serves an Urdu text-to-speech voice using Meta's MMS-TTS VITS model
(facebook/mms-tts-urd-script_arabic, CC-BY-NC-4.0).

The public Node API calls this service. Models are loaded lazily on the first
request so the process starts quickly; weights are cached locally in ml/.cache.
"""

from __future__ import annotations

import io
import json
import logging
import os
import platform
import re
import threading
import time
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
SHARED_DIR = PROJECT_ROOT / "shared"

# These must be set before importing huggingface_hub / transformers.
os.environ.setdefault("HF_HOME", str(BASE_DIR / ".cache"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import torch  # noqa: E402
from flask import Flask, Response, jsonify, request  # noqa: E402
from PIL import Image, ImageOps, UnidentifiedImageError  # noqa: E402
from transformers import AutoImageProcessor, AutoModelForImageClassification  # noqa: E402

from tts import MAX_TTS_CHARS, TTS_MODEL_ID, get_tts, load_tts  # noqa: E402

logging.basicConfig(level=logging.INFO, format="[ml] %(levelname)s %(message)s")
logger = logging.getLogger("kisan-dost-ml")

MODELS: dict[str, dict[str, Any]] = {
    "cotton": {
        "repo": "YaswanthReddy23/ViT_Cotton",
        "name": "ViT_Cotton (ViT-Base)",
        "architecture": "Vision Transformer (ViT-Base, 224px)",
        "url": "https://huggingface.co/YaswanthReddy23/ViT_Cotton",
    },
    "rice": {
        "repo": "cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft",
        "name": "Rice leaf ViT (ViT-Base)",
        "architecture": "Vision Transformer (ViT-Base, 224px)",
        "url": "https://huggingface.co/cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft",
    },
    "wheat": {
        "repo": "Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS",
        "name": "Rice-Wheat-Corn ViT (wheat head)",
        "architecture": "Vision Transformer (ViT-Base, 224px)",
        "url": "https://huggingface.co/Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS",
    },
}

MODEL_DEVICE = os.environ.get("ML_DEVICE", "cpu")
LOW_CONFIDENCE_THRESHOLD = float(os.environ.get("ML_LOW_CONFIDENCE", "0.6"))
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
TTS_ENABLED = os.environ.get("TTS_ENABLED", "1").strip().lower() not in {"0", "false", "no", "off"}

try:
    Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
except Exception:  # pragma: no cover - Pillow versions differ
    pass

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES + 1024 * 1024

_load_lock = threading.Lock()
_loaded: dict[str, dict[str, Any]] = {}


def load_diseases() -> list[dict[str, Any]]:
    diseases: list[dict[str, Any]] = []
    for filename in ("diseases.json", "diseases-rice.json", "diseases-wheat.json"):
        path = SHARED_DIR / filename
        with path.open("r", encoding="utf-8") as handle:
            diseases.extend(json.load(handle)["diseases"])
    return diseases


DISEASES = load_diseases()
DISEASE_BY_CROP_LABEL = {(item["crop"], item["label"]): item for item in DISEASES}
CROP_LABELS = {
    crop: [item["label"] for item in DISEASES if item["crop"] == crop]
    for crop in MODELS
}


def model_display(crop: str) -> dict[str, str]:
    registry = MODELS[crop]
    return {
        "repo": registry["repo"],
        "name": registry["name"],
        "architecture": registry["architecture"],
        "source": "Hugging Face",
        "url": registry["url"],
    }


def _device() -> str:
    if MODEL_DEVICE == "cuda" and torch.cuda.is_available():
        return "cuda"
    return "cpu"


def load_model(crop: str) -> dict[str, Any]:
    """Load and cache the crop model. Raises if weights cannot be obtained."""
    if crop not in MODELS:
        raise ValueError(f"Unsupported crop: {crop}")
    cached = _loaded.get(crop)
    if cached is not None:
        return cached

    with _load_lock:
        cached = _loaded.get(crop)
        if cached is not None:
            return cached

        registry = MODELS[crop]
        start = time.perf_counter()
        logger.info("Loading %s from %s ...", crop, registry["repo"])
        try:
            processor = AutoImageProcessor.from_pretrained(registry["repo"])
            model = AutoModelForImageClassification.from_pretrained(
                registry["repo"],
                use_safetensors=True,
            )
        except Exception as error:  # network / cache / model errors
            logger.exception("Could not load model for %s", crop)
            raise RuntimeError(
                f"Could not load the {crop} model. Check your internet connection once so it can be "
                f"downloaded, or run 'npm run warm:models'."
            ) from error

        model.to(_device())
        model.eval()

        id2label = {int(key): str(value) for key, value in model.config.id2label.items()}
        label_to_index = {label: index for index, label in id2label.items()}
        # Use the shared crop guide as the source of truth for accepted labels.
        # Extra heads from the multi-crop wheat checkpoint are filtered out.
        accepted = [label for label in CROP_LABELS[crop] if label in label_to_index]
        missing = [label for label in CROP_LABELS[crop] if label not in label_to_index]
        if missing:
            logger.warning("%s model is missing expected labels: %s", crop, ", ".join(missing))
        if not accepted:
            raise RuntimeError(f"No expected labels found in the {crop} model head.")

        entry = {
            "model": model,
            "processor": processor,
            "id2label": id2label,
            "label_to_index": label_to_index,
            "accepted": accepted,
            "infer_lock": threading.Lock(),
            "load_seconds": round(time.perf_counter() - start, 2),
        }
        _loaded[crop] = entry
        logger.info(
            "Loaded %s in %.1fs with %d accepted labels",
            crop,
            entry["load_seconds"],
            len(accepted),
        )
        return entry


def _image_from_upload(file_storage: Any) -> Image.Image:
    raw = file_storage.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise ValueError("Image is larger than 10 MB.")
    try:
        with Image.open(io.BytesIO(raw)) as opened:
            image = ImageOps.exif_transpose(opened).convert("RGB")
            # Force decoding here so truncated files fail predictably.
            image.load()
            return image
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise ValueError("The uploaded file could not be read as an image.") from error


def _predict(crop: str, image: Image.Image) -> dict[str, Any]:
    entry = load_model(crop)
    started = time.perf_counter()
    with entry["infer_lock"], torch.inference_mode():
        inputs = entry["processor"](images=image, return_tensors="pt")
        if _device() == "cuda":
            inputs = {key: value.to("cuda") for key, value in inputs.items()}
        outputs = entry["model"](**inputs)
        logits = outputs.logits[0].detach().float().cpu()

    # Restrict to labels that belong to this crop. The wheat checkpoint also has
    # rice and corn heads, so filtering keeps the output meaningful.
    accepted = entry["accepted"]
    indices = torch.tensor([entry["label_to_index"][label] for label in accepted], dtype=torch.long)
    accepted_probs = torch.softmax(logits[indices], dim=0)
    count = min(3, len(accepted))
    top_values, top_positions = torch.topk(accepted_probs, k=count)

    top_predictions: list[dict[str, Any]] = []
    for value, position in zip(top_values.tolist(), top_positions.tolist()):
        label = accepted[position]
        disease = DISEASE_BY_CROP_LABEL.get((crop, label))
        if disease is None:
            continue
        top_predictions.append(
            {
                "diseaseId": disease["id"],
                "label": label,
                "confidence": round(float(value), 4),
            }
        )

    if not top_predictions:
        raise RuntimeError("The model did not produce a label from the crop guide.")

    best = top_predictions[0]
    confidence = best["confidence"]
    second = top_predictions[1]["confidence"] if len(top_predictions) > 1 else 0.0
    low_confidence = confidence < LOW_CONFIDENCE_THRESHOLD or (confidence - second) < 0.08
    inference_ms = round((time.perf_counter() - started) * 1000)

    return {
        "ok": True,
        "crop": crop,
        "diseaseId": best["diseaseId"],
        "label": best["label"],
        "confidence": confidence,
        "lowConfidence": bool(low_confidence),
        "topPredictions": top_predictions,
        "model": model_display(crop),
        "inferenceMs": inference_ms,
    }


@app.get("/")
def index() -> Any:
    return jsonify(
        {
            "service": "kisan-dost-ml",
            "status": "ok",
            "docs": "POST /predict with multipart image + crop; POST /tts with JSON {text} for Urdu audio.",
            "crops": list(MODELS.keys()),
            "tts": TTS_ENABLED,
        }
    )


@app.get("/health")
def health() -> Any:
    return jsonify(
        {
            "status": "ok",
            "service": "kisan-dost-ml",
            "platform": platform.platform(),
            "device": _device(),
            "torch": torch.__version__,
            "models": {
                crop: {
                    "repo": registry["repo"],
                    "url": registry["url"],
                    "loaded": crop in _loaded,
                    "labels": CROP_LABELS[crop],
                    "loadSeconds": _loaded.get(crop, {}).get("load_seconds"),
                }
                for crop, registry in MODELS.items()
            },
            "tts": {
                "enabled": TTS_ENABLED,
                "repo": TTS_MODEL_ID,
                "loaded": get_tts(_device()).loaded if TTS_ENABLED else False,
                "license": "CC-BY-NC-4.0",
            },
        }
    )


@app.post("/predict")
def predict() -> Any:
    crop = (request.form.get("crop") or "").strip().lower()
    if crop not in MODELS:
        return jsonify({"ok": False, "error": "crop must be one of: cotton, rice, wheat."}), 400
    if "image" not in request.files:
        return jsonify({"ok": False, "error": "An image file is required in the 'image' field."}), 400

    file_storage = request.files["image"]
    try:
        image = _image_from_upload(file_storage)
    except ValueError as error:
        return jsonify({"ok": False, "error": str(error)}), 400

    try:
        prediction = _predict(crop, image)
    except RuntimeError as error:
        logger.error("Prediction failed: %s", error)
        return jsonify({"ok": False, "error": str(error)}), 503
    except Exception as error:  # pragma: no cover - defensive boundary
        logger.exception("Unexpected prediction error")
        return jsonify({"ok": False, "error": f"Unexpected inference error: {type(error).__name__}"}), 500
    return jsonify(prediction)


@app.post("/tts")
def tts() -> Any:
    """Synthesise Urdu speech for the assistant and scan advice."""
    if not TTS_ENABLED:
        return jsonify({"ok": False, "error": "Urdu speech synthesis is disabled on this server."}), 503

    payload = request.get_json(silent=True) or {}
    text = payload.get("text") if isinstance(payload, dict) else None
    if not isinstance(text, str):
        text = request.form.get("text") or ""
    text = text.strip()
    if not text:
        return jsonify({"ok": False, "error": "The 'text' field is required."}), 400
    if not re.search(r"[\u0600-\u06FF]", text):
        return jsonify({"ok": False, "error": "The Urdu voice needs text written in Urdu script."}), 400
    if len(text) > MAX_TTS_CHARS:
        return jsonify({"ok": False, "error": f"Text is too long for voice synthesis (limit {MAX_TTS_CHARS} characters)."}), 400

    try:
        audio, sample_rate = get_tts(_device()).synthesize(text)
    except ValueError as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    except RuntimeError as error:
        logger.error("Urdu TTS failed: %s", error)
        return jsonify({"ok": False, "error": str(error)}), 503
    except Exception as error:  # pragma: no cover - defensive boundary
        logger.exception("Unexpected Urdu TTS error")
        return jsonify({"ok": False, "error": f"Unexpected speech synthesis error: {type(error).__name__}"}), 500

    response = Response(audio, mimetype="audio/wav")
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Sample-Rate"] = str(sample_rate)
    return response


@app.post("/warmup")
def warmup() -> Any:
    """Optional helper to pre-download and load one or all models."""
    requested = (request.args.get("crop") or "all").strip().lower()
    available = list(MODELS) + (["tts"] if TTS_ENABLED else [])
    targets = available if requested == "all" else [requested]
    if any(target not in available for target in targets):
        return jsonify({"ok": False, "error": "crop must be cotton, rice, wheat, tts or all."}), 400
    loaded = []
    errors: dict[str, str] = {}
    for target in targets:
        try:
            if target == "tts":
                engine = load_tts(_device())
                loaded.append({"crop": "tts", "loadSeconds": engine.load_seconds})
            else:
                entry = load_model(target)
                loaded.append({"crop": target, "loadSeconds": entry["load_seconds"]})
        except Exception as error:
            errors[target] = str(error)
    status = 200 if not errors else 503
    return jsonify({"ok": not errors, "loaded": loaded, "errors": errors}), status


@app.errorhandler(413)
def too_large(_error: Any) -> Any:
    return jsonify({"ok": False, "error": "Image is larger than 10 MB."}), 413


if __name__ == "__main__":
    host = os.environ.get("ML_HOST", "127.0.0.1")
    port = int(os.environ.get("ML_PORT", "8001"))
    warmup_requested = os.environ.get("ML_WARMUP", "").strip().lower()
    if warmup_requested:
        def _warm() -> None:
            available = list(MODELS) + (["tts"] if TTS_ENABLED else [])
            targets = available if warmup_requested == "all" else [warmup_requested]
            for target in targets:
                if target == "tts":
                    try:
                        load_tts(_device())
                    except Exception:  # logged inside load_tts
                        pass
                elif target in MODELS:
                    try:
                        load_model(target)
                    except Exception:  # logged inside load_model
                        pass
        threading.Thread(target=_warm, daemon=True, name="model-warmup").start()
    logger.info("Starting Kisan Dost ML service on http://%s:%s", host, port)
    app.run(host=host, port=port, threaded=True, debug=False, use_reloader=False)
