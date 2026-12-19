"""Urdu speech synthesis using Meta's MMS-TTS VITS checkpoint.

This provides a server-side Urdu voice so replies can be spoken on devices
that do not have an Urdu voice installed in the browser or operating system.

Model: facebook/mms-tts-urd-script_arabic (CC-BY-NC-4.0)
"""

from __future__ import annotations

import io
import logging
import os
import re
import threading
import time
import wave
from typing import Any

import torch
from transformers import AutoTokenizer, VitsModel

logger = logging.getLogger("kisan-dost-ml")

TTS_MODEL_ID = os.environ.get("TTS_MODEL_ID", "facebook/mms-tts-urd-script_arabic")
MAX_TTS_CHARS = int(os.environ.get("MAX_TTS_CHARS", "1600"))
CHUNK_CHARS = int(os.environ.get("TTS_CHUNK_CHARS", "220"))


class UrduTts:
    def __init__(self, device: str) -> None:
        self.device = device
        self.model: VitsModel | None = None
        self.tokenizer: Any = None
        self.sampling_rate = 16_000
        self.load_seconds: float | None = None
        self._load_lock = threading.Lock()
        self._infer_lock = threading.Lock()

    @property
    def loaded(self) -> bool:
        return self.model is not None

    def load(self) -> None:
        if self.model is not None:
            return
        with self._load_lock:
            if self.model is not None:
                return
            started = time.perf_counter()
            logger.info("Loading Urdu TTS model %s ...", TTS_MODEL_ID)
            try:
                tokenizer = AutoTokenizer.from_pretrained(TTS_MODEL_ID)
                model = VitsModel.from_pretrained(TTS_MODEL_ID, use_safetensors=True)
            except Exception as error:
                logger.exception("Could not load the Urdu TTS model")
                raise RuntimeError(
                    "Could not load the Urdu voice model. Check the internet connection once so it can be "
                    "downloaded, or run 'npm run warm:models'."
                ) from error

            model.to(self.device)
            model.eval()
            self.tokenizer = tokenizer
            self.model = model
            self.sampling_rate = int(model.config.sampling_rate)
            self.load_seconds = round(time.perf_counter() - started, 2)
            logger.info(
                "Loaded Urdu TTS in %.1fs (sample rate %s Hz)",
                self.load_seconds,
                self.sampling_rate,
            )

    @staticmethod
    def prepare_text(text: str) -> str:
        """Turn assistant text into clean speakable Urdu."""
        text = text.strip()
        if not text:
            return ""
        text = re.sub(r"[*_`#>|]", " ", text)
        text = re.sub(r"[\r\n\t]+", " ", text)
        text = text.replace("%", " فیصد ")
        text = text.replace("°C", " ڈگری ")
        text = text.replace("°", " ڈگری ")
        # Keep letters (Urdu/Latin), digits and the punctuation that VITS knows.
        cleaned = []
        for char in text:
            if char.isalnum() or char.isspace() or char in "۔؟!.,;:()-–—+":
                cleaned.append(char)
        text = "".join(cleaned)
        return re.sub(r"\s+", " ", text).strip()

    @staticmethod
    def split_text(text: str, max_chars: int = CHUNK_CHARS) -> list[str]:
        if len(text) <= max_chars:
            return [text] if text else []

        # Split on sentence boundaries, then pack sentences into chunks.
        sentences = [part.strip() for part in re.split(r"(?<=[۔؟!.])\s+", text) if part.strip()]
        pieces: list[str] = []
        for sentence in sentences:
            while len(sentence) > max_chars:
                cut = sentence.rfind(" ", 0, max_chars)
                if cut < max_chars // 2:
                    cut = max_chars
                pieces.append(sentence[:cut].strip())
                sentence = sentence[cut:].strip()
            if sentence:
                pieces.append(sentence)

        chunks: list[str] = []
        current = ""
        for piece in pieces:
            if not current:
                current = piece
            elif len(current) + 1 + len(piece) <= max_chars:
                current = f"{current} {piece}"
            else:
                chunks.append(current)
                current = piece
        if current:
            chunks.append(current)
        return chunks

    def synthesize(self, text: str) -> tuple[bytes, int]:
        prepared = self.prepare_text(text)
        if not prepared:
            raise ValueError("No speakable Urdu text was provided.")
        if len(prepared) > MAX_TTS_CHARS:
            raise ValueError(f"Text is too long for speech synthesis (limit {MAX_TTS_CHARS} characters).")

        self.load()
        assert self.model is not None and self.tokenizer is not None

        chunks = self.split_text(prepared)
        started = time.perf_counter()
        pieces: list[torch.Tensor] = []
        with self._infer_lock, torch.inference_mode():
            for index, chunk in enumerate(chunks):
                inputs = self.tokenizer(chunk, return_tensors="pt")
                if self.device == "cuda":
                    inputs = {key: value.to("cuda") for key, value in inputs.items()}
                waveform = self.model(**inputs).waveform.detach().float().cpu().reshape(-1)
                pieces.append(waveform)
                if index < len(chunks) - 1:
                    pieces.append(torch.zeros(int(self.sampling_rate * 0.16)))

        full = torch.cat(pieces).clamp(-1.0, 1.0) if pieces else torch.zeros(0)
        pcm = (full * 32767.0).round().to(torch.int16).numpy().tobytes()
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as handle:
            handle.setnchannels(1)
            handle.setsampwidth(2)
            handle.setframerate(self.sampling_rate)
            handle.writeframes(pcm)
        elapsed = time.perf_counter() - started
        duration = full.numel() / self.sampling_rate if self.sampling_rate else 0
        logger.info(
            "Synthesised %.1fs of Urdu audio in %.2fs (%d chunks, %d characters)",
            duration,
            elapsed,
            len(chunks),
            len(prepared),
        )
        return buffer.getvalue(), self.sampling_rate


_tts: UrduTts | None = None


def get_tts(device: str) -> UrduTts:
    global _tts
    if _tts is None:
        _tts = UrduTts(device)
    return _tts


def load_tts(device: str) -> UrduTts:
    engine = get_tts(device)
    engine.load()
    return engine
