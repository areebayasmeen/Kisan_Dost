import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Info,
  Loader2,
  MessageCircle,
  Mic,
  Send,
  Square,
  Trash2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { api } from '../api';
import { LeafMark } from '../components/Brand';
import { readStorage, writeStorage } from '../hooks';
import { copy, isUrduScript, type Copy } from '../i18n';
import { useUrduListening, useUrduSpeech } from '../useVoice';
import type { AssistantAction, Language, Localized } from '../types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  reply?: Localized;
  language?: Language;
  kind?: 'reply' | 'error';
  action?: AssistantAction;
  meta?: { cityId?: string; cropId?: string };
}

type VoiceNotice =
  | 'mic-unsupported'
  | 'tts-unsupported'
  | 'mic-denied'
  | 'mic-error'
  | 'tts-error'
  | 'tts-blocked';

const CHAT_KEY = 'kisanDost.chat';
// Versioned key: v1 defaulted to off and was saved in localStorage, which made
// voice replies silently stay off for returning users. v2 defaults to speech on.
const AUTO_SPEAK_KEY = 'kisanDost.speakUrduReplies.v2';

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `message-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function noticeText(code: VoiceNotice | null, c: Copy): string {
  switch (code) {
    case 'mic-unsupported':
      return c.assistant.micUnsupported;
    case 'tts-unsupported':
      return c.assistant.ttsUnsupported;
    case 'mic-denied':
      return c.assistant.listeningError;
    case 'mic-error':
      return c.assistant.voiceError;
    case 'tts-error':
      return c.assistant.voiceError;
    case 'tts-blocked':
      return c.assistant.voiceBlocked;
    default:
      return '';
  }
}

function actionLabel(action: AssistantAction, c: Copy): string {
  if (action === 'scan') return c.assistant.actionScan;
  if (action === 'weather') return c.assistant.actionWeather;
  if (action === 'mandi') return c.assistant.actionMandi;
  return '';
}

function loadMessages(): ChatMessage[] {
  const stored = readStorage<ChatMessage[]>(CHAT_KEY, []);
  const messages = Array.isArray(stored) ? stored.slice(-30) : [];
  // Older persisted replies did not carry a language. Infer it from the
  // preceding question so old Urdu conversations still show Urdu replies.
  let lastUserText = '';
  return messages.map((message) => {
    if (message.role === 'user') {
      lastUserText = message.text ?? '';
      return message;
    }
    if (message.language || message.kind === 'error') return message;
    return isUrduScript(lastUserText) ? { ...message, language: 'ur' as const } : message;
  });
}

export function AssistantPage() {
  const { language, cityId, setCityId } = useApp();
  const c = copy[language];
  const navigate = useNavigate();
  const speech = useUrduSpeech();
  const listening = useUrduListening();
  const [messages, setMessages] = useState<ChatMessage[]>(loadMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => readStorage(AUTO_SPEAK_KEY, true));
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<VoiceNotice | null>(() =>
    !listening.supported ? 'mic-unsupported' : !speech.supported ? 'tts-unsupported' : null,
  );
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    writeStorage(CHAT_KEY, messages.slice(-30));
  }, [messages]);

  useEffect(() => {
    writeStorage(AUTO_SPEAK_KEY, autoSpeak);
  }, [autoSpeak]);

  useEffect(() => {
    if (!speech.speaking && !speech.preparing) setSpeakingId(null);
  }, [speech.speaking, speech.preparing]);

  useEffect(() => {
    if (!speech.error) return;
    setVoiceNotice(
      speech.error === 'unsupported'
        ? 'tts-unsupported'
        : speech.error === 'blocked'
          ? 'tts-blocked'
          : 'tts-error',
    );
  }, [speech.error]);

  useEffect(() => {
    const code = listening.errorCode;
    if (!code || code === 'aborted') return;
    if (code === 'unsupported') setVoiceNotice('mic-unsupported');
    else if (code === 'not-allowed' || code === 'service-not-allowed') setVoiceNotice('mic-denied');
    else setVoiceNotice('mic-error');
  }, [listening.errorCode]);

  useEffect(() => {
    const node = logRef.current;
    if (node) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      node.scrollTo({ top: node.scrollHeight, behavior: reduced ? 'auto' : 'smooth' });
    }
  }, [messages, sending, listening.listening, voiceNotice]);

  const handleSend = async (rawMessage?: string, spoken = false) => {
    const text = (rawMessage ?? input).trim();
    if (!text || sending) return;
    if (listening.listening) listening.stop();
    setVoiceNotice(null);
    setInput('');
    setSending(true);
    const userMessage: ChatMessage = { id: newId(), role: 'user', text };
    setMessages((previous) => [...previous, userMessage]);

    try {
      const answer = await api.askAssistant(text, cityId, language);
      const replyLanguage = answer.replyLanguage ?? (isUrduScript(text) ? 'ur' : 'en');
      const assistantMessage: ChatMessage = {
        id: newId(),
        role: 'assistant',
        kind: 'reply',
        reply: answer.reply,
        language: replyLanguage,
        action: answer.suggestedAction,
        meta: answer.meta,
      };
      setMessages((previous) => [...previous, assistantMessage]);
      // Urdu questions get spoken Urdu automatically when "Speak Urdu replies"
      // is on. Voice input is always answered aloud. English replies stay text
      // unless the user presses the speaker button.
      if ((spoken || autoSpeak) && replyLanguage === 'ur' && answer.reply.ur) {
        if (speech.supported) {
          speech.speak(answer.reply.ur);
          setSpeakingId(assistantMessage.id);
        } else {
          setVoiceNotice('tts-unsupported');
        }
      }
    } catch {
      setMessages((previous) => [
        ...previous,
        { id: newId(), role: 'assistant', kind: 'error', action: null },
      ]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!listening.transcript) return;
    const text = listening.transcript;
    listening.clearTranscript();
    void handleSend(text, true);
    // handleSend is intentionally read from the render that produced the transcript.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening.transcript]);

  const toggleMicrophone = () => {
    setVoiceNotice(null);
    if (listening.listening) {
      listening.stop();
      return;
    }
    if (!listening.supported) {
      setVoiceNotice('mic-unsupported');
      return;
    }
    if (sending) return;
    speech.stop();
    setSpeakingId(null);
    listening.start();
  };

  const toggleAutoSpeak = () => {
    if (!speech.supported) {
      setVoiceNotice('tts-unsupported');
      return;
    }
    setAutoSpeak((value) => !value);
  };

  const playMessage = (message: ChatMessage) => {
    if (!message.reply) return;
    if (!speech.supported) {
      setVoiceNotice('tts-unsupported');
      return;
    }
    if ((speech.speaking || speech.preparing) && speakingId === message.id) {
      speech.stop();
      setSpeakingId(null);
      return;
    }
    speech.speak(message.reply.ur);
    setSpeakingId(message.id);
  };

  const handleAction = (message: ChatMessage) => {
    if (message.meta?.cityId) setCityId(message.meta.cityId);
    if (message.action === 'scan') {
      navigate(message.meta?.cropId ? `/scan?crop=${message.meta.cropId}` : '/scan');
    } else if (message.action === 'weather') {
      navigate('/weather');
    } else if (message.action === 'mandi') {
      navigate(message.meta?.cropId ? `/mandi?crop=${message.meta.cropId}` : '/mandi');
    }
  };

  const clearChat = () => {
    if (!window.confirm(c.assistant.clearChatConfirm)) return;
    listening.stop();
    speech.stop();
    setSpeakingId(null);
    setVoiceNotice(null);
    setMessages([]);
  };

  const voiceNoticeContent = noticeText(voiceNotice, c);

  return (
    <div className="page-stack assistant-page">
      <header className="page-intro">
        <span className="eyebrow">
          <MessageCircle size={14} aria-hidden="true" />
          {c.assistant.eyebrow}
        </span>
        <h1 className="page-title">{c.assistant.title}</h1>
        <p className="page-subtitle">{c.assistant.subtitle}</p>
      </header>

      <div className="assistant-shell">
        <section className="chat-panel panel" aria-label={c.assistant.eyebrow}>
          <div className="chat-head">
            <div className="chat-identity">
              <LeafMark size={38} />
              <div>
                <strong>{c.assistant.assistantLabel}</strong>
                <span>
                  <span className="chat-online-dot" aria-hidden="true" />
                  {c.assistant.voiceTitle}
                </span>
              </div>
            </div>
            <div className="chat-head-actions">
              <button
                type="button"
                className={`chat-tool ${autoSpeak ? 'is-active' : ''}`}
                onClick={toggleAutoSpeak}
                aria-pressed={autoSpeak}
                aria-label={c.assistant.autoSpeak}
                title={c.assistant.autoSpeak}
                disabled={!speech.supported}
              >
                {autoSpeak ? <Volume2 size={16} /> : <VolumeX size={16} />}
                <span>{c.assistant.autoSpeak}</span>
              </button>
              <button
                type="button"
                className="chat-tool chat-tool-icon"
                onClick={clearChat}
                aria-label={c.assistant.clearChat}
                title={c.assistant.clearChat}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <div className="chat-log" ref={logRef} role="log" aria-live="polite">
            <div className="chat-message chat-message-assistant">
              <span className="chat-avatar" aria-hidden="true">
                <LeafMark size={30} />
              </span>
              <div className="chat-message-main">
                <div className="chat-bubble chat-bubble-assistant" dir="auto">
                  {c.assistant.greeting}
                </div>
              </div>
            </div>

            {messages.length === 0 && (
              <div className="chat-suggestions">
                <span>{c.assistant.suggestionsLabel}</span>
                <div className="chat-suggestion-chips">
                  {c.assistant.prompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="chat-suggestion"
                      onClick={() => void handleSend(prompt)}
                      disabled={sending}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) =>
              message.role === 'user' ? (
                <div className="chat-message chat-message-user" key={message.id}>
                  <span className="chat-avatar chat-avatar-user" aria-hidden="true">
                    <User size={16} />
                  </span>
                  <div className="chat-message-main">
                    <div className="chat-bubble chat-bubble-user" dir="auto">
                      {message.text}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="chat-message chat-message-assistant" key={message.id}>
                  <span className="chat-avatar" aria-hidden="true">
                    <LeafMark size={30} />
                  </span>
                  <div className="chat-message-main">
                    <div
                      className={`chat-bubble chat-bubble-assistant ${message.kind === 'error' ? 'is-error' : ''}`}
                      dir="auto"
                      lang={message.language === 'ur' ? 'ur' : undefined}
                    >
                      {message.kind === 'error'
                        ? c.assistant.apiError
                        : message.reply?.[message.language ?? language]}
                    </div>
                    {message.kind !== 'error' && (
                      <div className="chat-message-tools">
                        {message.reply && (
                          <button
                            type="button"
                            className="chat-listen"
                            onClick={() => playMessage(message)}
                            aria-label={
                              speech.speaking && speakingId === message.id
                                ? c.common.stopAudio
                                : c.assistant.speakMessageAria
                            }
                            title={
                              speech.speaking && speakingId === message.id
                                ? c.common.stopAudio
                                : c.assistant.speakMessageAria
                            }
                            disabled={!speech.supported}
                          >
                            {speech.speaking && speakingId === message.id ? (
                              speech.preparing ? (
                                <Loader2 size={14} className="spin" aria-hidden="true" />
                              ) : (
                                <Square size={12} fill="currentColor" aria-hidden="true" />
                              )
                            ) : (
                              <Volume2 size={15} aria-hidden="true" />
                            )}
                          </button>
                        )}
                        {message.action && (
                          <button
                            type="button"
                            className="chat-action"
                            onClick={() => handleAction(message)}
                          >
                            {actionLabel(message.action, c)}
                            <ArrowUpRight size={14} className="flip-rtl" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}

            {sending && (
              <div className="chat-message chat-message-assistant">
                <span className="chat-avatar" aria-hidden="true">
                  <LeafMark size={30} />
                </span>
                <div className="chat-message-main">
                  <div className="chat-bubble chat-bubble-assistant chat-typing" role="status">
                    <span className="typing-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    {c.assistant.thinking}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="chat-composer-wrap">
            {listening.listening && (
              <div className="chat-listening" role="status">
                <span className="voice-bars" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span>{c.assistant.listening}</span>
                <small>{c.assistant.listeningHint}</small>
              </div>
            )}

            <form
              className="chat-composer"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
            >
              <div className="composer-field">
                <input
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={c.assistant.inputPlaceholder}
                  aria-label={c.assistant.inputPlaceholder}
                  maxLength={600}
                  autoComplete="off"
                  enterKeyHint="send"
                  dir="auto"
                  disabled={sending}
                />
                <button
                  type="button"
                  className={`composer-icon composer-mic ${listening.listening ? 'is-listening' : ''}`}
                  onClick={toggleMicrophone}
                  aria-label={listening.listening ? c.assistant.stop : c.assistant.micAria}
                  title={listening.listening ? c.assistant.stop : c.assistant.micAria}
                  aria-pressed={listening.listening}
                  disabled={sending}
                >
                  {listening.listening ? (
                    <Square size={16} fill="currentColor" aria-hidden="true" />
                  ) : (
                    <Mic size={18} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="submit"
                  className="composer-icon composer-send"
                  aria-label={c.assistant.send}
                  title={c.assistant.send}
                  disabled={sending || !input.trim()}
                >
                  {sending ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
                </button>
              </div>
            </form>

            {speech.preparing ? (
              <p className="chat-voice-note" role="status">
                <Loader2 size={14} className="spin" aria-hidden="true" />
                {c.assistant.voicePreparing}
              </p>
            ) : voiceNoticeContent ? (
              <p className="chat-voice-note" role="status">
                <Info size={14} aria-hidden="true" />
                {voiceNoticeContent}
              </p>
            ) : null}
          </div>
        </section>

        <p className="assistant-note">
          <Info size={15} aria-hidden="true" />
          {c.assistant.poweredNote}
        </p>
      </div>
    </div>
  );
}
