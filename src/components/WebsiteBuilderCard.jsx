import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  buildSafeZipFileName,
  buildWebsitePreviewSrcDoc,
  buildWebsiteZipBlob,
  getFileLanguageLabel,
  sanitizeWebsiteFiles
} from '../shared/websiteBuilder.js';

function PreviewTabIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2.5" /><path d="M8 20h8" /></svg>;
}
function CodeTabIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13.5 6.5l-3 11" /></svg>;
}
function ZipDownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" /></svg>;
}
function CopyCodeIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
}

export default function WebsiteBuilderCard({ project, t }) {
  const incomingFiles = useMemo(() => sanitizeWebsiteFiles(project?.files), [project?.files]);
  const [files, setFiles] = useState(incomingFiles);
  const [activeTab, setActiveTab] = useState('preview');
  const [viewportMode, setViewportMode] = useState('desktop');
  const [selectedPath, setSelectedPath] = useState(() => incomingFiles[0]?.path || 'index.html');
  const [editMode, setEditMode] = useState(false);
  const [copiedPath, setCopiedPath] = useState('');
  const [isZipping, setIsZipping] = useState(false);
  const [zipError, setZipError] = useState('');
  const copyTimerRef = useRef(null);

  useEffect(() => {
    setFiles(incomingFiles);
    setEditMode(false);
    if (incomingFiles.length && !incomingFiles.some((file) => file.path === selectedPath)) setSelectedPath(incomingFiles[0].path);
  }, [incomingFiles]);
  useEffect(() => () => { if (copyTimerRef.current) clearTimeout(copyTimerRef.current); }, []);

  const previewSrcDoc = useMemo(() => buildWebsitePreviewSrcDoc(files), [files]);
  const activeFile = files.find((file) => file.path === selectedPath) || files[0] || null;
  if (!files.length) return null;

  function updateActiveFile(content) {
    if (!activeFile) return;
    setFiles((current) => current.map((file) => file.path === activeFile.path ? { ...file, content } : file));
  }
  async function handleDownloadZip() {
    if (isZipping) return;
    setZipError(''); setIsZipping(true);
    try {
      const blob = await buildWebsiteZipBlob(files, JSZip);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = buildSafeZipFileName(project?.title || '');
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setZipError(err instanceof Error && err.message ? err.message : t.genericError);
    } finally { setIsZipping(false); }
  }
  async function handleCopyFileCode(file) {
    if (!file) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(file.content); copied = true; }
    } catch { copied = false; }
    if (!copied) {
      try {
        const helper = document.createElement('textarea'); helper.value = file.content;
        helper.setAttribute('readonly', ''); helper.style.position = 'fixed'; helper.style.opacity = '0';
        document.body.appendChild(helper); helper.select(); copied = document.execCommand('copy'); helper.remove();
      } catch { copied = false; }
    }
    if (copied) {
      setCopiedPath(file.path);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedPath((value) => value === file.path ? '' : value), 1800);
    }
  }

  return (
    <section className="website-builder-card" data-testid="website-builder-card" aria-label={project?.title || t.websiteBuilder}>
      <div className="website-builder-toolbar">
        <div className="website-builder-meta">
          <h3 className="website-builder-title">{project?.title || t.websiteBuilder}</h3>
          <span className="website-builder-count">{files.length} {t.websiteFilesCountUnit}</span>
        </div>
        <div className="website-builder-controls">
          <div className="website-builder-tabs" role="tablist" aria-label={t.websiteBuilder}>
            <button type="button" role="tab" aria-selected={activeTab === 'preview'} data-testid="website-tab-preview" className={`website-builder-tab ${activeTab === 'preview' ? 'website-builder-tab-active' : ''}`} onClick={() => setActiveTab('preview')}><PreviewTabIcon /><span>{t.websitePreviewTab}</span></button>
            <button type="button" role="tab" aria-selected={activeTab === 'code'} data-testid="website-tab-code" className={`website-builder-tab ${activeTab === 'code' ? 'website-builder-tab-active' : ''}`} onClick={() => setActiveTab('code')}><CodeTabIcon /><span>{t.websiteCodeTab}</span></button>
          </div>
          <button type="button" className="website-zip-button" data-testid="website-download-zip" disabled={isZipping} onClick={handleDownloadZip}><ZipDownloadIcon /><span>{isZipping ? t.websiteZipDownloading : t.websiteDownloadZip}</span></button>
        </div>
      </div>
      {zipError && <div className="website-zip-error" role="alert">{zipError}</div>}
      {activeTab === 'preview' ? (
        <div className="website-preview-container">
          <div className="website-preview-subbar">
            <span className="website-files-summary" dir="ltr">{files.map((file) => file.path).join(' · ')}</span>
            <div className="website-viewport-switch" role="group" aria-label={t.websitePreviewTab}>
              <button type="button" data-testid="website-viewport-desktop" className={`website-viewport-btn ${viewportMode === 'desktop' ? 'website-viewport-btn-active' : ''}`} aria-pressed={viewportMode === 'desktop'} onClick={() => setViewportMode('desktop')}>{t.websiteDesktopView}</button>
              <button type="button" data-testid="website-viewport-mobile" className={`website-viewport-btn ${viewportMode === 'mobile' ? 'website-viewport-btn-active' : ''}`} aria-pressed={viewportMode === 'mobile'} onClick={() => setViewportMode('mobile')}>{t.websiteMobileView}</button>
            </div>
          </div>
          <div className={`website-preview-stage ${viewportMode === 'mobile' ? 'website-preview-stage-mobile' : ''}`}>
            <iframe className="website-preview-iframe" data-testid="website-preview-iframe" title={project?.title || t.websitePreviewTab} sandbox="allow-scripts" srcDoc={previewSrcDoc} />
          </div>
        </div>
      ) : (
        <div className="website-code-workspace" data-testid="website-code-workspace">
          <div className="website-file-tabs" data-testid="website-file-list" role="tablist" aria-label={t.websiteFilesLabel}>
            {files.map((file) => <button key={file.path} type="button" role="tab" aria-selected={activeFile?.path === file.path} data-testid={`website-file-btn-${file.path}`} className={`website-file-tab ${activeFile?.path === file.path ? 'website-file-tab-active' : ''}`} dir="ltr" onClick={() => setSelectedPath(file.path)}>{file.path}</button>)}
          </div>
          {activeFile && <div className="website-code-panel" dir="ltr">
            <div className="code-block-header">
              <span className="code-block-lang">{activeFile.path} · {getFileLanguageLabel(activeFile.path)}</span>
              <div className="website-editor-actions">
                <button type="button" className="code-block-copy" data-testid="website-toggle-edit" aria-pressed={editMode} onClick={() => setEditMode((value) => !value)}>{editMode ? (t.websiteEditorDone || 'Done') : (t.websiteEditorEdit || 'Edit')}</button>
                <button type="button" className={`code-block-copy ${copiedPath === activeFile.path ? 'code-block-copy-done' : ''}`} data-testid="website-copy-file-code" onClick={() => handleCopyFileCode(activeFile)}><CopyCodeIcon /><span>{copiedPath === activeFile.path ? t.codeCopied : t.copyCode}</span></button>
              </div>
            </div>
            {editMode ? <textarea className="website-code-editor" data-testid="website-code-editor" aria-label={`${t.websiteCodeTab}: ${activeFile.path}`} spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off" value={activeFile.content} onChange={(event) => updateActiveFile(event.target.value)} /> : <pre className="code-block-pre website-code-pre"><code>{activeFile.content}</code></pre>}
          </div>}
        </div>
      )}
    </section>
  );
}
