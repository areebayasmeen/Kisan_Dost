import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

function findUrduVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang.toLowerCase().startsWith('ur')) ??
    voices.find((voice) => /urdu/i.test(voice.name)) ??
    null
  );
}

/**
 * Speaks Urdu aloud.
 *
 * If the browser/device has an Urdu voice, Web Speech synthesis is used.
 * Otherwise the reply is sent to Kisan Dost's server-side Urdu voice
 * (MMS-TTS) and played as WAV audio, so devices without an Urdu system voice
 * still get spoken Urdu instead of a voice reading only digits or staying silent.
 */
export function useUrduSpeech() {
  const browserTtsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const serverAudioSupported = typeof window !== 'undefined' && typeof Audio !== 'undefined';
  const supported = browserTtsSupported || serverAudioSupported;

  const [speaking, setSpeaking] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const releaseAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
      } catch {
        // Ignore media errors from a torn-down element.
      }
      audio.removeAttribute('src');
      try {
        audio.load();
      } catch {
        // Ignore media errors from a torn-down element.
      }
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const cancelCurrent = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (browserTtsSupported) window.speechSynthesis.cancel();
    releaseAudio();
  }, [browserTtsSupported, releaseAudio]);

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    cancelCurrent();
    setSpeaking(false);
    setPreparing(false);
  }, [cancelCurrent]);

  const speak = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      requestIdRef.current += 1;
      const requestId = requestIdRef.current;
      cancelCurrent();
      setError(null);

      // 1) Prefer an installed Urdu browser voice: instant and works offline.
      if (browserTtsSupported) {
        const urduVoice = findUrduVoice();
        if (urduVoice) {
          const utterance = new SpeechSynthesisUtterance(cleaned);
          utterance.lang = 'ur-PK';
          utterance.voice = urduVoice;
          utterance.rate = 0.9;
          utterance.pitch = 1;
          utterance.onend = () => {
            if (requestIdRef.current === requestId) {
              setSpeaking(false);
              setPreparing(false);
            }
          };
          utterance.onerror = (event) => {
            if (requestIdRef.current !== requestId) return;
            if (event.error === 'canceled' || event.error === 'interrupted') return;
            setSpeaking(false);
            setPreparing(false);
            setError(event.error === 'not-allowed' ? 'blocked' : 'error');
          };
          setSpeaking(true);
          setPreparing(false);
          try {
            window.speechSynthesis.speak(utterance);
            return;
          } catch {
            setSpeaking(false);
            // Fall through to the server voice.
          }
        }
      }

      // 2) No usable Urdu browser voice: ask the ML service for real Urdu audio.
      if (!serverAudioSupported) {
        setError('unsupported');
        setSpeaking(false);
        setPreparing(false);
        return;
      }

      setSpeaking(true);
      setPreparing(true);
      const controller = new AbortController();
      abortRef.current = controller;

      void (async () => {
        try {
          const response = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: cleaned }),
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`Urdu voice request failed with HTTP ${response.status}`);
          const blob = await response.blob();
          if (requestIdRef.current !== requestId) return;

          const audio = audioRef.current ?? new Audio();
          audioRef.current = audio;
          const url = URL.createObjectURL(blob);
          objectUrlRef.current = url;
          audio.src = url;
          audio.onplaying = () => {
            if (requestIdRef.current === requestId) setPreparing(false);
          };
          audio.onended = () => {
            if (requestIdRef.current !== requestId) return;
            setSpeaking(false);
            setPreparing(false);
            releaseAudio();
          };
          audio.onerror = () => {
            if (requestIdRef.current !== requestId) return;
            setSpeaking(false);
            setPreparing(false);
            setError('error');
            releaseAudio();
          };
          await audio.play();
          if (requestIdRef.current === requestId) setPreparing(false);
        } catch (caught) {
          if (requestIdRef.current !== requestId) return;
          setSpeaking(false);
          setPreparing(false);
          const name = (caught as { name?: string } | null)?.name;
          if (name === 'AbortError') return;
          setError(name === 'NotAllowedError' ? 'blocked' : 'error');
        }
      })();
    },
    [browserTtsSupported, cancelCurrent, releaseAudio, serverAudioSupported],
  );

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      if (browserTtsSupported) window.speechSynthesis.cancel();
      releaseAudio();
    };
  }, [browserTtsSupported, releaseAudio]);

  return { supported, speaking, preparing, error, speak, stop };
}

export function useUrduListening() {
  const supported = getRecognitionConstructor() !== null;
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  const clearTranscript = useCallback(() => setTranscript(''), []);

  const start = useCallback(() => {
    const Constructor = getRecognitionConstructor();
    if (!Constructor) {
      setErrorCode('unsupported');
      return;
    }
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    setErrorCode(null);
    setTranscript('');

    const recognition = new Constructor();
    recognition.lang = 'ur-PK';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) finalText += result[0]?.transcript ?? '';
      }
      if (finalText.trim()) setTranscript(finalText.trim());
    };
    recognition.onerror = (event) => {
      setErrorCode(event.error || 'error');
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setErrorCode('start-failed');
      setListening(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  return { supported, listening, transcript, errorCode, start, stop, clearTranscript };
}
