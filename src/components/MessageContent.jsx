import React, { useEffect, useRef, useState } from 'react';
import { parseMessageSegments, splitInlineCode } from '../shared/smartCode.js';

function CopyCodeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CopiedCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export default function MessageContent({
  content = '',
  copyLabel = 'نسخ الكود',
  copiedLabel = 'تم النسخ'
}) {
  const [copiedIndex, setCopiedIndex] = useState(null);
  const resetTimerRef = useRef(null);

  useEffect(() => () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
  }, []);

  async function handleCopyCode(codeText, index) {
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const helper = document.createElement('textarea');
        helper.value = codeText;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand('copy');
        document.body.removeChild(helper);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedIndex(index);
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = setTimeout(() => {
        setCopiedIndex((curr) => (curr === index ? null : curr));
      }, 1800);
    }
  }

  const segments = parseMessageSegments(content);
  if (segments.length === 1 && segments[0].type === 'text' && !segments[0].content.includes('`')) {
    return <div className="message-text" dir="auto">{segments[0].content}</div>;
  }

  return (
    <div className="message-text message-rich-content">
      {segments.map((segment, index) => {
        if (segment.type === 'code') {
          const isCopied = copiedIndex === index;
          return (
            <div key={`code-${index}`} className="code-block-card" dir="ltr" data-testid="code-block-card">
              <div className="code-block-header">
                <span className="code-block-lang">{segment.language || 'code'}</span>
                <button
                  type="button"
                  className={`code-block-copy ${isCopied ? 'code-block-copy-done' : ''}`}
                  onClick={() => handleCopyCode(segment.code, index)}
                  aria-label={isCopied ? copiedLabel : copyLabel}
                >
                  {isCopied ? <CopiedCheckIcon /> : <CopyCodeIcon />}
                  <span>{isCopied ? copiedLabel : copyLabel}</span>
                </button>
              </div>
              <pre className="code-block-pre">
                <code>{segment.code}</code>
              </pre>
            </div>
          );
        }

        const inlineParts = splitInlineCode(segment.content);
        return (
          <div key={`text-${index}`} className="message-text-prose" dir="auto">
            {inlineParts.map((part, partIdx) => (
              part.type === 'inline-code' ? (
                <code key={`ic-${partIdx}`} className="inline-code" dir="ltr">
                  {part.content}
                </code>
              ) : (
                <React.Fragment key={`tx-${partIdx}`}>{part.content}</React.Fragment>
              )
            ))}
          </div>
        );
      })}
    </div>
  );
}
