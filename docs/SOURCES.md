# Sources, models and credits

Kisan Dost is built around publicly available, pretrained image-classification and speech checkpoints and open data services. This page lists where each piece comes from and what its terms are.

## Pretrained models

| Crop | Hugging Face checkpoint | Architecture / base | Labels used | Checkpoint licence |
| --- | --- | --- | --- | --- |
| Cotton | [YaswanthReddy23/ViT_Cotton](https://huggingface.co/YaswanthReddy23/ViT_Cotton) | ViT-Base, fine-tuned from `google/vit-base-patch16-224-in21k` | 7 | Apache-2.0 |
| Rice | [cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft](https://huggingface.co/cvmil/vit-base-patch16-224_rice-leaf-disease-augmented_fft) | ViT-Base, fine-tuned from `google/vit-base-patch16-224` | 8 | Apache-2.0 |
| Wheat | [Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS](https://huggingface.co/Hhsjsnns/Rice-Wheat-Corn-DiseaseCLS) | ViT-Base, multi-crop head | 5 wheat labels out of 13 heads | MIT |

The wheat checkpoint also has rice and corn heads. Kisan Dost keeps only the five wheat labels (`BlackPoint`, `FusariumFootRot`, `HealthyLeaf`, `LeafBlight`, `WheatBlast`) and re-normalises the probabilities over those heads. The rice and cotton models are used with their full label sets.

Model cards are the authoritative source for each checkpoint's intended use, training data and reported metrics. The numbers reported on a model card are not a guarantee of accuracy on a farmer's field.

### Urdu speech model

| Purpose | Checkpoint | Architecture | Licence |
| --- | --- | --- | --- |
| Server-side Urdu text-to-speech | [facebook/mms-tts-urd-script_arabic](https://huggingface.co/facebook/mms-tts-urd-script_arabic) | VITS (MMS-TTS), 36M parameters, 16 kHz | **CC-BY-NC-4.0** |

- The model is from Meta's [Massively Multilingual Speech (MMS) project](https://arxiv.org/abs/2305.13516). It was chosen because it runs locally, needs no paid API key and works well for Urdu in Arabic script.
- **CC-BY-NC-4.0 is a non-commercial licence.** If Kisan Dost is deployed commercially, disable this server voice with `TTS_ENABLED=0` (the app then uses an installed or device Urdu voice) or replace it with a model whose licence permits your use.
- Output is synthetic speech. It may mispronounce local place names, numbers or dialect words; the written answer remains the source of truth.
- The browser first tries an installed Urdu voice. The MMS-TTS model is used only when the browser/device has no such voice or when no browser voice can be used.
- The demo file `docs/audio/urdu-weather-sample.wav` was generated with this model for demonstration, under the same CC-BY-NC-4.0 terms.

## Datasets used for sample photos

The "Try a sample" buttons and the crop cards ship three small demo photos. They are real, labelled research images, not generated images.

- **Cotton — Bacterial Blight.** Project-AgML, [Cotton Leaf Disease Classification Bangladesh 2](https://huggingface.co/datasets/Project-AgML/cotton_leaf_disease_classification_bangladesh_2), Bacterial Blight split. Licence: CC-BY-4.0.
- **Rice — Leaf Blast.** Project-AgML, [Rice Leaf Disease Classification](https://huggingface.co/datasets/Project-AgML/rice_leaf_disease_classification), Leaf_Blast split. The dataset card does not currently list an explicit licence; check the dataset page before redistributing beyond a demo. The image is included here only as a sample so the demo can be tried without a photo.
- **Wheat — Leaf Blight.** Aamer Khan and Taha Shaikh, [Leaf Disease Dataset for Smart Agriculture Applications](https://doi.org/10.5281/zenodo.19465596), Zenodo record 19465596, CC-BY-4.0. The sample was taken from the authors' [Leaf-Disease-Detection repository](https://github.com/Aamer-Gituser/Leaf-Disease-Detection).

The crop-guide imagery uses the same three photos for visual consistency.

## Weather data

- [Open-Meteo](https://open-meteo.com/) forecast API: current conditions and seven-day forecasts for the selected city.
- Data is requested server-side and cached for 10 minutes. When Open-Meteo cannot be reached, the server returns a clearly marked `sample-fallback` forecast so the UI can still demonstrate the flow.
- Review Open-Meteo's terms before deploying commercially.

## Mandi prices

The mandi board is an **indicative price model** written for this project. It is seeded by date, crop and market and is not a live feed from AMIS, a market committee or any exchange. The interface labels these rates as indicative and displays a disclaimer. Replace `server/src/services/mandi.ts` with an official or licensed data source before using the board for real selling decisions.

## Crop guidance

The 20 disease/condition entries live in `shared/diseases-*.json` (English and Urdu) and were written for this project using general integrated pest-management and extension guidance. They are intentionally conservative and refer serious cases to local agriculture officers and product labels. A qualified agronomist should review the content before a public launch.

## AI assistant

The assistant in `server/src/services/assistant.ts` is a domain assistant, not a general-purpose language model. It detects intent and location/crop names, then retrieves grounded answers from the same weather, mandi, disease guide and field-tip data. It returns both English and Urdu text. No third-party LLM API key is required.

## Voice

Voice input uses the browser's Web Speech API:

- Speech recognition: `SpeechRecognition` / `webkitSpeechRecognition`, requested with `ur-PK`.

Voice output has two layers:

1. If the browser/device has an installed Urdu voice, `SpeechSynthesisUtterance` speaks the reply locally with `ur-PK`.
2. Otherwise, the browser sends the Urdu text to `POST /api/tts`; the Express server forwards it to the local ML service, which synthesises WAV audio with `facebook/mms-tts-urd-script_arabic` and returns it for playback.

Whether microphone access is available depends on the browser and operating system. Audio captured by the browser's recognition service may be processed by that browser's provider; Kisan Dost does not receive or store microphone audio. Server-side TTS only receives the Urdu reply text, not the user's voice.

## Fonts and icons

- [Manrope](https://fonts.google.com/specimen/Manrope) and [Outfit](https://fonts.google.com/specimen/Outfit) — SIL Open Font License, bundled through Fontsource.
- [Noto Naskh Arabic](https://fonts.google.com/noto/specimen/Noto+Naskh+Arabic) and [Noto Nastaliq Urdu](https://fonts.google.com/noto/specimen/Noto+Nastaliq+Urdu) — SIL Open Font License, bundled through Fontsource.
- [Lucide](https://lucide.dev/) icons — ISC License.
- The Kisan Dost leaf mark and app icons are original artwork generated for this project (`tools/generate_icons.py`).

## Project licence

This repository does not declare a project-level licence. Add one that is compatible with the model and dataset terms above before redistributing the project. In particular, the Urdu voice model is CC-BY-NC-4.0 (non-commercial), and the rice sample dataset does not list an explicit licence on its card. Kisan Dost is not affiliated with Hugging Face, Meta, the model authors, Project-AgML, Open-Meteo or the dataset authors.
