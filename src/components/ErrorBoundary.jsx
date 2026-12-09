import React from 'react';

function isStaleReactChunkError(error) {
  const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error || '');
  return (
    /Cannot read properties of null \(reading ['"]?use(?:State|Effect|Ref|Memo|Callback|Context|Reducer)['"]?\)/i.test(msg)
    || /Invalid hook call/i.test(msg)
    || /Failed to fetch dynamically imported module/i.test(msg)
    || /Importing a module script failed/i.test(msg)
  );
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error || '')
    };
  }

  componentDidCatch(error) {
    console.error('Plus AI UI ErrorBoundary caught error:', error);
    if (typeof window !== 'undefined' && isStaleReactChunkError(error)) {
      const recoveryKey = 'zaka-react-chunk-recover-v31';
      try {
        if (!window.sessionStorage.getItem(recoveryKey)) {
          window.sessionStorage.setItem(recoveryKey, '1');
          const clearCaches = 'caches' in window
            ? window.caches.keys()
                .then((keys) => Promise.all(
                  keys.filter((k) => k.startsWith('zaka-plus-')).map((k) => window.caches.delete(k))
                ))
                .catch(() => {})
            : Promise.resolve();
          clearCaches.finally(() => {
            window.location.reload();
          });
        }
      } catch {
        // Ignore storage/reload restrictions.
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div dir="rtl" className="error-boundary-shell">
          <div className="error-boundary-card">
            <img
              src="/logo.png?v=6"
              alt="Plus AI"
              width="48"
              height="48"
              className="error-boundary-logo"
            />
            <h2 className="error-boundary-title">حدث خطأ غير متوقع في الواجهة</h2>
            <p className="error-boundary-text">
              يرجى إعادة تحميل الصفحة للمتابعة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="error-boundary-btn"
            >
              إعادة التحميل
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
