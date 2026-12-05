import React, { useState } from 'react';
import {
  CONNECTORS_CATALOG,
  filterConnectors,
  resolveConnectorsCopy
} from '../shared/connectorsCatalog.js';
import {
  getConnectorPlatformSpec,
  isGoogleOAuthConnectorId,
  isLiveApiConnectorId,
  validateGitHubToken,
  validatePlatformConnectInput,
  validateTelegramBotToken,
  validateTelegramSendInput
} from '../shared/liveConnectors.js';
import {
  clearWorkspaceAccessToken,
  fetchWorkspaceOverview,
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace
} from '../services/workspaceAuth.js';
import ConnectorBrandLogo from './ConnectorBrandLogo.jsx';

function GoogleOfficialMark() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="gsi-google-mark"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

export default function ConnectorsSettingsView({
  langCode = 'ar',
  isRtl = true,
  connectedIds = [],
  query = '',
  onQueryChange,
  onToggleConnector,
  onEnsureConnected,
  liveState,
  onUpdateLiveState,
  onBack,
  onClose
}) {
  const copy = resolveConnectorsCopy(langCode);
  const isArabic = langCode === 'ar';
  const connectedSet = new Set(connectedIds);
  const installedConnectors = CONNECTORS_CATALOG.filter((item) => connectedSet.has(item.id));
  const filteredConnectors = filterConnectors(query, CONNECTORS_CATALOG);
  const chevron = isRtl ? '‹' : '›';
  const visibleInstalled = installedConnectors.slice(0, 5);
  const extraInstalledCount = Math.max(0, installedConnectors.length - visibleInstalled.length);

  const [expandedLiveId, setExpandedLiveId] = useState('');
  const [tgTokenDraft, setTgTokenDraft] = useState('');
  const [tgBusy, setTgBusy] = useState(false);
  const [tgStatus, setTgStatus] = useState(null);
  const [tgChatId, setTgChatId] = useState('');
  const [tgMessage, setTgMessage] = useState(
    isArabic
      ? 'مرحباً! هذه رسالة اختبارية من تطبيق Plus AI 🚀'
      : 'Hello! Test message from Plus AI 🚀'
  );
  const [tgSendBusy, setTgSendBusy] = useState(false);
  const [tgSendStatus, setTgSendStatus] = useState(null);

  const [ghTokenDraft, setGhTokenDraft] = useState('');
  const [ghBusy, setGhBusy] = useState(false);
  const [ghStatus, setGhStatus] = useState(null);

  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleStatus, setGoogleStatus] = useState(null);

  const [platformDrafts, setPlatformDrafts] = useState({});
  const [platformBusyId, setPlatformBusyId] = useState('');
  const [platformStatuses, setPlatformStatuses] = useState({});

  const tgBot = liveState?.telegram?.bot || null;
  const tgToken = liveState?.telegram?.token || '';
  const ghAccount = liveState?.github?.account || null;
  const workspace = liveState?.workspace || null;
  const accounts = liveState?.accounts || {};

  function toggleExpandLiveBox(connectorId) {
    setExpandedLiveId((prev) => (prev === connectorId ? '' : connectorId));
  }

  function updatePlatformDraft(connectorId, field, value) {
    setPlatformDrafts((prev) => ({
      ...prev,
      [connectorId]: {
        ...(prev[connectorId] || {}),
        [field]: value
      }
    }));
  }

  async function handleVerifyTelegram(event) {
    event?.preventDefault();
    if (tgBusy) return;
    const check = validateTelegramBotToken(tgTokenDraft);
    if (!check.valid) {
      setTgStatus({ ok: false, text: check.error });
      return;
    }

    setTgBusy(true);
    setTgStatus({ ok: true, pending: true, text: isArabic ? 'جاري التحقق من توكن التليجرام...' : 'Verifying Telegram bot token...' });
    try {
      const res = await fetch('/api/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'telegram_verify', token: check.token })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.bot) {
        setTgStatus({ ok: false, text: data?.error || (isArabic ? 'توكن غير صالح أو تعذر الاتصال بـ Telegram.' : 'Invalid Telegram bot token.') });
        return;
      }

      onUpdateLiveState?.((prev) => ({
        ...(prev || {}),
        telegram: { token: check.token, bot: data.bot }
      }));
      onEnsureConnected?.('telegram');
      setTgTokenDraft('');
      setTgStatus({
        ok: true,
        text: isArabic
          ? `تم الربط بنجاح مع البوت @${data.bot.username || data.bot.firstName}`
          : `Connected to @${data.bot.username || data.bot.firstName}`
      });
    } catch {
      setTgStatus({ ok: false, text: isArabic ? 'فشل الاتصال بخدمة Telegram API.' : 'Failed to reach Telegram API.' });
    } finally {
      setTgBusy(false);
    }
  }

  async function handleSendTelegramTest(event) {
    event?.preventDefault();
    if (tgSendBusy) return;
    if (!tgToken) {
      setTgSendStatus({ ok: false, text: isArabic ? 'يرجى ربط بوت تليجرام بالتوكن أولاً.' : 'Connect a Telegram bot first.' });
      return;
    }
    const inputCheck = validateTelegramSendInput(tgChatId, tgMessage);
    if (!inputCheck.valid) {
      setTgSendStatus({ ok: false, text: inputCheck.error });
      return;
    }

    setTgSendBusy(true);
    setTgSendStatus(null);
    try {
      const res = await fetch('/api/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'telegram_send',
          token: tgToken,
          chatId: inputCheck.chatId,
          text: inputCheck.text
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setTgSendStatus({ ok: false, text: data?.error || (isArabic ? 'فشل إرسال الرسالة عبر تليجرام.' : 'Failed to send Telegram message.') });
        return;
      }
      setTgSendStatus({
        ok: true,
        text: isArabic
          ? `تم إرسال الرسالة بنجاح إلى تليجرام (${inputCheck.chatId})`
          : `Message sent to Telegram (${inputCheck.chatId})`
      });
    } catch {
      setTgSendStatus({ ok: false, text: isArabic ? 'حدث خطأ أثناء الإرسال عبر Telegram.' : 'Telegram send failed.' });
    } finally {
      setTgSendBusy(false);
    }
  }

  function handleDisconnectTelegram() {
    onUpdateLiveState?.((prev) => ({ ...(prev || {}), telegram: null }));
    setTgStatus(null);
    setTgSendStatus(null);
  }

  async function handleVerifyGitHub(event) {
    event?.preventDefault();
    if (ghBusy) return;
    const check = validateGitHubToken(ghTokenDraft);
    if (!check.valid) {
      setGhStatus({ ok: false, text: check.error });
      return;
    }

    setGhBusy(true);
    setGhStatus({ ok: true, pending: true, text: isArabic ? 'جاري التحقق من توكن GitHub...' : 'Verifying GitHub token...' });
    try {
      const res = await fetch('/api/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'github_verify', token: check.token })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.account) {
        setGhStatus({ ok: false, text: data?.error || (isArabic ? 'توكن GitHub غير صالح.' : 'Invalid GitHub token.') });
        return;
      }

      onUpdateLiveState?.((prev) => ({
        ...(prev || {}),
        github: { account: data.account }
      }));
      onEnsureConnected?.('github');
      setGhTokenDraft('');
      setGhStatus({
        ok: true,
        text: isArabic
          ? `تم الربط بالحساب @${data.account.login} (${data.account.publicRepos} مستودع عام)`
          : `Connected as @${data.account.login} (${data.account.publicRepos} public repos)`
      });
    } catch {
      setGhStatus({ ok: false, text: isArabic ? 'تعذر الاتصال بخادم GitHub.' : 'Failed to reach GitHub API.' });
    } finally {
      setGhBusy(false);
    }
  }

  function handleDisconnectGitHub() {
    onUpdateLiveState?.((prev) => ({ ...(prev || {}), github: null }));
    setGhStatus(null);
  }

  async function handleConnectGoogleWorkspace(triggerConnectorId = '') {
    if (googleBusy) return;
    setGoogleBusy(true);
    setGoogleStatus({
      ok: true,
      pending: true,
      text: isArabic ? 'جاري فتح نافذة تسجيل الدخول بـ Google...' : 'Signing in with Google...'
    });
    try {
      const { user, accessToken } = await signInWithGoogleWorkspace();
      const overview = await fetchWorkspaceOverview(accessToken);
      onUpdateLiveState?.((prev) => ({
        ...(prev || {}),
        workspace: {
          email: overview.gmail.emailAddress || user?.email || '',
          displayName: user?.displayName || '',
          gmail: overview.gmail,
          drive: overview.drive,
          gmailGranted: overview.gmailGranted,
          driveGranted: overview.driveGranted
        }
      }));
      if (triggerConnectorId && isGoogleOAuthConnectorId(triggerConnectorId)) {
        onEnsureConnected?.(triggerConnectorId);
      }
      onEnsureConnected?.('gmail');
      onEnsureConnected?.('google-drive');
      setGoogleStatus({
        ok: true,
        text: isArabic
          ? `تم ربط حساب Google (${overview.gmail.emailAddress || user?.email || ''}) بنجاح`
          : `Connected Google Workspace (${overview.gmail.emailAddress || user?.email || ''})`
      });
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      setGoogleStatus({
        ok: false,
        text: msg.includes('popup-closed-by-user')
          ? (isArabic ? 'تم إغلاق نافذة تسجيل الدخول قبل إكمال الربط.' : 'Sign-in popup was closed.')
          : (msg || (isArabic ? 'تعذر إكمال الربط مع حساب Google.' : 'Failed to connect Google Workspace.'))
      });
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleRefreshGoogleWorkspace() {
    const token = getWorkspaceAccessToken();
    if (!token) {
      await handleConnectGoogleWorkspace(expandedLiveId);
      return;
    }
    setGoogleBusy(true);
    try {
      const overview = await fetchWorkspaceOverview(token);
      onUpdateLiveState?.((prev) => ({
        ...(prev || {}),
        workspace: {
          ...(prev?.workspace || {}),
          email: overview.gmail.emailAddress || prev?.workspace?.email || '',
          gmail: overview.gmail,
          drive: overview.drive,
          gmailGranted: overview.gmailGranted,
          driveGranted: overview.driveGranted
        }
      }));
      setGoogleStatus({
        ok: true,
        text: isArabic ? 'تم تحديث بيانات Google المتصلة بنجاح.' : 'Google Workspace data refreshed.'
      });
    } catch (err) {
      setGoogleStatus({
        ok: false,
        text: err instanceof Error ? err.message : (isArabic ? 'تعذر تحديث بيانات Google.' : 'Refresh failed.')
      });
    } finally {
      setGoogleBusy(false);
    }
  }

  function handleDisconnectGoogleWorkspace() {
    clearWorkspaceAccessToken();
    onUpdateLiveState?.((prev) => ({ ...(prev || {}), workspace: null }));
    setGoogleStatus(null);
  }

  async function handleVerifyGenericPlatform(event, item) {
    event?.preventDefault();
    const connectorId = item.id;
    if (platformBusyId) return;

    const draft = platformDrafts[connectorId] || {};
    const check = validatePlatformConnectInput(connectorId, {
      token: draft.token || '',
      secondary: draft.secondary || ''
    });
    if (!check.valid) {
      setPlatformStatuses((prev) => ({ ...prev, [connectorId]: { ok: false, text: check.error } }));
      return;
    }

    setPlatformBusyId(connectorId);
    setPlatformStatuses((prev) => ({
      ...prev,
      [connectorId]: {
        ok: true,
        pending: true,
        text: isArabic ? `جاري التحقق والربط مع ${item.name}...` : `Connecting to ${item.name}...`
      }
    }));

    try {
      const res = await fetch('/api/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'platform_verify',
          connectorId,
          token: check.token,
          secondary: check.secondary
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.account) {
        setPlatformStatuses((prev) => ({
          ...prev,
          [connectorId]: {
            ok: false,
            text: data?.error || (isArabic ? `تعذر الربط مع ${item.name}.` : `Failed to verify ${item.name}.`)
          }
        }));
        return;
      }

      onUpdateLiveState?.((prev) => ({
        ...(prev || {}),
        accounts: {
          ...(prev?.accounts || {}),
          [connectorId]: {
            ...data.account,
            verifiedAt: Date.now()
          }
        }
      }));
      onEnsureConnected?.(connectorId);
      setPlatformDrafts((prev) => ({ ...prev, [connectorId]: { token: '', secondary: '' } }));
      setPlatformStatuses((prev) => ({
        ...prev,
        [connectorId]: {
          ok: true,
          text: isArabic
            ? `تم ربط ${item.name} بنجاح (${data.account.label})`
            : `Connected ${item.name} (${data.account.label})`
        }
      }));
    } catch {
      setPlatformStatuses((prev) => ({
        ...prev,
        [connectorId]: {
          ok: false,
          text: isArabic ? `تعذر الاتصال بخادم ${item.name} حالياً.` : `Failed to reach ${item.name}.`
        }
      }));
    } finally {
      setPlatformBusyId('');
    }
  }

  function handleDisconnectGenericPlatform(connectorId) {
    onUpdateLiveState?.((prev) => {
      const nextAccounts = { ...(prev?.accounts || {}) };
      delete nextAccounts[connectorId];
      return {
        ...(prev || {}),
        accounts: nextAccounts
      };
    });
    setPlatformStatuses((prev) => {
      const next = { ...prev };
      delete next[connectorId];
      return next;
    });
  }

  function getLiveBadgeText(connectorId) {
    if (connectorId === 'telegram' && tgBot) {
      return `@${tgBot.username || tgBot.firstName}`;
    }
    if (connectorId === 'github' && ghAccount) {
      return `@${ghAccount.login}`;
    }
    if (isGoogleOAuthConnectorId(connectorId) && workspace?.email) {
      return workspace.email;
    }
    if (accounts[connectorId]?.label) {
      return accounts[connectorId].label;
    }
    return '';
  }

  function isLiveConnected(connectorId) {
    if (connectorId === 'telegram') return Boolean(tgBot && tgToken);
    if (connectorId === 'github') return Boolean(ghAccount);
    if (isGoogleOAuthConnectorId(connectorId)) return Boolean(workspace?.email);
    return Boolean(accounts[connectorId]?.label);
  }

  function renderLivePanel(item) {
    const connectorId = item.id;
    if (expandedLiveId !== connectorId) return null;
    const spec = getConnectorPlatformSpec(connectorId);

    if (connectorId === 'telegram') {
      return (
        <div className="connector-live-box" data-testid="live-panel-telegram">
          <div className="connector-live-hint">
            {tgBot
              ? (isArabic
                  ? `متصل فعلياً بحساب البوت @${tgBot.username || tgBot.firstName}.`
                  : `Connected to bot @${tgBot.username || tgBot.firstName}.`)
              : (isArabic
                  ? 'أدخل رمز البوت (Bot Token) من @BotFather للربط والتحقق الحي عبر Telegram Bot API:'
                  : 'Enter your @BotFather token to connect live via Telegram Bot API:')}
          </div>
          {!tgBot && spec?.portalUrl && (
            <a
              href={spec.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="connector-live-portal-link"
            >
              {isArabic ? 'فتح @BotFather لإنشاء توكن ↗' : 'Open @BotFather ↗'}
            </a>
          )}

          {!tgBot ? (
            <form className="connector-live-form" onSubmit={handleVerifyTelegram}>
              <input
                type="password"
                className="connector-live-input"
                data-testid="telegram-token-input"
                dir="ltr"
                value={tgTokenDraft}
                onChange={(e) => setTgTokenDraft(e.target.value)}
                placeholder="123456789:ABCdefGHIjklMNO..."
                aria-label="Telegram Bot Token"
                autoComplete="off"
              />
              <button
                type="submit"
                className="connector-live-submit"
                data-testid="telegram-verify-btn"
                disabled={tgBusy}
              >
                {tgBusy ? (isArabic ? 'جاري التحقق...' : 'Checking...') : (isArabic ? 'تأكيد وربط' : 'Verify & Connect')}
              </button>
            </form>
          ) : (
            <div className="connector-live-connected-bar">
              <span className="connector-live-account-pill" dir="ltr">
                @{tgBot.username || tgBot.firstName}
              </span>
              <button
                type="button"
                className="connector-live-disconnect"
                data-testid="telegram-disconnect-btn"
                onClick={handleDisconnectTelegram}
              >
                {isArabic ? 'إلغاء ربط البوت' : 'Disconnect Bot'}
              </button>
            </div>
          )}

          {tgStatus && (
            <div
              className={`connector-live-status ${tgStatus.ok ? 'is-ok' : 'is-err'}`}
              data-testid="telegram-status-banner"
              role="status"
            >
              {tgStatus.text}
            </div>
          )}

          {tgBot && tgToken && (
            <form
              className="connector-live-action-box"
              data-testid="telegram-live-action-box"
              onSubmit={handleSendTelegramTest}
            >
              <div className="connector-live-action-title">
                {isArabic ? 'اختبار الإرسال الفعلي عبر تليجرام' : 'Live Telegram Message Test'}
              </div>
              <input
                type="text"
                className="connector-live-input"
                data-testid="telegram-chat-id-input"
                dir="ltr"
                value={tgChatId}
                onChange={(e) => setTgChatId(e.target.value)}
                placeholder={isArabic ? 'أدخل Chat ID الخاص بك أو @channel' : 'Enter Chat ID or @channel'}
                aria-label="Telegram Chat ID"
              />
              <input
                type="text"
                className="connector-live-input"
                data-testid="telegram-message-input"
                value={tgMessage}
                onChange={(e) => setTgMessage(e.target.value)}
                placeholder={isArabic ? 'اكتب نص الرسالة...' : 'Message text...'}
                aria-label="Telegram message text"
              />
              <button
                type="submit"
                className="connector-live-send-btn"
                data-testid="telegram-send-btn"
                disabled={tgSendBusy}
              >
                {tgSendBusy
                  ? (isArabic ? 'جاري الإرسال...' : 'Sending...')
                  : (isArabic ? 'إرسال إلى تليجرام 🚀' : 'Send to Telegram 🚀')}
              </button>
              {tgSendStatus && (
                <div
                  className={`connector-live-status ${tgSendStatus.ok ? 'is-ok' : 'is-err'}`}
                  data-testid="telegram-send-status"
                  role="status"
                >
                  {tgSendStatus.text}
                </div>
              )}
            </form>
          )}
        </div>
      );
    }

    if (connectorId === 'github') {
      return (
        <div className="connector-live-box" data-testid="live-panel-github">
          <div className="connector-live-hint">
            {ghAccount
              ? (isArabic
                  ? `متصل فعلياً بحساب GitHub @${ghAccount.login} (${ghAccount.publicRepos} مستودع عام).`
                  : `Connected to GitHub @${ghAccount.login} (${ghAccount.publicRepos} public repos).`)
              : (isArabic
                  ? 'أدخل GitHub Personal Access Token (ghp_... أو github_pat_...) للتحقق الحي من حسابك:'
                  : 'Enter your GitHub Personal Access Token (ghp_...) to verify your account live:')}
          </div>
          {!ghAccount && spec?.portalUrl && (
            <a
              href={spec.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="connector-live-portal-link"
            >
              {isArabic ? 'إنشاء توكن في GitHub ↗' : 'Get GitHub Token ↗'}
            </a>
          )}

          {!ghAccount ? (
            <form className="connector-live-form" onSubmit={handleVerifyGitHub}>
              <input
                type="password"
                className="connector-live-input"
                data-testid="github-token-input"
                dir="ltr"
                value={ghTokenDraft}
                onChange={(e) => setGhTokenDraft(e.target.value)}
                placeholder="ghp_..."
                aria-label="GitHub Personal Access Token"
                autoComplete="off"
              />
              <button
                type="submit"
                className="connector-live-submit"
                data-testid="github-verify-btn"
                disabled={ghBusy}
              >
                {ghBusy ? (isArabic ? 'جاري التحقق...' : 'Checking...') : (isArabic ? 'تأكيد وربط' : 'Verify & Connect')}
              </button>
            </form>
          ) : (
            <div className="connector-live-connected-bar">
              <span className="connector-live-account-pill" dir="ltr">
                @{ghAccount.login} · {ghAccount.publicRepos} repos
              </span>
              <button
                type="button"
                className="connector-live-disconnect"
                data-testid="github-disconnect-btn"
                onClick={handleDisconnectGitHub}
              >
                {isArabic ? 'إلغاء ربط GitHub' : 'Disconnect GitHub'}
              </button>
            </div>
          )}

          {ghStatus && (
            <div
              className={`connector-live-status ${ghStatus.ok ? 'is-ok' : 'is-err'}`}
              data-testid="github-status-banner"
              role="status"
            >
              {ghStatus.text}
            </div>
          )}
        </div>
      );
    }

    if (isGoogleOAuthConnectorId(connectorId)) {
      return (
        <div className="connector-live-box" data-testid={`live-panel-${connectorId}`}>
          <div className="connector-live-hint">
            {workspace?.email
              ? (isArabic
                  ? `حساب Google متصل فعلياً بخدمات ${item.name}: ${workspace.email}`
                  : `Connected Google account for ${item.name}: ${workspace.email}`)
              : (isArabic
                  ? `اربط حسابك الرسمي للوصول المباشر والآمن إلى ${item.name} وخدمات Google بإذنك:`
                  : `Sign in with Google to connect ${item.name} and Google Workspace with your permission:`)}
          </div>

          {!workspace?.email ? (
            <div className="connector-live-google-wrap">
              <button
                type="button"
                className="gsi-material-button"
                data-testid={`google-workspace-signin-${connectorId}`}
                onClick={() => handleConnectGoogleWorkspace(connectorId)}
                disabled={googleBusy}
              >
                <span className="gsi-material-button-state" />
                <span className="gsi-material-button-content-wrapper">
                  <span className="gsi-material-button-icon">
                    <GoogleOfficialMark />
                  </span>
                  <span className="gsi-material-button-contents">
                    {googleBusy
                      ? (isArabic ? 'جاري الربط بـ Google...' : 'Connecting Google...')
                      : (isArabic ? 'المتابعة بحساب Google' : 'Sign in with Google')}
                  </span>
                </span>
              </button>
            </div>
          ) : (
            <div className="connector-workspace-summary">
              <div className="connector-live-connected-bar">
                <span className="connector-live-account-pill" dir="ltr">
                  {workspace.email}
                </span>
                <div className="connector-workspace-actions">
                  <button
                    type="button"
                    className="connector-live-submit"
                    onClick={handleRefreshGoogleWorkspace}
                    disabled={googleBusy}
                  >
                    {googleBusy ? (isArabic ? 'تحديث...' : 'Refreshing...') : (isArabic ? 'تحديث' : 'Refresh')}
                  </button>
                  <button
                    type="button"
                    className="connector-live-disconnect"
                    data-testid="google-workspace-disconnect-btn"
                    onClick={handleDisconnectGoogleWorkspace}
                  >
                    {isArabic ? 'إلغاء الربط' : 'Disconnect'}
                  </button>
                </div>
              </div>
              <div className="connector-workspace-stats">
                <span>
                  Gmail: {workspace.gmailGranted
                    ? (isArabic ? `${workspace.gmail?.messagesTotal || 0} رسالة` : `${workspace.gmail?.messagesTotal || 0} messages`)
                    : (isArabic ? 'بانتظار الصلاحية' : 'Needs access')}
                </span>
                <span>
                  Drive: {workspace.driveGranted
                    ? (isArabic ? `${workspace.drive?.count || 0} ملفات حديثة` : `${workspace.drive?.count || 0} recent files`)
                    : (isArabic ? 'بانتظار الصلاحية' : 'Needs access')}
                </span>
              </div>
              {Array.isArray(workspace.drive?.files) && workspace.drive.files.length > 0 && (
                <ul className="connector-drive-files">
                  {workspace.drive.files.map((file) => (
                    <li key={file.id}>{file.name}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {googleStatus && (
            <div
              className={`connector-live-status ${googleStatus.ok ? 'is-ok' : 'is-err'}`}
              data-testid="google-workspace-status"
              role="status"
            >
              {googleStatus.text}
            </div>
          )}
        </div>
      );
    }

    if (!spec) return null;

    const linkedAccount = accounts[connectorId] || null;
    const draft = platformDrafts[connectorId] || { token: '', secondary: '' };
    const status = platformStatuses[connectorId] || null;
    const isBusy = platformBusyId === connectorId;
    const isServiceLink = spec.mode === 'service_link';
    const isDual = spec.mode === 'dual_field';
    const isTokenSecret = spec.mode === 'api_token' || spec.mode === 'dual_field';

    return (
      <div className="connector-live-box" data-testid={`live-panel-${connectorId}`}>
        <div className="connector-live-hint">
          {linkedAccount
            ? (isArabic
                ? `متصل فعلياً بمنصة ${item.name}: ${linkedAccount.label}${linkedAccount.detail ? ` (${linkedAccount.detail})` : ''}`
                : `Connected to ${item.name}: ${linkedAccount.label}${linkedAccount.detail ? ` (${linkedAccount.detail})` : ''}`)
            : (isArabic ? spec.hintAr : spec.hintEn)}
        </div>

        {!linkedAccount && spec.portalUrl && (
          <a
            href={spec.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="connector-live-portal-link"
          >
            {isArabic ? `فتح منصة ${item.name} / الحصول على التوكن ↗` : `Open ${item.name} Portal ↗`}
          </a>
        )}

        {!linkedAccount ? (
          <form className="connector-live-form" onSubmit={(e) => handleVerifyGenericPlatform(e, item)}>
            {!isServiceLink && (
              <div className={isDual ? 'connector-live-field-stack' : 'connector-live-form'} style={isDual ? undefined : { flex: 1 }}>
                {isDual && (
                  <input
                    type="text"
                    className="connector-live-input"
                    data-testid={`platform-secondary-${connectorId}`}
                    dir="ltr"
                    value={draft.secondary || ''}
                    onChange={(e) => updatePlatformDraft(connectorId, 'secondary', e.target.value)}
                    placeholder={spec.secondaryPlaceholder || ''}
                    aria-label={isArabic ? (spec.secondaryLabelAr || item.name) : (spec.secondaryLabelEn || item.name)}
                    autoComplete="off"
                  />
                )}
                <input
                  type={isTokenSecret ? 'password' : 'text'}
                  className="connector-live-input"
                  data-testid={`platform-token-${connectorId}`}
                  dir="ltr"
                  value={draft.token || ''}
                  onChange={(e) => updatePlatformDraft(connectorId, 'token', e.target.value)}
                  placeholder={spec.placeholder || ''}
                  aria-label={`${item.name} credentials`}
                  autoComplete="off"
                />
              </div>
            )}
            <button
              type="submit"
              className="connector-live-submit"
              data-testid={`platform-verify-btn-${connectorId}`}
              disabled={isBusy}
            >
              {isBusy
                ? (isArabic ? 'جاري التحقق...' : 'Verifying...')
                : (isServiceLink
                    ? (isArabic ? 'ربط واختبار مباشر' : 'Connect & Verify')
                    : (isArabic ? 'تأكيد وربط' : 'Verify & Connect'))}
            </button>
          </form>
        ) : (
          <div className="connector-live-connected-bar">
            <span className="connector-live-account-pill" dir="ltr">
              {linkedAccount.label}{linkedAccount.detail ? ` · ${linkedAccount.detail}` : ''}
            </span>
            <button
              type="button"
              className="connector-live-disconnect"
              data-testid={`platform-disconnect-${connectorId}`}
              onClick={() => handleDisconnectGenericPlatform(connectorId)}
            >
              {isArabic ? `إلغاء ربط ${item.name}` : `Disconnect ${item.name}`}
            </button>
          </div>
        )}

        {status && (
          <div
            className={`connector-live-status ${status.ok ? 'is-ok' : 'is-err'}`}
            data-testid={`platform-status-${connectorId}`}
            role="status"
          >
            {status.text}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="connectors-subview" data-testid="connectors-screen">
      <div className="settings-header connectors-subbar">
        <button
          type="button"
          className="connectors-icon-btn"
          data-testid="connectors-back-button"
          onClick={onBack}
          aria-label={copy.backAria}
        >
          {isRtl ? '→' : '←'}
        </button>
        <h2>{copy.screenTitle}</h2>
        <button
          type="button"
          className="connectors-icon-btn"
          onClick={onClose}
          aria-label="Close settings"
        >
          ×
        </button>
      </div>

      <div className="settings-body connectors-body">
        <div className="connectors-section-label">
          <span>{copy.installedLabel}</span>
          <span>{chevron}</span>
        </div>

        <div className="connectors-installed-scroll" data-testid="connectors-installed-bar">
          {installedConnectors.length > 0 ? (
            <>
              {visibleInstalled.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="connectors-installed-box"
                  title={item.name}
                  aria-label={copy.disconnectAria(item.name)}
                  onClick={() => onToggleConnector(item.id)}
                >
                  <ConnectorBrandLogo brandKey={item.brandKey} name={item.name} logo={item.logo} />
                </button>
              ))}
              {extraInstalledCount > 0 && (
                <div className="connectors-installed-box connectors-more-box">
                  +{extraInstalledCount}
                </div>
              )}
            </>
          ) : (
            <div className="connectors-installed-empty">{copy.installedEmpty}</div>
          )}
        </div>

        <div className="connectors-search-wrapper">
          <input
            type="search"
            className="connectors-search-input"
            data-testid="connectors-search-input"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
          />
        </div>

        <div className="connectors-section-label">
          <span>{copy.popularLabel}</span>
          <span>{chevron}</span>
        </div>

        <div className="connectors-list-group" data-testid="connectors-list">
          {filteredConnectors.length > 0 ? (
            filteredConnectors.map((item) => {
              const isConnected = connectedSet.has(item.id);
              const desc = langCode === 'ar' ? item.descAr : item.descEn;
              const supportsLiveApi = isLiveApiConnectorId(item.id);
              const liveConnected = isLiveConnected(item.id);
              const liveHandle = getLiveBadgeText(item.id);
              const isExpanded = expandedLiveId === item.id;

              return (
                <div
                  key={item.id}
                  className="connectors-row-wrapper"
                  data-testid={`connector-row-${item.id}`}
                >
                  <div className="connectors-row">
                    <div className="connectors-row-left">
                      <div className="connectors-brand-logo">
                        <ConnectorBrandLogo brandKey={item.brandKey} name={item.name} logo={item.logo} />
                      </div>
                      <div className="connectors-row-text">
                        <div className="connectors-row-name-line">
                          <span className="connectors-row-name">{item.name}</span>
                          {liveConnected && (
                            <span className="connector-live-verified" dir="ltr">
                              {liveHandle}
                            </span>
                          )}
                        </div>
                        <div className="connectors-row-desc">{desc}</div>
                      </div>
                    </div>

                    <div className="connectors-row-controls">
                      {supportsLiveApi && (
                        <button
                          type="button"
                          className={`connector-live-btn ${liveConnected ? 'is-live-connected' : ''} ${isExpanded ? 'is-open' : ''}`}
                          data-testid={`live-connect-btn-${item.id}`}
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpandLiveBox(item.id)}
                        >
                          {liveConnected
                            ? (isArabic ? 'متصل ✅' : 'Connected ✅')
                            : (isArabic ? 'ربط المنصة' : 'Connect')}
                        </button>
                      )}

                      <button
                        type="button"
                        className={`connector-action-btn ${isConnected ? 'connected' : ''}`}
                        data-testid={`connector-toggle-${item.id}`}
                        aria-pressed={isConnected}
                        aria-label={isConnected ? copy.disconnectAria(item.name) : copy.connectAria(item.name)}
                        onClick={() => onToggleConnector(item.id)}
                      >
                        {isConnected ? '✓' : '+'}
                      </button>
                    </div>
                  </div>
                  {supportsLiveApi && renderLivePanel(item)}
                </div>
              );
            })
          ) : (
            <div className="connectors-empty-search">{copy.emptySearch}</div>
          )}
        </div>
      </div>
    </div>
  );
}
