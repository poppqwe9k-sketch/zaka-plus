import React from 'react';
import { formatAgentFileSize, getAgentToolMeta } from '../shared/agentMode.js';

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
    plan: 'خطة الوكيل',
    planning: 'جاري التخطيط…',
    reviewing: '🔍 جاري مراجعة الإجابة قبل الإرسال…',
    reviewedOk: '✓ تمت مراجعة الإجابة',
    reviewedFixed: '✓ تمت مراجعة الإجابة وتصحيحها'
  },
  en: {
    plan: 'Agent plan',
    planning: 'Planning…',
    reviewing: '🔍 Reviewing the answer before sending…',
    reviewedOk: '✓ Answer reviewed',
    reviewedFixed: '✓ Answer reviewed and corrected'
  }
};

export default function AgentTimelineCard({ task, langCode = 'ar', t, onStop }) {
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
              {steps.length} {t.agentStepCountOf} {maxSteps} {t.agentStepUnit}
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
                    <span className="agent-plan-mark" aria-hidden="true">{done ? '✓' : (active ? '●' : idx + 1)}</span>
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

            return (
              <li
                key={`step-${step.stepNumber}`}
                className={`agent-step-item agent-step-${step.status || 'completed'}`}
                data-testid={`agent-step-${step.stepNumber}`}
              >
                <div className="agent-step-rail" aria-hidden="true">
                  <span className="agent-step-number">{step.stepNumber}</span>
                </div>

                <div className="agent-step-body">
                  <div className="agent-step-field">
                    <span className="agent-field-label">{t.agentStepPlan}:</span>
                    <span className="agent-field-value">{step.plan}</span>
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

                  {(step.resultSummary || step.status === 'running') && (
                    <div className="agent-step-field">
                      <span className="agent-field-label">{t.agentStepResult}:</span>
                      <span className="agent-field-value" dir="auto">
                        {step.status === 'running' && !step.resultSummary
                          ? t.agentRunning
                          : step.resultSummary}
                      </span>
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
          {t.agentRunning}...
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
