import React, { useState } from 'react';

function PhoneActionShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="7" y="2.5" width="10" height="19" rx="2" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function CheckConfirmIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function CancelXIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6l-12 12" />
    </svg>
  );
}

export default function PhoneControlCard({
  task,
  langCode = 'ar',
  t,
  onApprove,
  onCancel
}) {
  const [expandedCodeIds, setExpandedCodeIds] = useState({});
  const [copiedId, setCopiedId] = useState('');

  if (!task || typeof task !== 'object') return null;

  const isArabic = langCode === 'ar';
  const commands = Array.isArray(task.commands) ? task.commands : [];
  if (commands.length === 0) return null;

  function toggleIntentPreview(commandId) {
    setExpandedCodeIds((prev) => ({
      ...prev,
      [commandId]: !prev[commandId]
    }));
  }

  async function handleCopyIntent(command) {
    const snippet = [
      '// Android Kotlin Intent',
      command.kotlinSnippet || '',
      '',
      '// Structured JSON Command',
      command.jsonPayload || JSON.stringify(command.androidIntent || {}, null, 2)
    ].join('\n');
    try {
      await navigator.clipboard?.writeText(snippet);
      setCopiedId(command.commandId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === command.commandId ? '' : prev));
      }, 1800);
    } catch {
      // Ignore clipboard permission denials cleanly.
    }
  }

  function resolveStatusLabel(status) {
    switch (status) {
      case 'pending_confirmation':
        return t.phoneControlPendingStatus || (isArabic ? 'بانتظار موافقتك' : 'Awaiting approval');
      case 'executing':
        return t.phoneControlExecutingStatus || (isArabic ? 'جاري التنفيذ...' : 'Executing...');
      case 'simulated_executed':
        return t.phoneControlSimulatedStatus || (isArabic ? 'تمت المحاكاة بنجاح' : 'Simulated');
      case 'cancelled':
        return t.phoneControlCancelledStatus || (isArabic ? 'تم الإلغاء' : 'Cancelled');
      case 'stopped_emergency':
        return t.phoneControlEmergencyStoppedStatus || (isArabic ? 'إيقاف طارئ' : 'Emergency stopped');
      default:
        return t.phoneControlPendingStatus || (isArabic ? 'بانتظار موافقتك' : 'Awaiting approval');
    }
  }

  function resolveRiskLabel(riskLevel) {
    if (riskLevel === 'high') {
      return isArabic ? 'حساس — يتطلب تأكيداً صريحاً' : 'Sensitive · Explicit consent';
    }
    if (riskLevel === 'medium') {
      return isArabic ? 'تعديل إعداد النظام' : 'System configuration';
    }
    return isArabic ? 'إجراء آمن' : 'Standard action';
  }

  return (
    <section
      className="phone-control-card"
      data-testid="phone-control-card"
      data-status={task.status || 'pending_confirmation'}
      aria-label={t.phoneControlMode || (isArabic ? 'التحكم بالهاتف' : 'Phone Control')}
    >
      <header className="phone-control-header">
        <div className="phone-control-heading">
          <span className="phone-control-icon-box" aria-hidden="true">
            <PhoneActionShieldIcon />
          </span>
          <div>
            <h3 className="phone-control-title">
              {t.phoneControlCardTitle || (isArabic ? 'تأكيد تنفيذ أمر الهاتف' : 'Phone Action Confirmation')}
            </h3>
            <div className="phone-control-meta">
              <span className={`phone-control-status phone-status-${task.status || 'pending_confirmation'}`}>
                {resolveStatusLabel(task.status)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t.phoneControlBrowserSimLabel || (isArabic ? 'وضع المحاكاة (المتصفح)' : 'Browser Simulation Mode')}</span>
            </div>
          </div>
        </div>
      </header>

      <div className="phone-control-commands">
        {commands.map((cmd, idx) => {
          const isPending = cmd.status === 'pending_confirmation';
          const isExecuting = cmd.status === 'executing';
          const isSimulated = cmd.status === 'simulated_executed';
          const isCancelled = cmd.status === 'cancelled';
          const isEmergency = cmd.status === 'stopped_emergency';
          const showIntentCode = isSimulated || Boolean(expandedCodeIds[cmd.commandId]);

          return (
            <div
              key={cmd.commandId || `cmd-${idx}`}
              className="phone-command-block"
              data-testid={`phone-command-${idx}`}
            >
              <div className="phone-command-action-row">
                <strong className="phone-command-action-title" dir="auto">{cmd.actionTitle}</strong>
                <span className="phone-command-risk">{resolveRiskLabel(cmd.riskLevel)}</span>
              </div>

              {cmd.actionSummary && (
                <p className="phone-command-summary" dir="auto">{cmd.actionSummary}</p>
              )}

              <dl className="phone-command-table">
                <div className="phone-command-kv">
                  <dt>{isArabic ? 'الأداة البرمجية' : 'Tool'}</dt>
                  <dd className="phone-mono" dir="ltr">{cmd.toolName}</dd>
                </div>
                <div className="phone-command-kv">
                  <dt>{isArabic ? 'الهدف' : 'Target'}</dt>
                  <dd dir="auto">{cmd.targetSummary}</dd>
                </div>
                <div className="phone-command-kv">
                  <dt>{isArabic ? 'حزمة أندرويد' : 'Android Package'}</dt>
                  <dd className="phone-mono" dir="ltr">{cmd.androidIntent?.packageName || 'android'}</dd>
                </div>
                <div className="phone-command-kv">
                  <dt>{isArabic ? 'Android Intent' : 'Android Intent'}</dt>
                  <dd className="phone-mono" dir="ltr">{cmd.androidIntent?.action || 'ACTION_VIEW'}</dd>
                </div>
              </dl>

              {isPending && (
                <div className="phone-control-actions" data-testid="phone-control-confirmation-actions">
                  <button
                    type="button"
                    className="phone-btn-approve"
                    data-testid="phone-control-approve-btn"
                    onClick={() => onApprove?.(cmd.commandId)}
                  >
                    <CheckConfirmIcon />
                    <span>{t.phoneControlApproveBtn || (isArabic ? 'موافقة' : 'Approve')}</span>
                  </button>
                  <button
                    type="button"
                    className="phone-btn-cancel"
                    data-testid="phone-control-cancel-btn"
                    onClick={() => onCancel?.(cmd.commandId)}
                  >
                    <CancelXIcon />
                    <span>{t.phoneControlCancelBtn || (isArabic ? 'إلغاء' : 'Cancel')}</span>
                  </button>
                  <button
                    type="button"
                    className="phone-btn-inspect"
                    data-testid="phone-control-inspect-btn"
                    aria-expanded={showIntentCode}
                    onClick={() => toggleIntentPreview(cmd.commandId)}
                  >
                    {showIntentCode
                      ? (isArabic ? 'إخفاء كود Android' : 'Hide Android Code')
                      : (isArabic ? 'معاينة كود Android' : 'Preview Android Code')}
                  </button>
                </div>
              )}

              {isExecuting && (
                <div className="phone-status-notice is-executing" role="status" data-testid="phone-control-executing-notice">
                  {t.phoneControlDispatching || (isArabic
                    ? 'جاري إرسال الأمر إلى جسر المحاكاة الآمن...'
                    : 'Dispatching command to simulation bridge...')}
                </div>
              )}

              {isSimulated && cmd.simulation && (
                <div className="phone-status-notice is-simulated" role="status" data-testid="phone-control-simulation-notice">
                  <div className="phone-sim-headline">{cmd.simulation.bridgeStatus}</div>
                  <p dir="auto">{cmd.simulation.simulationMessage}</p>
                </div>
              )}

              {isCancelled && (
                <div className="phone-status-notice is-cancelled" role="status" data-testid="phone-control-cancelled-notice">
                  {t.phoneControlCancelledNotice || (isArabic
                    ? 'تم إلغاء تنفيذ الأمر بناءً على اختيارك.'
                    : 'Command execution cancelled before dispatch.')}
                </div>
              )}

              {isEmergency && (
                <div className="phone-status-notice is-emergency" role="status" data-testid="phone-control-emergency-notice">
                  {t.phoneControlEmergencyNotice || (isArabic
                    ? 'تم إيقاف المساعد والأمر فوراً عبر زر الإيقاف الطارئ.'
                    : 'Stopped immediately via Emergency Stop.')}
                </div>
              )}

              {showIntentCode && (
                <div className="phone-intent-preview" data-testid="phone-control-intent-code">
                  <div className="phone-intent-bar">
                    <span>{isArabic ? 'كود الربط مع نظام Android (APK Intent & JSON)' : 'Android APK Intent & Structured JSON'}</span>
                    <button
                      type="button"
                      className="phone-copy-btn"
                      onClick={() => handleCopyIntent(cmd)}
                    >
                      {copiedId === cmd.commandId
                        ? (t.codeCopied || (isArabic ? 'تم النسخ' : 'Copied'))
                        : (t.copyCode || (isArabic ? 'نسخ' : 'Copy'))}
                    </button>
                  </div>
                  {cmd.kotlinSnippet && (
                    <pre className="phone-code-block" dir="ltr"><code>{cmd.kotlinSnippet}</code></pre>
                  )}
                  <pre className="phone-code-block" dir="ltr"><code>{cmd.jsonPayload}</code></pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
