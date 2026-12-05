import React from 'react';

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
