"""Download and load the crop models and the Urdu voice model ahead of a demo.

Usage:
    python warm_models.py            # all crop models + Urdu TTS
    python warm_models.py cotton     # one crop
    python warm_models.py tts        # Urdu voice only
"""

from __future__ import annotations

import sys

from app import MODELS, TTS_ENABLED, load_model, load_tts, _device


def main() -> int:
    requested = sys.argv[1].lower() if len(sys.argv) > 1 else "all"
    available = list(MODELS) + (["tts"] if TTS_ENABLED else [])
    targets = available if requested == "all" else [requested]
    if any(target not in available for target in targets):
        print("Crop must be one of: cotton, rice, wheat, tts, all")
        return 2

    failed = False
    for target in targets:
        try:
            if target == "tts":
                entry = load_tts(_device())
                print(f"[warm] tts ready in {entry.load_seconds}s ({entry.sampling_rate} Hz)")
            else:
                entry = load_model(target)
                print(f"[warm] {target} ready in {entry['load_seconds']}s")
        except Exception as error:
            failed = True
            print(f"[warm] {target} failed: {error}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
