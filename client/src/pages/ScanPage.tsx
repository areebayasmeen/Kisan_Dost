import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  Check,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  ImagePlus,
  Info,
  Leaf,
  Loader2,
  RefreshCw,
  ScanLine,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { ApiClientError, api } from '../api';
import { ConfidenceRing } from '../components/ConfidenceRing';
import { CropIcon } from '../components/CropIcon';
import { makeThumbnail } from '../hooks';
import { copy, getErrorCopy, type Copy } from '../i18n';
import { cropVisuals } from '../cropVisuals';
import { useUrduSpeech } from '../useVoice';
import type { CropId } from '../types';

const CROP_OPTIONS: CropId[] = ['cotton', 'wheat', 'rice'];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const SAMPLES: { crop: CropId; src: string; labelKey: 'sampleCotton' | 'sampleRice' | 'sampleWheat' }[] = [
  { crop: 'cotton', src: '/samples/cotton-bacterial-blight.jpg', labelKey: 'sampleCotton' },
  { crop: 'rice', src: '/samples/rice-leaf-blast.jpg', labelKey: 'sampleRice' },
  { crop: 'wheat', src: '/samples/wheat-leaf-blight.jpg', labelKey: 'sampleWheat' },
];

function isCropId(value: string | null): value is CropId {
  return value === 'cotton' || value === 'wheat' || value === 'rice';
}

function isSupportedImage(file: File): boolean {
  if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return true;
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  return ['jpg', 'jpeg', 'png', 'webp'].includes(extension);
}

function localErrorCopy(code: string, current: Copy): string {
  return getErrorCopy(current, code);
}

export function ScanPage() {
  const { language, addScan } = useApp();
  const c = copy[language];
  const [searchParams] = useSearchParams();
  const initialCrop = isCropId(searchParams.get('crop')) ? (searchParams.get('crop') as CropId) : 'cotton';
  const [crop, setCrop] = useState<CropId>(initialCrop);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressIndex, setProgressIndex] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.scan>>['scan'] | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const speech = useUrduSpeech();

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const cropParam = searchParams.get('crop');
  useEffect(() => {
    if (isCropId(cropParam)) {
      setCrop(cropParam);
      setResult(null);
      setSaved(false);
    }
  }, [cropParam]);

  useEffect(() => {
    if (!analyzing) {
      setProgressIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setProgressIndex((index) => (index + 1) % c.scan.progress.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [analyzing, c.scan.progress.length]);

  useEffect(() => {
    if (!result || !resultRef.current) return;
    if (window.matchMedia('(max-width: 980px)').matches) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
  }, [result]);

  const acceptFile = useCallback((nextFile: File | null | undefined) => {
    if (!nextFile) return;
    if (!isSupportedImage(nextFile)) {
      setErrorCode('UNSUPPORTED_MEDIA_TYPE');
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setErrorCode('FILE_TOO_LARGE');
      return;
    }
    speech.stop();
    setErrorCode(null);
    setResult(null);
    setSaved(false);
    setFile(nextFile);
  }, [speech]);

  const selectCrop = (nextCrop: CropId) => {
    if (nextCrop === crop) return;
    setCrop(nextCrop);
    if (result) {
      setResult(null);
      setSaved(false);
      speech.stop();
    }
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    acceptFile(event.target.files?.[0]);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    acceptFile(event.dataTransfer.files?.[0]);
  };

  const chooseSample = async (sample: (typeof SAMPLES)[number]) => {
    setErrorCode(null);
    try {
      const response = await fetch(sample.src);
      if (!response.ok) throw new Error('Sample image unavailable');
      const blob = await response.blob();
      const sampleFile = new File([blob], `${sample.crop}-sample.jpg`, {
        type: blob.type || 'image/jpeg',
      });
      selectCrop(sample.crop);
      speech.stop();
      setResult(null);
      setSaved(false);
      setFile(sampleFile);
    } catch {
      setErrorCode('NETWORK_ERROR');
    }
  };

  const handleDiagnose = async () => {
    if (!file) {
      setErrorCode('IMAGE_REQUIRED');
      return;
    }
    speech.stop();
    setAnalyzing(true);
    setErrorCode(null);
    setResult(null);
    setSaved(false);
    try {
      const response = await api.scan(file, crop);
      setResult(response.scan);
      const thumbnail = await makeThumbnail(file);
      addScan({
        id: response.scan.id,
        createdAt: response.scan.createdAt,
        crop: response.scan.crop,
        diseaseId: response.scan.diseaseId,
        name: response.scan.disease.name,
        isHealthy: response.scan.isHealthy,
        lowConfidence: response.scan.lowConfidence,
        confidence: response.scan.confidence,
        severity: response.scan.severity,
        thumbnail,
      });
      setSaved(true);
    } catch (error) {
      setErrorCode(error instanceof ApiClientError ? error.code : 'INTERNAL_ERROR');
    } finally {
      setAnalyzing(false);
    }
  };

  const resetScan = () => {
    speech.stop();
    setFile(null);
    setResult(null);
    setErrorCode(null);
    setSaved(false);
    setProgressIndex(0);
  };

  const toggleSpeech = () => {
    if (!result) return;
    if (speech.speaking) {
      speech.stop();
      return;
    }
    speech.speak(result.disease.voice.ur);
  };

  const showEmpty = !result && !analyzing;
  const progressMessage = c.scan.progress[progressIndex] ?? c.scan.progress[0];
  const visual = cropVisuals[crop];

  return (
    <div className="page-stack">
      <header className="page-intro">
        <span className="eyebrow">
          <ScanLine size={14} aria-hidden="true" />
          {c.scan.eyebrow}
        </span>
        <h1 className="page-title">{c.scan.title}</h1>
        <p className="page-subtitle">{c.scan.subtitle}</p>
        <ol className="step-rail" aria-label={`${c.scan.step1} → ${c.scan.step2} → ${c.scan.step3}`}>
          <li>
            <span>01</span>
            {c.scan.step1}
          </li>
          <li>
            <span>02</span>
            {c.scan.step2}
          </li>
          <li>
            <span>03</span>
            {c.scan.step3}
          </li>
        </ol>
      </header>

      <div className="scan-layout">
        <section className="panel scan-form" aria-labelledby="scan-crop-heading">
          <div className="form-section">
            <div className="form-section-head">
              <span className="step-index">01</span>
              <h2 id="scan-crop-heading">{c.scan.chooseCrop}</h2>
            </div>
            <div className="crop-picker" role="group" aria-label={c.scan.chooseCrop}>
              {CROP_OPTIONS.map((cropId) => {
                const active = crop === cropId;
                const optionVisual = cropVisuals[cropId];
                return (
                  <button
                    key={cropId}
                    type="button"
                    className={`crop-option ${active ? 'is-active' : ''}`}
                    onClick={() => selectCrop(cropId)}
                    aria-pressed={active}
                    style={{ '--option-soft': optionVisual.soft } as CSSProperties}
                    disabled={analyzing}
                  >
                    <span
                      className="crop-option-icon"
                      style={{ color: optionVisual.accent, background: optionVisual.soft }}
                    >
                      <CropIcon crop={cropId} size={23} strokeWidth={1.7} />
                    </span>
                    <span className="crop-option-copy">
                      <strong>{c.crops[cropId].name}</strong>
                      <small>{c.crops[cropId].season}</small>
                    </span>
                    {active && (
                      <span className="crop-option-check" aria-hidden="true">
                        <Check size={14} strokeWidth={2.4} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-head">
              <span className="step-index">02</span>
              <h2>{c.scan.step2}</h2>
            </div>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="visually-hidden-input"
              onChange={handleFileInput}
              aria-label={c.scan.upload.cameraInput}
              tabIndex={-1}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="visually-hidden-input"
              onChange={handleFileInput}
              aria-label={c.scan.upload.galleryInput}
              tabIndex={-1}
            />

            {!previewUrl ? (
              <div
                className={`dropzone ${dragging ? 'is-dragging' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
              >
                <span className="dropzone-icon" aria-hidden="true">
                  <ImagePlus size={28} strokeWidth={1.5} />
                </span>
                <h3>{c.scan.upload.dropTitle}</h3>
                <span className="dropzone-or">{c.scan.upload.dropOr}</span>
                <div className="dropzone-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    <Camera size={17} aria-hidden="true" />
                    {c.scan.upload.camera}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    <Upload size={17} aria-hidden="true" />
                    {c.scan.upload.gallery}
                  </button>
                </div>
                <span className="dropzone-format">{c.scan.upload.format}</span>
                <span className="dropzone-tip">
                  <Leaf size={13} aria-hidden="true" />
                  {c.scan.upload.tip}
                </span>
              </div>
            ) : (
              <div className="photo-preview">
                <img src={previewUrl} alt={c.common.selectedLeaf} />
                <div className="photo-preview-top">
                  <span className="photo-crop-tag">
                    <CropIcon crop={crop} size={14} />
                    {c.crops[crop].name}
                  </span>
                  <button
                    type="button"
                    className="photo-icon-button"
                    onClick={() => {
                      speech.stop();
                      setFile(null);
                      setResult(null);
                      setErrorCode(null);
                      setSaved(false);
                    }}
                    aria-label={c.scan.upload.removePhoto}
                    disabled={analyzing}
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
                {!analyzing && (
                  <div className="photo-preview-actions">
                    <button
                      type="button"
                      className="photo-action"
                      onClick={() => cameraInputRef.current?.click()}
                    >
                      <Camera size={15} aria-hidden="true" />
                      {c.scan.upload.camera}
                    </button>
                    <button
                      type="button"
                      className="photo-action"
                      onClick={() => galleryInputRef.current?.click()}
                    >
                      <Upload size={15} aria-hidden="true" />
                      {c.scan.upload.change}
                    </button>
                  </div>
                )}
                {analyzing && (
                  <div className="scan-overlay" role="status" aria-live="polite">
                    <span className="scan-overlay-line" aria-hidden="true" />
                    <span className="scan-overlay-badge">
                      <Loader2 size={20} className="spin" aria-hidden="true" />
                    </span>
                    <strong>{c.scan.diagnosing}</strong>
                    <span>{progressMessage}</span>
                  </div>
                )}
              </div>
            )}

            <div className="sample-row">
              <span>{c.scan.upload.samples}</span>
              <div className="sample-chips">
                {SAMPLES.map((sample) => (
                  <button
                    key={sample.crop}
                    type="button"
                    className="sample-chip"
                    onClick={() => void chooseSample(sample)}
                    disabled={analyzing}
                  >
                    <img src={sample.src} alt="" loading="lazy" />
                    {c.scan.upload[sample.labelKey]}
                  </button>
                ))}
              </div>
            </div>
            <p className="micro-note">{c.scan.upload.samplesDisclaimer}</p>
          </div>

          <div className="scan-submit">
            <button
              type="button"
              className="btn btn-primary btn-lg btn-full"
              onClick={() => void handleDiagnose()}
              disabled={!file || analyzing}
            >
              {analyzing ? (
                <Loader2 size={19} className="spin" aria-hidden="true" />
              ) : (
                <Sparkles size={19} aria-hidden="true" />
              )}
              {analyzing ? c.scan.diagnosing : c.scan.diagnose}
            </button>
            {errorCode && (
              <div className="inline-error" role="alert">
                <CircleAlert size={17} aria-hidden="true" />
                <span>{localErrorCopy(errorCode, c)}</span>
              </div>
            )}
          </div>
        </section>

        <section className="panel scan-result-panel" ref={resultRef} aria-live="polite">
          {analyzing && (
            <div className="result-waiting">
              <div className="result-orbit" aria-hidden="true">
                <span />
                <span />
                <ScanLine size={28} />
              </div>
              <h2>{c.scan.diagnosing}</h2>
              <p>{progressMessage}</p>
            </div>
          )}

          {showEmpty && (
            <div className="result-empty">
              <div className="result-empty-art" aria-hidden="true">
                <span className="result-empty-ring" />
                <span className="result-empty-leaf">
                  <Leaf size={52} strokeWidth={1.15} />
                </span>
                <span className="result-empty-badge">
                  <Sparkles size={16} />
                </span>
              </div>
              <h2>{c.scan.empty.title}</h2>
              <p>{c.scan.empty.text}</p>
              <div className="result-tips">
                <h3>{c.scan.empty.tipsTitle}</h3>
                <ul>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    {c.scan.empty.tip1}
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    {c.scan.empty.tip2}
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    {c.scan.empty.tip3}
                  </li>
                </ul>
              </div>
            </div>
          )}

          {result && (
            <article className={`result ${result.isHealthy ? 'result-healthy' : 'result-issue'}`}>
              <div className="result-head">
                <div className="result-title">
                  <span className="eyebrow">{c.scan.result.eyebrow}</span>
                  <h2>{result.disease.name[language]}</h2>
                  <div className="result-pills">
                    <span className={`status-pill ${result.isHealthy ? 'is-healthy' : 'is-issue'}`}>
                      {result.isHealthy ? (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      ) : (
                        <AlertTriangle size={14} aria-hidden="true" />
                      )}
                      {result.isHealthy ? c.scan.result.healthy : c.scan.result.issue}
                    </span>
                    <span className={`severity-pill severity-${result.severity}`}>
                      {c.severity[result.severity]}
                    </span>
                    <span className="crop-tag">
                      <CropIcon crop={result.crop} size={13} />
                      {c.crops[result.crop].name}
                    </span>
                  </div>
                </div>
                <ConfidenceRing
                  value={result.confidence}
                  label={c.scan.result.confidence}
                  accent={result.isHealthy ? '#2B8A5F' : result.severity === 'high' ? '#C9593E' : '#D8952D'}
                />
              </div>

              {result.lowConfidence && (
                <div className="soft-alert soft-alert-warning">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <span>{c.scan.result.lowConfidence}</span>
                </div>
              )}

              <div className="result-block">
                <h3>{c.scan.result.summary}</h3>
                <p>{result.disease.summary[language]}</p>
              </div>

              <div className="result-action-grid">
                <div className="result-action result-action-do">
                  <h3>
                    <span className="result-action-mark">01</span>
                    {c.scan.result.treatment}
                  </h3>
                  <ol>
                    {result.disease.treatment[language].map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </div>
                <div className="result-action result-action-prevent">
                  <h3>
                    <span className="result-action-mark">02</span>
                    {c.scan.result.prevention}
                  </h3>
                  <ul>
                    {result.disease.prevention[language].map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <details className="result-details">
                <summary>{c.scan.result.symptoms}</summary>
                <ul>
                  {result.disease.symptoms[language].map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </details>

              {result.topPredictions.length > 1 && (
                <div className="result-matches">
                  <h3>{c.scan.result.topMatches}</h3>
                  {result.topPredictions.slice(0, 3).map((prediction, index) => (
                    <div className="match-row" key={prediction.diseaseId}>
                      <span className="match-name">
                        {index + 1}. {prediction.name[language]}
                      </span>
                      <span className="match-bar" aria-hidden="true">
                        <span style={{ width: `${Math.max(2, prediction.confidence * 100)}%` }} />
                      </span>
                      <span className="match-value">{Math.round(prediction.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="result-model">
                <span className="result-model-label">
                  <Info size={14} aria-hidden="true" />
                  {c.scan.result.modelLabel}
                </span>
                <span>
                  {result.model.architecture} ·{' '}
                  <a href={result.model.url} target="_blank" rel="noreferrer">
                    {result.model.name}
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                </span>
              </div>

              {saved && (
                <div className="saved-note">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {c.scan.result.saved}
                </div>
              )}

              <div className="result-actions">
                <button
                  type="button"
                  className="btn btn-dark"
                  onClick={toggleSpeech}
                  disabled={!speech.supported}
                  aria-label={speech.speaking ? c.common.stopAudio : c.common.listenUrdu}
                >
                  {speech.speaking && !speech.preparing ? (
                    <VolumeX size={18} aria-hidden="true" />
                  ) : speech.preparing ? (
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                  ) : (
                    <Volume2 size={18} aria-hidden="true" />
                  )}
                  {speech.preparing
                    ? c.assistant.voicePreparing
                    : speech.speaking
                      ? c.common.stopAudio
                      : c.common.listenUrdu}
                </button>
                <button type="button" className="btn btn-outline" onClick={resetScan}>
                  <RefreshCw size={17} aria-hidden="true" />
                  {c.scan.result.newScan}
                </button>
                <Link className="text-link result-guide-link" to={`/learn?crop=${result.crop}`}>
                  {c.scan.result.viewGuide}
                  <ArrowUpRight size={15} className="flip-rtl" aria-hidden="true" />
                </Link>
              </div>

              {(!speech.supported || speech.error) && (
                <p className="micro-note result-voice-note">
                  {!speech.supported
                    ? c.assistant.ttsUnsupported
                    : speech.error === 'blocked'
                      ? c.assistant.voiceBlocked
                      : c.assistant.voiceError}
                </p>
              )}

              <p className="result-disclaimer">{result.disclaimer[language]}</p>
            </article>
          )}
        </section>
      </div>

    </div>
  );
}
