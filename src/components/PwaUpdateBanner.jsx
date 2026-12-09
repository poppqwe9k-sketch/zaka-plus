import React, { useEffect, useState } from 'react';
import {
  SW_UPDATE_AVAILABLE_EVENT,
  applyPwaUpdate,
  getPendingSwRegistration,
  resolvePwaUpdateCopy
} from '../utils/pwaUpdater.js';

function RefreshUpdateIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  );
}

export default function PwaUpdateBanner({ langCode = 'ar' }) {
  const [registration, setRegistration] = useState(() => {
    const pending = getPendingSwRegistration();
    return pending?.waiting ? pending : null;
  });
  const [dismissed, setDismissed] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const existing = getPendingSwRegistration();
    if (existing?.waiting) {
      setRegistration(existing);
    }

    const onUpdateAvailable = (event) => {
      const nextReg = event?.detail?.registration || getPendingSwRegistration();
      if (nextReg) {
        setRegistration(nextReg);
        setDismissed(false);
        setApplying(false);
      }
    };

    window.addEventListener(SW_UPDATE_AVAILABLE_EVENT, onUpdateAvailable);
    return () => {
      window.removeEventListener(SW_UPDATE_AVAILABLE_EVENT, onUpdateAvailable);
    };
  }, []);

  if (!registration || dismissed) {
    return null;
  }

  const copy = resolvePwaUpdateCopy(langCode);
  const isRtl = langCode === 'ar' || langCode === 'fa' || langCode === 'ur';

  const handleApply = () => {
    if (applying) return;
    setApplying(true);
    applyPwaUpdate(registration);
  };

  return (
    <aside
      className="pwa-update-banner"
      data-testid="pwa-update-banner"
      role="status"
      aria-live="polite"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="pwa-update-leading">
        <span className="pwa-update-icon" aria-hidden="true">
          <RefreshUpdateIcon />
        </span>
        <div className="pwa-update-copy">
          <strong className="pwa-update-title">{copy.title}</strong>
          <span className="pwa-update-subtitle">{copy.subtitle}</span>
        </div>
      </div>

      <div className="pwa-update-actions">
        <button
          type="button"
          className="pwa-update-apply-btn"
          data-testid="pwa-update-apply-btn"
          disabled={applying}
          onClick={handleApply}
        >
          {applying ? copy.updatingButton : copy.updateButton}
        </button>
        <button
          type="button"
          className="pwa-update-dismiss-btn"
          data-testid="pwa-update-dismiss-btn"
          aria-label={copy.dismissLabel}
          onClick={() => setDismissed(true)}
        >
          ×
        </button>
      </div>
    </aside>
  );
}
