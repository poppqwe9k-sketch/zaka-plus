import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from 'react';
import {
  SPEECH_LOCALE_BY_LANG,
  detectSpokenTextLanguage,
  extractSpeechTranscript,
  getSpeechRecognitionConstructor,
  normalizeDetectedLangCode,
  resolveSpeechLocale
} from '../utils/speechDictation.js';
import {
  classifyVoiceMicError,
  computeRmsEnergy,
  extractAudioBase64Payload,
  formatCallDuration,
  pickPreferredRecorderMimeType,
  prepareTextForSpeech,
  shouldFallbackFromSpeechRecognition
} from '../utils/voiceCall.js';
import {
  convertAudioPayloadToWavBlob,
  loadSavedTtsVoice
} from '../utils/audioWav.js';

function MicOnIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M1 1l22 22" />
      <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6" />
      <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23M12 19v3M8 22h8" />
    </svg>
  );
}

function SpeakerOnIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function SpeakerOffIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M23 9l-6 6M17 9l6 6" />
    </svg>
  );
}

const VoiceCallModal = forwardRef(function VoiceCallModal(
  {
    open,
    onClose,
    isOnline,
    currentUser,
    onRequireAuth,
    onSendVoiceTurn,
    onPhaseChange,
    micWarmupPromiseRef,
    langCode,
    t,
    EmblemIcon,
    logoRef
  },
  ref
) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [callState, setCallState] = useState('connecting');
  const [muted, setMuted] = useState(false);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [callError, setCallError] = useState('');
  const [micFallbackMode, setMicFallbackMode] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [callHistory, setCallHistory] = useState([]);

  const openRef = useRef(open);
  const mutedRef = useRef(muted);
  const speakerRef = useRef(speakerEnabled);
  const micFallbackRef = useRef(micFallbackMode);
  const micBlockedRef = useRef(micBlocked);
  const busyRef = useRef(false);
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const speakTimerRef = useRef(null);
  const pendingSpeechRef = useRef('');
  const activeAudioRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const shouldSendRecordingRef = useRef(true);
  const vadSpokenRef = useRef(false);
  const vadAudioCtxRef = useRef(null);
  const vadIntervalRef = useRef(null);
  const vadMaxTimerRef = useRef(null);
  const activeSpokenLangRef = useRef(normalizeDetectedLangCode(langCode, 'en'));

  openRef.current = open;
  mutedRef.current = muted;
  speakerRef.current = speakerEnabled;
  micFallbackRef.current = micFallbackMode;
  micBlockedRef.current = micBlocked;

  useEffect(() => {
    activeSpokenLangRef.current = normalizeDetectedLangCode(langCode, 'en');
  }, [langCode]);

  useEffect(() => {
    if (typeof onPhaseChange === 'function') {
      onPhaseChange(open ? callState : 'idle');
    }
  }, [open, callState, onPhaseChange]);

  const stopAudioPlayback = useCallback(() => {
    if (speakTimerRef.current) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {
        // Ignore cleanup errors.
      }
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors.
      }
    }
  }, []);

  const stopSpeechRecognition = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors.
      }
      recognitionRef.current = null;
    }
  }, []);

  const cleanupVadResources = useCallback(() => {
    if (vadIntervalRef.current) {
      window.clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (vadMaxTimerRef.current) {
      window.clearTimeout(vadMaxTimerRef.current);
      vadMaxTimerRef.current = null;
    }
    if (vadAudioCtxRef.current) {
      try {
        vadAudioCtxRef.current.close().catch(() => {});
      } catch {
        // Ignore VAD AudioContext close errors.
      }
      vadAudioCtxRef.current = null;
    }
  }, []);

  const stopMediaRecording = useCallback(({ send = false } = {}) => {
    cleanupVadResources();
    shouldSendRecordingRef.current = Boolean(send);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors.
      }
    } else if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors.
        }
      }
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
    }
  }, [cleanupVadResources]);

  const speakWithBrowserFallback = useCallback((text, targetLang) => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !speakerRef.current) {
        resolve();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const resolvedLang = normalizeDetectedLangCode(targetLang || activeSpokenLangRef.current || langCode, 'en');
        utterance.lang = resolveSpeechLocale(resolvedLang);
        utterance.rate = 1.02;
        const finish = () => {
          if (speakTimerRef.current) {
            window.clearTimeout(speakTimerRef.current);
            speakTimerRef.current = null;
          }
          resolve();
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        window.speechSynthesis.speak(utterance);
        if (speakTimerRef.current) {
          window.clearTimeout(speakTimerRef.current);
        }
        speakTimerRef.current = window.setTimeout(() => {
          speakTimerRef.current = null;
          resolve();
        }, Math.min(18000, Math.max(2200, text.length * 75)));
      } catch {
        resolve();
      }
    });
  }, [langCode]);

  const speakReply = useCallback(async (replyText, targetLang) => {
    const cleanSpeech = prepareTextForSpeech(replyText);
    if (!cleanSpeech || !speakerRef.current || !openRef.current) return;

    const spokenLang = normalizeDetectedLangCode(
      targetLang || activeSpokenLangRef.current || langCode,
      'en'
    );
    setCallState('speaking');
    try {
      const savedVoice = loadSavedTtsVoice();
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanSpeech,
          voiceName: savedVoice,
          langCode: spokenLang
        })
      });
      const data = await response.json().catch(() => null);
      if (!openRef.current || !speakerRef.current) return;

      if (response.ok && data?.audioBase64) {
        const { blob } = convertAudioPayloadToWavBlob(
          data.audioBase64,
          data.mimeType || 'audio/wav',
          { sampleRate: data.sampleRate || 24000 }
        );
        const objectUrl = URL.createObjectURL(blob);
        await new Promise((resolve) => {
          const audio = new Audio(objectUrl);
          audio.playsInline = true;
          activeAudioRef.current = audio;
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (activeAudioRef.current === audio) activeAudioRef.current = null;
            URL.revokeObjectURL(objectUrl);
            resolve();
          };
          audio.onended = finish;
          audio.onerror = finish;
          audio.play().catch(() => {
            finish();
            speakWithBrowserFallback(cleanSpeech, spokenLang).catch(() => {});
          });
        });
        return;
      }
    } catch {
      // Fall back to browser speech synthesis.
    }

    if (openRef.current && speakerRef.current) {
      await speakWithBrowserFallback(cleanSpeech, spokenLang);
    }
  }, [langCode, speakWithBrowserFallback]);

  const startMediaRecorderListeningRef = useRef(null);
  const startContinuousRecognitionRef = useRef(null);

  const processUserUtterance = useCallback(async (utteranceText, explicitDetectedLang = '') => {
    const clean = typeof utteranceText === 'string' ? utteranceText.trim() : '';
    if (!clean || busyRef.current || !openRef.current) return;

    if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setCallError(t.offlineSendError);
      return;
    }

    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const explicitBase = typeof explicitDetectedLang === 'string'
      ? explicitDetectedLang.trim().toLowerCase().replace(/_/g, '-').split('-')[0]
      : '';
    const mappedExplicit = explicitBase === 'iw'
      ? 'he'
      : (explicitBase === 'nb' || explicitBase === 'nn'
          ? 'no'
          : (explicitBase === 'tl' ? 'fil' : explicitBase));
    const hasExplicitLang = Boolean(mappedExplicit && SPEECH_LOCALE_BY_LANG[mappedExplicit]);
    const turnLang = hasExplicitLang
      ? mappedExplicit
      : detectSpokenTextLanguage(clean, activeSpokenLangRef.current || langCode);
    activeSpokenLangRef.current = turnLang;

    busyRef.current = true;
    stopSpeechRecognition();
    stopMediaRecording({ send: false });
    stopAudioPlayback();
    setCallError('');
    setLiveTranscript('');
    setCallState('thinking');
    setCallHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);

    try {
      const result = await onSendVoiceTurn(clean, { detectedLang: turnLang });
      if (!openRef.current) return;

      if (result?.error) {
        setCallError(result.error);
      }
      if (result?.replyText) {
        const replyLang = detectSpokenTextLanguage(result.replyText, turnLang);
        activeSpokenLangRef.current = replyLang;
        setCallHistory((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', text: result.replyText }]);
        await speakReply(result.replyText, replyLang);
      }
    } catch (err) {
      if (openRef.current) {
        setCallError(err instanceof Error ? err.message : t.genericError);
      }
    } finally {
      busyRef.current = false;
      if (openRef.current) {
        if (mutedRef.current) {
          setCallState('muted');
        } else if (micBlockedRef.current) {
          setCallState('ready');
        } else if (micFallbackRef.current) {
          startMediaRecorderListeningRef.current?.({ autoVad: true });
        } else {
          startContinuousRecognitionRef.current?.();
        }
      }
    }
  }, [currentUser, isOnline, langCode, onRequireAuth, onSendVoiceTurn, speakReply, stopAudioPlayback, stopMediaRecording, stopSpeechRecognition, t.genericError, t.offlineSendError]);

  const startMediaRecorderListening = useCallback(async ({ autoVad = true, userInitiated = false } = {}) => {
    if (!openRef.current || !currentUser || mutedRef.current || busyRef.current) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      micFallbackRef.current = true;
      micBlockedRef.current = true;
      setMicFallbackMode(true);
      setMicBlocked(true);
      setCallState('ready');
      setCallError(t.voiceCallNoMicFallback);
      return;
    }

    try {
      if (!userInitiated && micWarmupPromiseRef?.current) {
        const warmup = await micWarmupPromiseRef.current.catch(() => null);
        micWarmupPromiseRef.current = null;
        if (warmup && warmup.ok === false && warmup.error) {
          throw warmup.error;
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!openRef.current || mutedRef.current || busyRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      micFallbackRef.current = true;
      micBlockedRef.current = false;
      setMicFallbackMode(true);
      setMicBlocked(false);
      setCallError('');

      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      shouldSendRecordingRef.current = true;
      vadSpokenRef.current = !autoVad;

      const preferredMime = pickPreferredRecorderMimeType((mime) => (
        typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)
      ));
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        cleanupVadResources();
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track cleanup errors.
          }
        }
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null;

        const shouldSend = shouldSendRecordingRef.current && (vadSpokenRef.current || !autoVad);
        if (!shouldSend || !chunks.length || !openRef.current || mutedRef.current) {
          if (openRef.current && !busyRef.current) {
            setCallState(mutedRef.current ? 'muted' : 'ready');
          }
          return;
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || preferredMime || 'audio/webm' });
        if (blob.size < 600) {
          if (openRef.current && !mutedRef.current && !busyRef.current) {
            setCallState('ready');
          }
          return;
        }

        const reader = new FileReader();
        reader.onload = async () => {
          const parsed = extractAudioBase64Payload(typeof reader.result === 'string' ? reader.result : '');
          if (!parsed || !openRef.current) {
            setCallState('ready');
            return;
          }
          setCallState('thinking');
          try {
            const resp = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...parsed,
                langCode: activeSpokenLangRef.current || langCode
              })
            });
            const data = await resp.json().catch(() => null);
            const transcribed = typeof data?.text === 'string' ? data.text.trim() : '';
            if (resp.ok && data?.ok !== false && transcribed) {
              await processUserUtterance(transcribed, data?.detectedLang || '');
            } else {
              if (data?.error) setCallError(data.error);
              setCallState('ready');
            }
          } catch {
            setCallError(t.voiceGenericError);
            setCallState('ready');
          }
        };
        reader.readAsDataURL(blob);
      };

      setCallState(autoVad ? 'listening' : 'recording');
      recorder.start(250);

      if (autoVad) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            vadAudioCtxRef.current = ctx;
            if (ctx.state === 'suspended') {
              ctx.resume().catch(() => {});
            }
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 1024;
            source.connect(analyser);
            const sampleBuffer = new Uint8Array(analyser.fftSize);
            let activeHits = 0;
            let lastSpeechAt = Date.now();

            vadIntervalRef.current = window.setInterval(() => {
              if (!openRef.current || mutedRef.current || busyRef.current || mediaRecorderRef.current !== recorder) {
                return;
              }
              analyser.getByteTimeDomainData(sampleBuffer);
              const rms = computeRmsEnergy(sampleBuffer);
              if (rms > 0.032) {
                activeHits += 1;
                lastSpeechAt = Date.now();
                if (!vadSpokenRef.current && activeHits >= 2) {
                  vadSpokenRef.current = true;
                  setCallState('recording');
                }
              } else if (vadSpokenRef.current && Date.now() - lastSpeechAt > 1150) {
                stopMediaRecording({ send: true });
              }
            }, 120);
          }
        } catch {
          // If Web Audio VAD is unavailable, manual stop button remains active.
        }

        vadMaxTimerRef.current = window.setTimeout(() => {
          if (mediaRecorderRef.current === recorder && recorder.state === 'recording') {
            stopMediaRecording({ send: vadSpokenRef.current });
          }
        }, 20000);
      }
    } catch (err) {
      const errType = classifyVoiceMicError(err, typeof window !== 'undefined' ? window.isSecureContext : true);
      micFallbackRef.current = true;
      micBlockedRef.current = true;
      setMicFallbackMode(true);
      setMicBlocked(true);
      setCallState('ready');
      setCallError(errType === 'not-found' ? t.voiceNoMicError : t.voiceCallNoMicFallback);
    }
  }, [cleanupVadResources, currentUser, langCode, micWarmupPromiseRef, processUserUtterance, stopMediaRecording, t.voiceCallNoMicFallback, t.voiceGenericError, t.voiceNoMicError]);

  const startContinuousRecognition = useCallback(() => {
    if (!openRef.current || !currentUser || mutedRef.current || busyRef.current) return;
    const SpeechCtor = getSpeechRecognitionConstructor(typeof window !== 'undefined' ? window : null);
    if (!SpeechCtor) {
      startMediaRecorderListening({ autoVad: true });
      return;
    }

    stopSpeechRecognition();
    pendingSpeechRef.current = '';
    setLiveTranscript('');

    try {
      const recognition = new SpeechCtor();
      recognition.lang = resolveSpeechLocale(activeSpokenLangRef.current || langCode);
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        if (!openRef.current || mutedRef.current || busyRef.current) return;
        const { finalText, interimText } = extractSpeechTranscript(event?.results);
        const combined = [finalText, interimText].filter(Boolean).join(' ').trim();
        setLiveTranscript(combined);
        if (finalText) {
          pendingSpeechRef.current = finalText;
          if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = window.setTimeout(() => {
            const spoken = pendingSpeechRef.current.trim();
            pendingSpeechRef.current = '';
            if (spoken && openRef.current && !busyRef.current) {
              stopSpeechRecognition();
              processUserUtterance(spoken);
            }
          }, 950);
        }
      };

      recognition.onerror = (event) => {
        const errCode = event?.error || '';
        if (shouldFallbackFromSpeechRecognition(errCode)) {
          stopSpeechRecognition();
          startMediaRecorderListening({ autoVad: true });
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          const pending = pendingSpeechRef.current.trim();
          pendingSpeechRef.current = '';
          if (pending && openRef.current && !busyRef.current) {
            processUserUtterance(pending);
            return;
          }
          if (openRef.current && !mutedRef.current && !busyRef.current && !micFallbackRef.current) {
            if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
            restartTimerRef.current = window.setTimeout(() => {
              restartTimerRef.current = null;
              if (openRef.current && !mutedRef.current && !busyRef.current && !micFallbackRef.current) {
                startContinuousRecognitionRef.current?.();
              }
            }, 250);
          }
        }
      };

      recognitionRef.current = recognition;
      setMicBlocked(false);
      micBlockedRef.current = false;
      setCallState('listening');
      recognition.start();
    } catch {
      startMediaRecorderListening({ autoVad: true });
    }
  }, [currentUser, langCode, processUserUtterance, startMediaRecorderListening, stopSpeechRecognition]);

  startMediaRecorderListeningRef.current = startMediaRecorderListening;
  startContinuousRecognitionRef.current = startContinuousRecognition;

  useImperativeHandle(ref, () => ({
    submitTextTurn: (text) => processUserUtterance(text)
  }), [processUserUtterance]);

  useEffect(() => {
    if (!open) {
      stopSpeechRecognition();
      stopMediaRecording({ send: false });
      stopAudioPlayback();
      busyRef.current = false;
      setElapsedSeconds(0);
      setLiveTranscript('');
      setCallError('');
      setMicBlocked(false);
      return undefined;
    }

    setElapsedSeconds(0);
    setMuted(false);
    setCallError('');
    setCallHistory([]);
    activeSpokenLangRef.current = normalizeDetectedLangCode(langCode, 'en');
    micFallbackRef.current = false;
    micBlockedRef.current = false;
    setMicFallbackMode(false);
    setMicBlocked(false);

    if (!currentUser) {
      setCallState('ready');
      return undefined;
    }

    setCallState('connecting');
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const SpeechCtor = getSpeechRecognitionConstructor(typeof window !== 'undefined' ? window : null);
    if (SpeechCtor) {
      startContinuousRecognition();
    } else {
      startMediaRecorderListening({ autoVad: true });
    }

    return () => {
      window.clearInterval(timer);
      stopSpeechRecognition();
      stopMediaRecording({ send: false });
      stopAudioPlayback();
    };
  }, [open, currentUser]);

  async function handleToggleRecordingFallback() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (callState === 'recording' || (micFallbackMode && callState === 'listening')) {
      stopMediaRecording({ send: true });
      return;
    }
    await startMediaRecorderListening({ autoVad: false, userInitiated: true });
  }

  function handleRetryMicrophonePermission() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setCallError('');
    setMicBlocked(false);
    micBlockedRef.current = false;
    startMediaRecorderListening({ autoVad: true, userInitiated: true });
  }

  function handleToggleMute() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;
    if (nextMuted) {
      stopSpeechRecognition();
      stopMediaRecording({ send: false });
      if (callState !== 'speaking' && callState !== 'thinking') {
        setCallState('muted');
      }
    } else if (!busyRef.current) {
      if (micFallbackMode) {
        startMediaRecorderListening({ autoVad: true, userInitiated: true });
      } else {
        startContinuousRecognition();
      }
    }
  }

  function handleToggleSpeaker() {
    const nextSpeaker = !speakerEnabled;
    setSpeakerEnabled(nextSpeaker);
    speakerRef.current = nextSpeaker;
    if (!nextSpeaker) {
      stopAudioPlayback();
      if (callState === 'speaking') {
        setCallState(muted ? 'muted' : (micBlocked ? 'ready' : 'listening'));
      }
    }
  }

  if (!open) return null;

  const statusText = (() => {
    if (!currentUser) return t.voiceCallAuthNotice;
    if (callState === 'connecting') return t.voiceCallConnecting;
    if (callState === 'listening') return t.voiceCallListening;
    if (callState === 'recording') return t.voiceCallRecording;
    if (callState === 'thinking') return t.voiceCallThinking;
    if (callState === 'speaking') return t.voiceCallSpeaking;
    if (callState === 'muted') return t.voiceCallMuted;
    return t.voiceCallReady;
  })();

  const canUseFallbackMic = typeof navigator !== 'undefined'
    && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof MediaRecorder !== 'undefined';

  const latestTurn = callHistory[callHistory.length - 1] || null;
  const isGlowing = callState === 'speaking' || callState === 'listening' || callState === 'recording';
  const isArabic = langCode === 'ar';

  return (
    <div className="voice-call-inline-layer" data-testid="voice-call-modal">
      <div className={`voice-status-badge ${currentUser ? 'voice-status-active' : ''}`}>
        <span className="voice-status-dot" aria-hidden="true" />
        <span className="voice-status-text" role="status" aria-live="polite" data-testid="voice-call-status">
          {statusText}
        </span>

        {currentUser && (
          <span className="voice-status-timer" dir="ltr" data-testid="voice-call-timer">
            {formatCallDuration(elapsedSeconds)}
          </span>
        )}

        <div className="voice-status-actions">
          {!currentUser ? (
            <button
              type="button"
              className="voice-badge-cta"
              onClick={onRequireAuth}
            >
              {t.authLoginCta}
            </button>
          ) : (
            <>
              {micFallbackMode && canUseFallbackMic ? (
                <button
                  type="button"
                  className={`voice-badge-icon ${callState === 'recording' ? 'voice-badge-recording' : (micBlocked ? 'voice-badge-muted' : '')}`}
                  data-testid="voice-call-mic-fallback-btn"
                  onClick={handleToggleRecordingFallback}
                  disabled={callState === 'thinking'}
                  aria-label={callState === 'recording' ? t.voiceCallRecordStop : t.voiceCallRecordStart}
                  title={callState === 'recording' ? t.voiceCallRecordStop : t.voiceCallRecordStart}
                >
                  <MicOnIcon />
                </button>
              ) : (
                <button
                  type="button"
                  className={`voice-badge-icon ${muted ? 'voice-badge-muted' : ''}`}
                  onClick={handleToggleMute}
                  aria-pressed={muted}
                  aria-label={muted ? t.voiceCallUnmute : t.voiceCallMute}
                  title={muted ? t.voiceCallUnmute : t.voiceCallMute}
                >
                  {muted ? <MicOffIcon /> : <MicOnIcon />}
                </button>
              )}

              <button
                type="button"
                className={`voice-badge-icon ${!speakerEnabled ? 'voice-badge-muted' : ''}`}
                onClick={handleToggleSpeaker}
                aria-pressed={!speakerEnabled}
                aria-label={speakerEnabled ? t.voiceCallSpeakerOff : t.voiceCallSpeakerOn}
                title={speakerEnabled ? t.voiceCallSpeakerOff : t.voiceCallSpeakerOn}
              >
                {speakerEnabled ? <SpeakerOnIcon /> : <SpeakerOffIcon />}
              </button>
            </>
          )}

          <button
            type="button"
            className="voice-badge-end"
            onClick={onClose}
            data-testid="voice-call-end-button"
            aria-label={t.voiceCallEnd}
            title={t.voiceCallEnd}
          >
            ×
          </button>
        </div>
      </div>

      <div className="voice-inline-center">
        <div
          ref={logoRef}
          className={`welcome-emblem-stage voice-inline-emblem ${isGlowing ? 'voice-emblem-speaking' : ''}`}
          data-testid="welcome-emblem-stage"
        >
          <div className="welcome-emblem-aura" aria-hidden="true" />
          <EmblemIcon className="welcome-emblem-svg" />
        </div>

        {(liveTranscript || latestTurn || callError) && (
          <div className="voice-inline-caption">
            {liveTranscript && (
              <p className="voice-caption-live" dir="auto">{liveTranscript}</p>
            )}
            {!liveTranscript && latestTurn && (
              <p className={`voice-caption-turn ${latestTurn.role === 'assistant' ? 'voice-caption-ai' : ''}`} dir="auto">
                <strong>{latestTurn.role === 'user' ? t.userLabel : t.assistantLabel}:</strong> {latestTurn.text}
              </p>
            )}
            {callError && (
              <div className="voice-caption-error-wrap">
                <p className="voice-caption-error" role="alert" dir="auto">{callError}</p>
                {micBlocked && canUseFallbackMic && (
                  <button
                    type="button"
                    className="voice-retry-mic-btn"
                    data-testid="voice-call-retry-mic"
                    onClick={handleRetryMicrophonePermission}
                  >
                    {isArabic ? 'تفعيل الميكروفون' : 'Enable Microphone'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default VoiceCallModal;
