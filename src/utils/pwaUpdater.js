export const SW_UPDATE_AVAILABLE_EVENT = 'plusai:pwa-update-available';

const UPDATE_COPY = {
  ar: {
    title: 'يتوفر تحديث جديد للتطبيق',
    subtitle: 'جاهز للتثبيت فوراً دون مسح بياناتك أو محادثاتك.',
    updateButton: 'تحديث الآن',
    updatingButton: 'جاري التحديث…',
    dismissLabel: 'إغلاق إشعار التحديث'
  },
  en: {
    title: 'A new app update is available',
    subtitle: 'Ready to install immediately without clearing your chats.',
    updateButton: 'Update Now',
    updatingButton: 'Updating…',
    dismissLabel: 'Dismiss update notification'
  },
  fr: {
    title: 'Une nouvelle mise à jour est disponible',
    subtitle: 'Prête à être appliquée sans effacer vos discussions.',
    updateButton: 'Mettre à jour',
    updatingButton: 'Mise à jour…',
    dismissLabel: 'Fermer la notification'
  },
  es: {
    title: 'Hay una nueva actualización disponible',
    subtitle: 'Lista para instalarse sin borrar tus conversaciones.',
    updateButton: 'Actualizar ahora',
    updatingButton: 'Actualizando…',
    dismissLabel: 'Cerrar notificación'
  },
  de: {
    title: 'Ein neues App-Update ist verfügbar',
    subtitle: 'Sofort bereit, ohne deine Chats zu löschen.',
    updateButton: 'Jetzt aktualisieren',
    updatingButton: 'Wird aktualisiert…',
    dismissLabel: 'Hinweis schließen'
  },
  tr: {
    title: 'Yeni bir uygulama güncellemesi mevcut',
    subtitle: 'Sohbetlerinizi silmeden hemen yüklenmeye hazır.',
    updateButton: 'Şimdi Güncelle',
    updatingButton: 'Güncelleniyor…',
    dismissLabel: 'Bildirimi kapat'
  },
  hi: {
    title: 'ऐप का नया अपडेट उपलब्ध है',
    subtitle: 'आपकी चैट हटाए बिना तुरंत इंस्टॉल के लिए तैयार।',
    updateButton: 'अभी अपडेट करें',
    updatingButton: 'अपडेट हो रहा है…',
    dismissLabel: 'सूचना बंद करें'
  },
  sw: {
    title: 'Sasisho jipya la programu linapatikana',
    subtitle: 'Tayari kusakinishwa bila kufuta mazungumzo yako.',
    updateButton: 'Sasisha Sasa',
    updatingButton: 'Inasasisha…',
    dismissLabel: 'Funga taarifa'
  }
};

export function resolvePwaUpdateCopy(langCode = 'ar') {
  const normalized = typeof langCode === 'string' ? langCode.trim().toLowerCase().split('-')[0] : 'en';
  if (UPDATE_COPY[normalized]) return UPDATE_COPY[normalized];
  if (normalized === 'fa' || normalized === 'ur') return UPDATE_COPY.ar;
  return UPDATE_COPY.en;
}

export function inspectServiceWorkerRegistration(registration, hasController = false) {
  if (!registration || typeof registration !== 'object') {
    return { hasWaitingWorker: false, waitingWorker: null };
  }
  const waitingWorker = registration.waiting || null;
  if (!waitingWorker || !hasController) {
    return { hasWaitingWorker: false, waitingWorker: null };
  }
  return { hasWaitingWorker: true, waitingWorker };
}

let activeRegistration = null;
let pendingUpdateCallback = null;
let userRequestedReload = false;
let hasReloaded = false;

export function getPendingSwRegistration() {
  return activeRegistration;
}

export function applyPwaUpdate(registration = activeRegistration, { reloadFn = null } = {}) {
  const targetReg = registration || activeRegistration;
  const doReload = typeof reloadFn === 'function'
    ? reloadFn
    : () => {
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
      };

  const waiting = targetReg?.waiting || null;
  if (!waiting) {
    doReload();
    return false;
  }

  userRequestedReload = true;
  try {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } catch {
    doReload();
    return false;
  }

  // Fallback reload in case controllerchange does not fire quickly in older WebViews.
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      if (!hasReloaded && userRequestedReload) {
        hasReloaded = true;
        doReload();
      }
    }, 2500);
  }
  return true;
}

export function notifySwUpdateAvailable(registration) {
  if (!registration) return;
  activeRegistration = registration;
  if (typeof pendingUpdateCallback === 'function') {
    pendingUpdateCallback(registration);
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(SW_UPDATE_AVAILABLE_EVENT, {
        detail: { registration }
      })
    );
  }
}

export function initPwaAutoUpdater({
  swContainer = typeof navigator !== 'undefined' ? navigator.serviceWorker : null,
  swUrl = '/sw.js',
  checkIntervalMs = 60 * 1000,
  onUpdateAvailable = null,
  reloadFn = null,
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null
} = {}) {
  if (!swContainer || typeof swContainer.register !== 'function') {
    return () => {};
  }

  pendingUpdateCallback = typeof onUpdateAvailable === 'function' ? onUpdateAvailable : null;
  userRequestedReload = false;
  hasReloaded = false;

  const triggerReload = typeof reloadFn === 'function'
    ? reloadFn
    : () => {
        if (win?.location && typeof win.location.reload === 'function') {
          win.location.reload();
        }
      };

  const handleControllerChange = () => {
    if (!userRequestedReload || hasReloaded) return;
    hasReloaded = true;
    triggerReload();
  };

  swContainer.addEventListener?.('controllerchange', handleControllerChange);

  let disposed = false;
  let lastUpdateCheckAt = 0;
  let intervalId = null;
  let unbindTracking = null;

  const safeCheckUpdate = (reg) => {
    if (disposed || !reg || typeof reg.update !== 'function') return;
    const now = Date.now();
    if (now - lastUpdateCheckAt < 10_000) return;
    lastUpdateCheckAt = now;
    Promise.resolve(reg.update()).catch(() => {});
  };

  const trackRegistration = (reg) => {
    if (!reg || disposed) return () => {};
    activeRegistration = reg;

    const initialInspection = inspectServiceWorkerRegistration(reg, Boolean(swContainer.controller));
    if (initialInspection.hasWaitingWorker) {
      notifySwUpdateAvailable(reg);
    }

    const onUpdateFound = () => {
      const installing = reg.installing;
      if (!installing) return;

      const onStateChange = () => {
        if (installing.state === 'installed' && swContainer.controller) {
          notifySwUpdateAvailable(reg);
        }
      };

      installing.addEventListener?.('statechange', onStateChange);
      if (installing.state === 'installed' && swContainer.controller) {
        notifySwUpdateAvailable(reg);
      }
    };

    reg.addEventListener?.('updatefound', onUpdateFound);

    const onFocusOrOnline = () => safeCheckUpdate(reg);
    const onVisibilityChange = () => {
      if (!doc || doc.visibilityState === 'visible') {
        safeCheckUpdate(reg);
      }
    };

    win?.addEventListener?.('focus', onFocusOrOnline);
    win?.addEventListener?.('online', onFocusOrOnline);
    doc?.addEventListener?.('visibilitychange', onVisibilityChange);

    if (checkIntervalMs > 0 && win?.setInterval) {
      intervalId = win.setInterval(() => safeCheckUpdate(reg), checkIntervalMs);
    }

    lastUpdateCheckAt = Date.now();
    Promise.resolve(reg.update?.()).catch(() => {});

    return () => {
      reg.removeEventListener?.('updatefound', onUpdateFound);
      win?.removeEventListener?.('focus', onFocusOrOnline);
      win?.removeEventListener?.('online', onFocusOrOnline);
      doc?.removeEventListener?.('visibilitychange', onVisibilityChange);
      if (intervalId !== null && win?.clearInterval) {
        win.clearInterval(intervalId);
        intervalId = null;
      }
    };
  };

  Promise.resolve(swContainer.register(swUrl, { updateViaCache: 'none' }))
    .then((reg) => {
      if (!disposed) {
        unbindTracking = trackRegistration(reg);
      }
    })
    .catch((err) => {
      console.error('Service worker registration failed:', err);
    });

  return () => {
    disposed = true;
    pendingUpdateCallback = null;
    swContainer.removeEventListener?.('controllerchange', handleControllerChange);
    if (typeof unbindTracking === 'function') {
      unbindTracking();
      unbindTracking = null;
    }
  };
}
