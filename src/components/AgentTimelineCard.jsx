import React, { useState } from 'react';
import {
  formatAgentFileSize,
  getAgentToolMeta,
  resolveAgentStepProgressLabel
} from '../shared/agentMode.js';
import { formatLocalizedNumber } from '../utils/localeFormat.js';

function StopTaskIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function DownloadFileIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />
    </svg>
  );
}

function ExternalLinkSmallIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14 5h5v5" />
      <path d="M10 14L19 5" />
      <path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

function CodeTerminalIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <polyline points="8 9 11 12 8 15" />
      <line x1="13" y1="15" x2="17" y2="15" />
      <rect x="3" y="4" width="18" height="16" rx="2" />
    </svg>
  );
}

function PhoneLinkIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <line x1="10" y1="18" x2="14" y2="18" />
    </svg>
  );
}

function CopyCodeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function triggerTextFileDownload(file) {
  if (!file || typeof document === 'undefined') return;
  const blob = new Blob([file.content || ''], {
    type: file.mimeType || 'text/plain;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename || 'agent-output.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const PHASE_TEXT = {
  ar: {
    plan: 'خطة الوكيل (ReAct)',
    planning: 'جاري التفكير وبناء خطة التنفيذ…',
    reviewing: 'جاري مراجعة الإجابة والتحقق منها قبل الإرسال…',
    reviewedOk: '✓ تمت مراجعة الإجابة',
    reviewedFixed: '✓ تمت مراجعة الإجابة وتصحيحها',
    codeLabel: 'الكود المُنفّذ',
    codeOutputLabel: 'نتيجة التشغيل (Stdout)',
    deepLinksLabel: 'روابط وأوامر الهاتف الجاهزة',
    copyCodeLabel: 'نسخ الكود',
    copiedLabel: 'تم النسخ ✓'
  },
  en: {
    plan: 'Agent Plan (ReAct)',
    planning: 'Thinking and planning steps…',
    reviewing: 'Reviewing and verifying the answer before sending…',
    reviewedOk: '✓ Answer reviewed',
    reviewedFixed: '✓ Answer reviewed and corrected',
    codeLabel: 'Executed Code',
    codeOutputLabel: 'Execution Output (Stdout)',
    deepLinksLabel: 'Phone Deep Links & Intents',
    copyCodeLabel: 'Copy code',
    copiedLabel: 'Copied ✓'
  },
  fr: {
    plan: 'Plan de l’agent',
    planning: 'Planification…',
    reviewing: 'Vérification de la réponse avant envoi…',
    reviewedOk: '✓ Réponse vérifiée',
    reviewedFixed: '✓ Réponse vérifiée et corrigée',
    codeLabel: 'Code exécuté',
    codeOutputLabel: 'Sortie d’exécution',
    deepLinksLabel: 'Liens profonds & commandes mobile',
    copyCodeLabel: 'Copier',
    copiedLabel: 'Copié ✓'
  },
  es: {
    plan: 'Plan del agente',
    planning: 'Planificando…',
    reviewing: 'Revisando la respuesta antes de enviar…',
    reviewedOk: '✓ Respuesta revisada',
    reviewedFixed: '✓ Respuesta revisada y corregida',
    codeLabel: 'Código ejecutado',
    codeOutputLabel: 'Salida de ejecución',
    deepLinksLabel: 'Enlaces profundos del teléfono',
    copyCodeLabel: 'Copiar',
    copiedLabel: 'Copiado ✓'
  },
  de: {
    plan: 'Agentenplan',
    planning: 'Planung…',
    reviewing: 'Antwort wird vor dem Senden geprüft…',
    reviewedOk: '✓ Antwort geprüft',
    reviewedFixed: '✓ Antwort geprüft und korrigiert',
    codeLabel: 'Ausgeführter Code',
    codeOutputLabel: 'Ausgabe',
    deepLinksLabel: 'Smartphone Deep-Links & Intents',
    copyCodeLabel: 'Kopieren',
    copiedLabel: 'Kopiert ✓'
  },
  tr: {
    plan: 'Ajan planı',
    planning: 'Planlanıyor…',
    reviewing: 'Yanıt gönderilmeden önce inceleniyor…',
    reviewedOk: '✓ Yanıt incelendi',
    reviewedFixed: '✓ Yanıt incelendi ve düzeltildi',
    codeLabel: 'Çalıştırılan Kod',
    codeOutputLabel: 'Çalıştırma Çıktısı',
    deepLinksLabel: 'Telefon Derin Bağlantıları',
    copyCodeLabel: 'Kopyala',
    copiedLabel: 'Kopyalandı ✓'
  },
  hi: {
    plan: 'एजेंट योजना',
    planning: 'योजना बनाई जा रही है…',
    reviewing: 'भेजने से पहले उत्तर की समीक्षा हो रही है…',
    reviewedOk: '✓ उत्तर की समीक्षा हो गई',
    reviewedFixed: '✓ उत्तर की समीक्षा कर सुधार किया गया',
    codeLabel: 'निष्पादित कोड',
    codeOutputLabel: 'निष्पादन परिणाम',
    deepLinksLabel: 'फ़ोन डीप लिंक और कमांड',
    copyCodeLabel: 'कोड कॉपी करें',
    copiedLabel: 'कॉपी हो गया ✓'
  },
  sw: {
    plan: 'Mpango wa Wakala',
    planning: 'Inapanga…',
    reviewing: 'Inakagua jibu kabla ya kutuma…',
    reviewedOk: '✓ Jibu limekaguliwa',
    reviewedFixed: '✓ Jibu limekaguliwa na kurekebishwa',
    codeLabel: 'Msimbo Uliotekelezwa',
    codeOutputLabel: 'Matokeo ya Utekelezaji',
    deepLinksLabel: 'Viungo vya Moja kwa Moja vya Simu',
    copyCodeLabel: 'Nakili msimbo',
    copiedLabel: 'Imenakiliwa ✓'
  }
};

export default function AgentTimelineCard({ task, langCode = 'en', t, onStop }) {
  const [copiedStepNum, setCopiedStepNum] = useState(null);

  if (!task || typeof task !== 'object') return null;

  const steps = Array.isArray(task.steps) ? task.steps : [];
  const files = Array.isArray(task.files) ? task.files : [];
  const maxSteps = task.maxSteps || 8;
  const isRunning = task.status === 'running';
  const plan = Array.isArray(task.plan) ? task.plan : [];
  const phase = task.phase || 'done';
  const phaseText = PHASE_TEXT[langCode] || PHASE_TEXT.en;
  const completedCount = steps.filter((s) => s.status === 'completed').length;

  const statusLabel = isRunning
    ? t.agentRunning
    : (task.status === 'stopped'
      ? t.agentStopped
      : (task.status === 'error' ? t.agentError : t.agentCompleted));

  const handleCopyCode = async (stepNumber, snippet) => {
    if (!snippet) return;
    try {
      await navigator.clipboard?.writeText(snippet);
      setCopiedStepNum(stepNumber);
      window.setTimeout(() => {
        setCopiedStepNum((prev) => (prev === stepNumber ? null : prev));
      }, 1800);
    } catch {
      setCopiedStepNum(stepNumber);
      window.setTimeout(() => {
        setCopiedStepNum((prev) => (prev === stepNumber ? null : prev));
      }, 1800);
    }
  };

  return (
    <section
      className="agent-timeline-card"
      data-testid="agent-timeline-card"
      data-status={task.status || 'completed'}
      aria-label={t.agentMode}
    >
      <div className="agent-timeline-header">
        <div className="agent-timeline-meta">
          <h3 className="agent-timeline-title">{t.agentMode}</h3>
          <div className="agent-timeline-submeta">
            <span className={`agent-status-text agent-status-${task.status || 'completed'}`}>
              {statusLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="agent-step-counter">
              {formatLocalizedNumber(steps.length, langCode)} {t.agentStepCountOf} {formatLocalizedNumber(maxSteps, langCode)} {t.agentStepUnit}
            </span>
          </div>
        </div>

        {isRunning && typeof onStop === 'function' && (
          <button
            type="button"
            className="agent-stop-button"
            data-testid="agent-stop-button"
            onClick={onStop}
          >
            <StopTaskIcon />
            <span>{t.agentStop}</span>
          </button>
        )}
      </div>

      {(plan.length > 0 || (isRunning && phase === 'planning')) && (
        <div className="agent-plan" data-testid="agent-plan">
          <div className="agent-plan-title">{phaseText.plan}</div>
          {plan.length === 0 ? (
            <div className="agent-plan-loading">{phaseText.planning}</div>
          ) : (
            <ol className="agent-plan-list">
              {plan.map((item, idx) => {
                const done = idx < completedCount || (!isRunning && task.status === 'completed');
                const active = isRunning && phase === 'executing' && idx === completedCount;
                return (
                  <li
                    key={`plan-${idx}`}
                    className={`agent-plan-item${done ? ' is-done' : ''}${active ? ' is-active' : ''}`}
                    dir="auto"
                  >
                    <span className="agent-plan-mark" aria-hidden="true">{done ? '✓' : (active ? '▸' : idx + 1)}</span>
                    <span>{item}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {isRunning && phase === 'reviewing' && (
        <div className="agent-review-status">{phaseText.reviewing}</div>
      )}
      {!isRunning && task.review?.reviewed && (
        <div className="agent-review-status is-done">
          {task.review.revised ? phaseText.reviewedFixed : phaseText.reviewedOk}
        </div>
      )}

      {steps.length > 0 ? (
        <ol className="agent-timeline-list" data-testid="agent-timeline-steps">
          {steps.map((step) => {
            const toolMeta = getAgentToolMeta(step.toolName, langCode);
            const stepStatus = step.status || 'completed';
            const progressLabel = step.progressLabel || resolveAgentStepProgressLabel(step.toolName, stepStatus, langCode);
            const deepLinks = Array.isArray(step.deepLinks) ? step.deepLinks : [];
            const hasCodeBlock = Boolean(step.codeSnippet || step.codeOutput);

            return (
              <li
                key={`step-${step.stepNumber}`}
                className={`agent-step-item agent-step-${stepStatus}`}
                data-testid={`agent-step-${step.stepNumber}`}
              >
                <div className="agent-step-rail" aria-hidden="true">
                  <span className="agent-step-number">{formatLocalizedNumber(step.stepNumber, langCode)}</span>
                </div>

                <div className="agent-step-body">
                  <div className="agent-step-status-row">
                    <span
                      className={`agent-progress-tag agent-progress-${stepStatus}`}
                      data-testid={`agent-step-progress-${step.stepNumber}`}
                    >
                      {progressLabel}
                    </span>
                  </div>

                  <div className="agent-step-field">
                    <span className="agent-field-label">{t.agentStepPlan}:</span>
                    <span className="agent-field-value" dir="auto">{step.plan}</span>
                  </div>

                  <div className="agent-step-field">
                    <span className="agent-field-label">{t.agentStepTool}:</span>
                    <span className="agent-field-value agent-tool-line">
                      <strong>{toolMeta.label}</strong>
                      {step.toolArgsSummary ? (
                        <bdi className="agent-tool-args">
                          ({step.toolArgsSummary})
                        </bdi>
                      ) : null}
                    </span>
                  </div>

                  {(step.resultSummary || stepStatus === 'running') && (
                    <div className="agent-step-field">
                      <span className="agent-field-label">{t.agentStepResult}:</span>
                      <span className="agent-field-value" dir="auto">
                        {stepStatus === 'running' && !step.resultSummary
                          ? progressLabel
                          : step.resultSummary}
                      </span>
                    </div>
                  )}

                  {hasCodeBlock && (
                    <div className="agent-code-panel" data-testid="agent-step-code-panel">
                      <div className="agent-code-header">
                        <span className="agent-code-meta">
                          <CodeTerminalIcon />
                          <span>{phaseText.codeLabel}</span>
                          <span className="agent-code-lang" dir="ltr">
                            {(step.codeLanguage || 'python').toUpperCase()}
                          </span>
                        </span>
                        {step.codeSnippet && (
                          <button
                            type="button"
                            className="agent-code-copy-btn"
                            data-testid="agent-copy-code-button"
                            onClick={() => handleCopyCode(step.stepNumber, step.codeSnippet)}
                          >
                            <CopyCodeIcon />
                            <span>
                              {copiedStepNum === step.stepNumber ? phaseText.copiedLabel : phaseText.copyCodeLabel}
                            </span>
                          </button>
                        )}
                      </div>
                      {step.codeSnippet && (
                        <pre className="agent-code-pre" dir="ltr">
                          <code>{step.codeSnippet}</code>
                        </pre>
                      )}
                      {step.codeOutput && (
                        <div className="agent-code-output" data-testid="agent-step-code-output">
                          <div className="agent-code-output-label">{phaseText.codeOutputLabel}</div>
                          <pre className="agent-code-output-pre" dir="ltr">{step.codeOutput}</pre>
                        </div>
                      )}
                    </div>
                  )}

                  {deepLinks.length > 0 && (
                    <div className="agent-deeplinks-section" data-testid="agent-step-deeplinks">
                      <div className="agent-deeplinks-label">{phaseText.deepLinksLabel}</div>
                      <div className="agent-deeplinks-row">
                        {deepLinks.map((dl, idx) => {
                          const isHttpLink = /^https?:/i.test(dl.uri);
                          return (
                            <a
                              key={`${dl.uri}-${idx}`}
                              href={dl.uri}
                              {...(isHttpLink ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                              className="agent-deeplink-btn"
                              data-testid="agent-deeplink-action"
                            >
                              <PhoneLinkIcon />
                              <span className="agent-deeplink-text">
                                <span className="agent-deeplink-title">{dl.title}</span>
                                {dl.packageName ? (
                                  <code className="agent-deeplink-pkg" dir="ltr">{dl.packageName}</code>
                                ) : null}
                              </span>
                              <ExternalLinkSmallIcon />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {Array.isArray(step.sources) && step.sources.length > 0 && (
                    <div className="agent-step-sources">
                      {step.sources.map((src, idx) => (
                        <a
                          key={`${src.uri}-${idx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="agent-source-link"
                        >
                          <span>{src.title}</span>
                          <ExternalLinkSmallIcon />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : isRunning ? (
        <div className="agent-planning-state" role="status">
          {phaseText.planning}
        </div>
      ) : null}

      {task.status === 'stopped' && (
        <div className="agent-stopped-notice" data-testid="agent-stopped-notice" role="status">
          {t.agentStoppedNotice}
        </div>
      )}

      {files.length > 0 && (
        <div className="agent-files-bar" data-testid="agent-files-bar">
          <div className="agent-files-heading">{t.agentFilesHeading}</div>
          <div className="agent-files-list">
            {files.map((file) => (
              <button
                key={file.id || file.filename}
                type="button"
                className="agent-download-button"
                data-testid="agent-download-file"
                onClick={() => triggerTextFileDownload(file)}
              >
                <DownloadFileIcon />
                <span dir="ltr">{file.filename}</span>
                <span className="agent-file-size" dir="ltr">
                  ({formatAgentFileSize(file.sizeBytes)})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
