import React, { useEffect, useState } from 'react';
import { formatVideoElapsedTime } from '../shared/videoGeneration.js';
import { formatDurationSeconds, formatLocalizedNumber } from '../utils/localeFormat.js';

function VideoDownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />
    </svg>
  );
}

function CancelVideoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function triggerMp4Download(url, filename = `plus-ai-video-${Date.now()}.mp4`) {
  if (!url || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function VideoGenerationCard({ task, langCode = 'en', t, onCancel }) {
  const [elapsedMs, setElapsedMs] = useState(() => Math.max(0, Date.now() - (task?.createdAt || Date.now())));
  const [blobUrl, setBlobUrl] = useState('');
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [playbackError, setPlaybackError] = useState('');

  const isWaiting = task?.status === 'submitting' || task?.status === 'polling';
  const isCompleted = task?.status === 'completed';

  useEffect(() => {
    if (!isWaiting) return undefined;
    const startedAt = task?.createdAt || Date.now();
    setElapsedMs(Math.max(0, Date.now() - startedAt));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isWaiting, task?.createdAt]);

  const rawRemoteUrl = task?.videoUrl
    || (task?.interactionId ? `/api/video?id=${encodeURIComponent(task.interactionId)}&raw=1` : '');

  useEffect(() => {
    if (!isCompleted || !rawRemoteUrl) {
      setBlobUrl('');
      setLoadingBlob(false);
      return undefined;
    }

    if (rawRemoteUrl.startsWith('blob:') || rawRemoteUrl.startsWith('data:')) {
      setBlobUrl(rawRemoteUrl);
      setLoadingBlob(false);
      setPlaybackError('');
      return undefined;
    }

    let cancelled = false;
    let objectUrl = '';
    setLoadingBlob(true);
    setPlaybackError('');

    fetch(rawRemoteUrl)
      .then(async (res) => {
        if (!res.ok) {
          let errMsg = t.videoFailedNotice;
          try {
            const errJson = await res.json();
            if (errJson?.error) errMsg = errJson.error;
          } catch {
            // Keep generic fallback.
          }
          throw new Error(errMsg);
        }
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setLoadingBlob(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setPlaybackError(err instanceof Error && err.message ? err.message : t.videoFailedNotice);
        setLoadingBlob(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isCompleted, rawRemoteUrl, t.videoFailedNotice]);

  if (!task || typeof task !== 'object') return null;

  const isPortrait = task.aspectRatio === '9:16';

  return (
    <section
      className="video-generation-card"
      data-testid="video-generation-card"
      data-status={task.status || 'completed'}
      aria-label={t.videoMode}
    >
      <div className="video-card-header">
        <div className="video-card-title-group">
          <h3 className="video-card-title">{t.videoMode}</h3>
          <div className="video-card-meta">
            <span>{isPortrait ? t.videoAspectPortrait : t.videoAspectLandscape}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDurationSeconds(parseInt(task.duration || '10', 10) || 10, langCode)}</span>
          </div>
        </div>

        {isWaiting && typeof onCancel === 'function' && (
          <button
            type="button"
            className="video-cancel-button"
            data-testid="video-cancel-button"
            onClick={onCancel}
          >
            <CancelVideoIcon />
            <span>{t.videoCancelWait}</span>
          </button>
        )}
      </div>

      {isWaiting && (
        <div className="video-waiting-screen" data-testid="video-waiting-screen" role="status" aria-live="polite">
          <div className="video-waiting-spinner" aria-hidden="true" />
          <div className="video-waiting-copy">
            <div className="video-waiting-heading">{t.videoGeneratingTitle}</div>
            <div className="video-waiting-sub">{t.videoPollingHint}</div>
            <div className="video-waiting-stats">
              <span>{t.videoElapsedLabel}: <strong dir="ltr">{formatVideoElapsedTime(elapsedMs)}</strong></span>
              <span aria-hidden="true">·</span>
              <span>{t.videoPollCountLabel} <strong>{formatLocalizedNumber(task.pollCount || 0, langCode)}</strong></span>
            </div>
          </div>
        </div>
      )}

      {task.status === 'cancelled' && (
        <div className="video-status-notice video-status-cancelled" data-testid="video-cancelled-notice" role="status">
          {t.videoCancelledNotice}
        </div>
      )}

      {task.status === 'failed' && (
        <div className="video-status-notice video-status-error" data-testid="video-error-box" role="alert">
          {task.errorMessage || t.videoFailedNotice}
        </div>
      )}

      {isCompleted && (
        <div className="video-result-wrap">
          {loadingBlob && (
            <div className="video-loading-file" role="status">
              {t.videoLoadingFile}
            </div>
          )}

          {playbackError && !loadingBlob && (
            <div className="video-status-notice video-status-error" data-testid="video-error-box" role="alert">
              {playbackError}
            </div>
          )}

          {blobUrl && !loadingBlob && (
            <>
              <div className={`video-player-frame ${isPortrait ? 'video-frame-portrait' : 'video-frame-landscape'}`}>
                <video
                  controls
                  playsInline
                  preload="metadata"
                  src={blobUrl}
                  data-testid="generated-video-player"
                  className={isPortrait ? 'video-player-portrait' : 'video-player-landscape'}
                />
              </div>
              <div className="video-actions-row">
                <button
                  type="button"
                  className="video-download-button"
                  data-testid="video-download-mp4"
                  onClick={() => triggerMp4Download(blobUrl, `plus-ai-video-${task.createdAt || Date.now()}.mp4`)}
                >
                  <VideoDownloadIcon />
                  <span>{t.videoDownloadMp4}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
