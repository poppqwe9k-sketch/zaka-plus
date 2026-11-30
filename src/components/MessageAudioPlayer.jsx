import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SECOND_TTS_VOICE,
  DEFAULT_TTS_VOICE,
  TTS_PRESET_VOICES,
  convertAudioPayloadToWavBlob,
  pickDistinctSecondVoice
} from '../utils/audioWav.js';

function VolumeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none" />
      <rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function UsersDialogueIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <path d="M20 8v6M23 11h-6" />
    </svg>
  );
}

function DownloadAudioIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />
    </svg>
  );
}

function formatAudioDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function MessageAudioPlayer({ messageId, text, langCode = 'ar', t }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [voiceName, setVoiceName] = useState(DEFAULT_TTS_VOICE);
  const [secondVoiceName, setSecondVoiceName] = useState(DEFAULT_SECOND_TTS_VOICE);
  const [dialogueMode, setDialogueMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const audioRef = useRef(null);
  const audioUrlRef = useRef('');
  const abortRef = useRef(null);
  const autoPlayNextRef = useRef(false);

  const revokeCurrentUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = '';
    }
  }, []);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      revokeCurrentUrl();
    };
  }, [revokeCurrentUrl]);

  useEffect(() => {
    function handleOtherAudioPlay(event) {
      if (event?.detail?.messageId && event.detail.messageId !== messageId && audioRef.current) {
        audioRef.current.pause();
      }
    }
    window.addEventListener('plus-ai-tts-play', handleOtherAudioPlay);
    return () => window.removeEventListener('plus-ai-tts-play', handleOtherAudioPlay);
  }, [messageId]);

  const requestSynthesis = useCallback(async ({
    nextVoice = voiceName,
    nextSecondVoice = secondVoiceName,
    nextDialogue = dialogueMode
  } = {}) => {
    const cleanText = typeof text === 'string' ? text.trim() : '';
    if (!cleanText) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPanelOpen(true);
    setLoading(true);
    setErrorMsg('');
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    try {
      const effectiveSecond = nextSecondVoice === nextVoice
        ? pickDistinctSecondVoice(nextVoice)
        : nextSecondVoice;

      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanText,
          voiceName: nextVoice,
          secondVoiceName: effectiveSecond,
          dialogueMode: nextDialogue,
          langCode,
          outputFormat: 'pcm'
        })
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || payload?.ok === false || !payload?.audioBase64) {
        throw new Error(payload?.error || t.ttsError);
      }

      const { blob, durationSeconds } = convertAudioPayloadToWavBlob(
        payload.audioBase64,
        payload.mimeType || 'audio/L16;codec=pcm;rate=24000',
        { sampleRate: payload.sampleRate || 24000 }
      );

      if (controller.signal.aborted) return;

      const nextUrl = URL.createObjectURL(blob);
      revokeCurrentUrl();
      audioUrlRef.current = nextUrl;
      autoPlayNextRef.current = true;
      if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
        setDuration(durationSeconds);
      }
      setAudioUrl(nextUrl);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setErrorMsg(err instanceof Error && err.message ? err.message : t.ttsError);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }, [dialogueMode, langCode, revokeCurrentUrl, secondVoiceName, t.ttsError, text, voiceName]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (autoPlayNextRef.current) {
      autoPlayNextRef.current = false;
      window.dispatchEvent(new CustomEvent('plus-ai-tts-play', { detail: { messageId } }));
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          setIsPlaying(false);
        });
      }
    }
  }, [audioUrl, messageId]);

  function handleListenClick() {
    if (!panelOpen) {
      setPanelOpen(true);
      if (!audioUrl && !loading) {
        requestSynthesis();
      }
      return;
    }
    if (audioUrl && !loading) {
      handleTogglePlayPause();
    } else if (!loading) {
      requestSynthesis();
    }
  }

  function handleTogglePlayPause() {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (el.paused) {
      window.dispatchEvent(new CustomEvent('plus-ai-tts-play', { detail: { messageId } }));
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => setIsPlaying(false));
      }
    } else {
      el.pause();
    }
  }

  function handleStopAudio() {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    try {
      el.currentTime = 0;
    } catch {
      // Ignore seek error when metadata not ready.
    }
    setCurrentTime(0);
    setIsPlaying(false);
  }

  function handleVoiceChange(event) {
    const nextVoice = event.target.value;
    let nextSecond = secondVoiceName;
    if (dialogueMode && nextSecond === nextVoice) {
      nextSecond = pickDistinctSecondVoice(nextVoice);
      setSecondVoiceName(nextSecond);
    }
    setVoiceName(nextVoice);
    if (panelOpen) {
      requestSynthesis({ nextVoice, nextSecondVoice: nextSecond, nextDialogue: dialogueMode });
    }
  }

  function handleSecondVoiceChange(event) {
    const nextSecond = event.target.value;
    setSecondVoiceName(nextSecond);
    if (panelOpen && dialogueMode) {
      requestSynthesis({ nextVoice: voiceName, nextSecondVoice: nextSecond, nextDialogue: true });
    }
  }

  function handleToggleDialogue() {
    const nextDialogue = !dialogueMode;
    let nextSecond = secondVoiceName;
    if (nextDialogue && nextSecond === voiceName) {
      nextSecond = pickDistinctSecondVoice(voiceName);
      setSecondVoiceName(nextSecond);
    }
    setDialogueMode(nextDialogue);
    if (panelOpen) {
      requestSynthesis({ nextVoice: voiceName, nextSecondVoice: nextSecond, nextDialogue });
    }
  }

  function handleSeek(event) {
    const nextTime = Number(event.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current && Number.isFinite(nextTime)) {
      audioRef.current.currentTime = nextTime;
    }
  }

  const isArabic = langCode === 'ar';

  return (
    <div className="message-audio-bar" data-testid="message-audio-bar">
      <div className="message-audio-trigger-row">
        <button
          type="button"
          className={`listen-button ${panelOpen ? 'listen-button-active' : ''}`}
          data-testid="listen-button"
          aria-expanded={panelOpen}
          onClick={handleListenClick}
        >
          <VolumeIcon />
          <span>{loading ? t.listenLoading : t.listenButton}</span>
        </button>
      </div>

      {panelOpen && (
        <div className="tts-player-card" data-testid="tts-player-card">
          <div className="tts-options-row">
            <label className="tts-voice-picker">
              <span className="tts-field-label">
                {dialogueMode ? t.speakerOneLabel : t.voiceSelectLabel}
              </span>
              <select
                aria-label={dialogueMode ? t.speakerOneLabel : t.voiceSelectLabel}
                data-testid="tts-voice-select"
                value={voiceName}
                disabled={loading}
                onChange={handleVoiceChange}
              >
                {TTS_PRESET_VOICES.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {isArabic ? voice.labelAr : voice.labelEn}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              data-testid="tts-dialogue-toggle"
              className={`tts-dialogue-toggle ${dialogueMode ? 'tts-dialogue-active' : ''}`}
              aria-pressed={dialogueMode}
              disabled={loading}
              onClick={handleToggleDialogue}
            >
              <UsersDialogueIcon />
              <span>{t.dialogueMode}</span>
            </button>

            {dialogueMode && (
              <label className="tts-voice-picker">
                <span className="tts-field-label">{t.speakerTwoLabel}</span>
                <select
                  aria-label={t.speakerTwoLabel}
                  data-testid="tts-second-voice-select"
                  value={secondVoiceName === voiceName ? pickDistinctSecondVoice(voiceName) : secondVoiceName}
                  disabled={loading}
                  onChange={handleSecondVoiceChange}
                >
                  {TTS_PRESET_VOICES.filter((v) => v.id !== voiceName).map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {isArabic ? voice.labelAr : voice.labelEn}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {errorMsg && (
            <div className="tts-error-banner" role="alert">
              <span>{errorMsg}</span>
              <button
                type="button"
                className="tts-retry-btn"
                onClick={() => requestSynthesis()}
              >
                {t.updateAudio}
              </button>
            </div>
          )}

          {audioUrl && (
            <div className="tts-controls-row" data-testid="tts-controls-row">
              <audio
                ref={audioRef}
                src={audioUrl}
                preload="metadata"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setDuration(d);
                }}
                onDurationChange={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setDuration(d);
                }}
                onTimeUpdate={(e) => {
                  setCurrentTime(e.currentTarget.currentTime || 0);
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setDuration(d);
                  }
                }}
              />

              <button
                type="button"
                data-testid="tts-play-pause"
                className="tts-transport-btn tts-play-btn"
                aria-label={isPlaying ? t.pauseAudio : t.playAudio}
                title={isPlaying ? t.pauseAudio : t.playAudio}
                onClick={handleTogglePlayPause}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </button>

              <button
                type="button"
                data-testid="tts-stop"
                className="tts-transport-btn"
                aria-label={t.stopAudio}
                title={t.stopAudio}
                onClick={handleStopAudio}
              >
                <StopIcon />
              </button>

              <div className="tts-progress-wrap">
                <input
                  type="range"
                  className="tts-progress-range"
                  min="0"
                  max={duration > 0 ? duration : 1}
                  step="0.05"
                  value={Math.min(currentTime, duration > 0 ? duration : 1)}
                  onChange={handleSeek}
                  aria-label={t.listenButton}
                />
                <span className="tts-time-label" dir="ltr">
                  {formatAudioDuration(currentTime)} / {formatAudioDuration(duration)}
                </span>
              </div>

              <a
                href={audioUrl}
                download={`plus-ai-${dialogueMode ? 'dialogue' : 'voice'}.wav`}
                className="tts-download-btn"
                data-testid="tts-download"
              >
                <DownloadAudioIcon />
                <span>{t.downloadAudio}</span>
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
