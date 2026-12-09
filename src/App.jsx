import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './chat-redesign.css';
import './chat-features.css';
import './settings.css';
import './image-generation.css';
import './speech-dictation.css';
import './credits.css';
import './auth-admin.css';
import './voice-call.css';
import './maps.css';
import './phone-control.css';
import { getRedirectResult, onAuthStateChanged, sendEmailVerification, signOut } from 'firebase/auth';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { auth } from './firebase.js';
import { enableChatAutoScroll, scrollToBottom } from './chat-scroll.js';
import {
  FAST_MODEL_TIER,
  GEMINI_FALLBACK_LITE_MODEL_ID,
  GEMINI_HYDROGEN_MODEL_ID,
  MODEL_SELECTOR_OPTIONS,
  SUPER_MODEL_TIER,
  normalizeModelTier
} from './shared/modelTiers.js';
import { classifySourcePlatform, extractUrlsFromText } from './shared/searchIntent.js';
import {
  DEFAULT_YOUTUBE_SUMMARY_MODE,
  YOUTUBE_SUMMARY_MODES,
  buildYouTubeSummaryPrompt,
  detectYouTubeLinkInText,
  findActiveYouTubeUrlInMessages
} from './shared/youtubeSummary.js';
import { findLatestWebsiteProjectInMessages } from './shared/websiteBuilder.js';
import { AGENT_MAX_STEPS } from './shared/agentMode.js';
import {
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  VIDEO_ASPECT_RATIOS,
  VIDEO_DURATION_OPTIONS,
  VIDEO_MAX_WAIT_MS,
  VIDEO_MODEL_ID,
  VIDEO_POLL_INTERVAL_MS,
  extractImageAttachmentForVideo
} from './shared/videoGeneration.js';
import AuthModal from './components/AuthModal.jsx';
import AdminPanelModal from './components/AdminPanelModal.jsx';
import InlineChatMapCard from './components/InlineChatMapCard.jsx';
import MessageContent from './components/MessageContent.jsx';
import MessageAudioPlayer from './components/MessageAudioPlayer.jsx';
import WebsiteBuilderCard from './components/WebsiteBuilderCard.jsx';
import AgentTimelineCard from './components/AgentTimelineCard.jsx';
import VideoGenerationCard from './components/VideoGenerationCard.jsx';
import PhoneControlCard from './components/PhoneControlCard.jsx';
import VoiceCallModal from './components/VoiceCallModal.jsx';
import VoiceWaveCanvas from './components/VoiceWaveCanvas.jsx';
import ConnectorsSettingsView from './components/ConnectorsSettingsView.jsx';
import {
  applyPhoneControlTaskTransition,
  isPhoneControlCommandIntent
} from './shared/phoneControl.js';
import PwaInstall from './PwaInstall.jsx';
import PwaUpdateBanner from './components/PwaUpdateBanner.jsx';
import { ConnectorEntryVectorIcon } from './components/ConnectorBrandLogo.jsx';
import {
  loadConnectedConnectorIds,
  resolveConnectorsCopy,
  saveConnectedConnectorIds,
  toggleConnectorId
} from './shared/connectorsCatalog.js';
import {
  formatConnectedPlatformsSummary,
  loadSavedPlatformAccounts,
  saveSavedPlatformAccounts
} from './shared/liveConnectors.js';
import { initWorkspaceAuth } from './services/workspaceAuth.js';
import {
  LANGUAGES,
  getLanguageMeta,
  getTranslation
} from './i18n/translations.js';
import {
  GUEST_SCOPE_KEY,
  clearOfflineChats,
  filterChatsByTitle,
  getUserChatScopeKey,
  loadOfflineState,
  mergeStoredChats,
  normalizeSettings,
  readAppSettings,
  shouldPersistChatsForScope,
  saveOfflineState,
  writeAppSettings
} from './utils/chatStorage.js';
import {
  TTS_PRESET_VOICES,
  TTS_SECOND_VOICE_STORAGE_KEY,
  TTS_VOICE_CHANGE_EVENT,
  TTS_VOICE_STORAGE_KEY,
  loadSavedSecondTtsVoice,
  loadSavedTtsVoice,
  pickDistinctSecondVoice,
  saveSecondTtsVoice,
  saveTtsVoice
} from './utils/audioWav.js';
import { buildChatHistoryPayload } from './utils/chatHistory.js';
import {
  IMAGE_SIZE_OPTIONS,
  IMAGE_STYLE_OPTIONS,
  buildPollinationsImageUrl,
  generateImageViaApi,
  isImageGenerationRequest
} from './utils/imagePrompt.js';
import {
  extractSpeechTranscript,
  getSpeechRecognitionConstructor,
  mapSpeechErrorToKey,
  mergeDictatedText,
  resolveSpeechLocale,
  detectSpokenTextLanguage
} from './utils/speechDictation.js';
import {
  buildLocalePath,
  getSeoMetaForLanguage,
  parseLocaleFromPathname
} from './shared/seoLocales.js';
import { formatLocalizedNumber } from './utils/localeFormat.js';
import {
  computeToolsRailScrollStep,
  measureToolsRailOverflow,
  selectComposerToolState
} from './utils/toolsRail.js';
import {
  PLUS_QUOTA_PER_KEY,
  PLUS_QUOTA_STORAGE_KEY,
  QUOTA_STORAGE_KEY,
  applyMessageSendQuota,
  loadDailyQuotaState,
  reconcileQuotaState,
  saveDailyQuotaState
} from './utils/dailyQuota.js';
import {
  DAILY_FREE_CREDITS,
  consumeOneCredit,
  getLocalDateKey,
  getUserCreditsStorageKey,
  isCreditsCycleExpired,
  loadCreditsState,
  normalizeCreditsState,
  saveCreditsState,
  shouldDeductCreditForReply
} from './utils/credits.js';
import {
  DAILY_HYDROGEN_LIMIT,
  doesHydrogenQuotaNeedReset,
  getHydrogenUsedToday,
  getLocalCalendarDateString,
  getProfileHydrogenQuotaState,
  hasExhaustedDailyHydrogenAttempts,
  incrementHydrogenUsedToday,
  reconcileCreditsWithHydrogenQuota,
  shouldAutoSwitchHydrogenToLite,
  shouldDeductHydrogenAttempt
} from './utils/hydrogenQuota.js';
import {
  clampDailyLimit,
  isAdminEmailUnverified,
  isAdminUser,
  isUserBanned,
  mapFirebaseAuthError,
  normalizePlan,
  sanitizeDisplayName
} from './utils/authAdmin.js';
import {
  adminUpdateUserBanStatus,
  adminUpdateUserSubscription,
  clearUserChatsInFirestore,
  consumeUserCreditInFirestore,
  deleteUserChatInFirestore,
  fetchAdminDashboardData,
  recordModelUsageInFirestore,
  subscribeAdminDashboardData,
  subscribeUserChats,
  subscribeUserProfile,
  syncDailyHydrogenQuotaInFirestore,
  syncUserProfileOnSignIn,
  upsertUserChatInFirestore
} from './services/userAccountService.js';
import {
  calculateExchangeCharCount,
  getPacificCycleStartMs,
  getPacificDateKey
} from './utils/pacificTime.js';
import { buildSharePayload, shareOrCopyApp } from './utils/shareApp.js';
import { buildVoiceSystemInstruction } from './utils/voiceCall.js';
import { classifyQuery } from './shared/queryRouter.js';
import {
  DEFAULT_MAP_CENTER,
  GMP_QUOTA_DOCS_URL,
  buildMapsGroundingPromptContext,
  detectLocationOrPlaceIntent,
  formatRouteMetrics,
  isMapsQuotaError,
  normalizeGooglePlace,
  sanitizeMapMetaForStorage,
  toLatLngLiteral
} from './utils/mapsHelpers.js';

const INCHAT_MAP_LIBRARIES = ['places', 'marker', 'routes'];

function MapsLibraryBridge({ onReady }) {
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  useEffect(() => {
    onReady({ placesLib, routesLib });
  }, [placesLib, routesLib, onReady]);
  return null;
}

const MAX_ATTACHMENT_BYTES = 7 * 1024 * 1024;
const MAX_ATTACHMENTS = 4;

function isQuotaExhaustedResponse(status, data, messageText = '') {
  if (data?.errorCode === 'RATE_LIMITED' || data?.error === 'rate_limited') return false;
  if (data?.errorCode === 'BOT_CHECK_FAILED' || data?.error === 'bot_check_failed') return false;
  if (status === 429) return true;
  if (data?.errorCode === 'GLOBAL_QUOTA_EXHAUSTED') return true;
  const combined = `${data?.error || ''} ${data?.message || ''} ${messageText || ''}`;
  return /429|resource_exhausted|resource has been exhausted|quota exceeded|too many requests|limit:\s*20|global_quota_exhausted/i.test(combined);
}

function formatApiGuardError(status, data, retryAfterHeader, t, langCode) {
  if (data?.errorCode === 'BOT_CHECK_FAILED' || data?.error === 'bot_check_failed') {
    return t.botCheckFailedError || data?.error || t.genericError;
  }
  if (data?.errorCode === 'RATE_LIMITED' || data?.error === 'rate_limited') {
    const rawSeconds = Number(data?.retryAfter || retryAfterHeader || 60);
    const safeSeconds = Math.max(1, Math.ceil(Number.isFinite(rawSeconds) ? rawSeconds : 60));
    if (safeSeconds >= 120) {
      const mins = Math.ceil(safeSeconds / 60);
      const tmpl = t.rateLimitedWaitMinutes || 'Too many requests. Please try again in {count} minutes.';
      return tmpl.replace('{count}', formatLocalizedNumber(mins, langCode));
    }
    const tmpl = t.rateLimitedWaitSeconds || 'Too many requests. Please try again in {count} seconds.';
    return tmpl.replace('{count}', formatLocalizedNumber(safeSeconds, langCode));
  }
  return '';
}

function createId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function AttachIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.09a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
    </svg>
  );
}

function PhoneCallIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function PlusAiEmblemIcon({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Plus AI"
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M256 80c26.5 0 48 21.5 48 48v80h80c26.5 0 48 21.5 48 48s-21.5 48-48 48h-80v80c0 26.5-21.5 48-48 48s-48-21.5-48-48v-80h-80c-26.5 0-48-21.5-48-48s21.5-48 48-48h80v-80c0-26.5 21.5-48 48-48z"
          strokeWidth="24"
        />
        <line x1="256" y1="80" x2="256" y2="165" strokeWidth="14" />
        <line x1="256" y1="347" x2="256" y2="432" strokeWidth="14" />
        <line x1="80" y1="256" x2="165" y2="256" strokeWidth="14" />
        <line x1="347" y1="256" x2="432" y2="256" strokeWidth="14" />
        <path
          d="M256 150c18 68 38 88 106 106-68 18-88 38-106 106-18-68-38-88-106-106 68-18 88-38 106-106z"
          strokeWidth="16"
        />
      </g>
      <path
        d="M256 206c7 30 20 43 50 50-30 7-43 20-50 50-7-30-20-43-50-50 30-7 43-20 50-50z"
        fill="currentColor"
      />
    </svg>
  );
}

function ModelsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l8 4.5-8 4.5-8-4.5L12 3z" />
      <path d="M4 12l8 4.5 8-4.5" />
      <path d="M4 16.5L12 21l8-4.5" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function DeepThinkIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8" />
      <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
    </svg>
  );
}

function ImageCreateIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M21 15l-4.5-4.5L7 20" />
    </svg>
  );
}

function SmartCodeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 9l-4 3 4 3" />
      <path d="M16 9l4 3-4 3" />
      <path d="M13.5 6.5l-3 11" />
    </svg>
  );
}

function BugFixerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

function YouTubeVideoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="4" />
      <path d="M10 9l5.5 3-5.5 3V9z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function WebsiteBuilderIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M3 9h18" />
      <path d="M9 14l-2 2 2 2" />
      <path d="M15 14l2 2-2 2" />
    </svg>
  );
}

function AgentModeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="12" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M8.5 6.8l7 4.4" />
      <path d="M15.5 12.8l-7 4.4" />
    </svg>
  );
}

function RailChevronLeftIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function RailChevronRightIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

function VideoModeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.5" y="5" width="14" height="14" rx="2.5" />
      <path d="M16.5 10l5-3v10l-5-3z" />
    </svg>
  );
}

function PhoneControlIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="7" y="2.5" width="10" height="19" rx="2" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14 5h5v5" />
      <path d="M10 14L19 5" />
      <path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

function sanitizeClientSources(rawSources) {
  if (!Array.isArray(rawSources) || rawSources.length === 0) return [];
  const seen = new Set();
  const list = [];
  for (const item of rawSources) {
    const rawUri = typeof item?.uri === 'string' ? item.uri.trim() : '';
    if (!rawUri) continue;
    try {
      const parsed = new URL(rawUri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const uri = parsed.toString();
      if (seen.has(uri)) continue;
      seen.add(uri);
      list.push({
        title: (typeof item?.title === 'string' && item.title.trim() ? item.title.trim() : parsed.hostname).slice(0, 180),
        uri
      });
      if (list.length >= 8) break;
    } catch {
      continue;
    }
  }
  return list;
}

export default function App() {
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [settings, setSettings] = useState(() => normalizeSettings(readAppSettings()));
  const [loadedScopeKey, setLoadedScopeKey] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState('main');
  const [connectorQuery, setConnectorQuery] = useState('');
  const [connectedConnectorIds, setConnectedConnectorIds] = useState(() => loadConnectedConnectorIds());
  const [liveConnectorsState, setLiveConnectorsState] = useState(() => ({
    accounts: loadSavedPlatformAccounts()
  }));
  const handleUpdateLiveConnectorsState = useCallback((updater) => {
    setLiveConnectorsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveSavedPlatformAccounts(next?.accounts || {});
      return next || { accounts: {} };
    });
  }, []);
  const [imageMode, setImageMode] = useState(false);
  const [imageStyle, setImageStyle] = useState('auto');
  const [imageAspectRatio, setImageAspectRatio] = useState('1:1');
  const [videoMode, setVideoMode] = useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = useState(DEFAULT_VIDEO_ASPECT_RATIO);
  const [videoDuration, setVideoDuration] = useState(DEFAULT_VIDEO_DURATION);
  const [youtubeSummaryMode, setYoutubeSummaryMode] = useState(DEFAULT_YOUTUBE_SUMMARY_MODE);
  const [historyQuery, setHistoryQuery] = useState('');
  const [renamingChatId, setRenamingChatId] = useState(null);
  const [renamingTitle, setRenamingTitle] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [credits, setCredits] = useState(() =>
    reconcileCreditsWithHydrogenQuota(loadCreditsState())
  );
  const [globalCapacityExhausted, setGlobalCapacityExhausted] = useState(false);
  const [dailyQuota, setDailyQuota] = useState(() => {
    const saved = loadDailyQuotaState(undefined, QUOTA_STORAGE_KEY);
    return saved ? reconcileQuotaState(saved, {}) : null;
  });
  const [plusDailyQuota, setPlusDailyQuota] = useState(() => {
    const saved = loadDailyQuotaState(undefined, PLUS_QUOTA_STORAGE_KEY);
    return saved ? reconcileQuotaState(saved, { quotaPerKey: PLUS_QUOTA_PER_KEY }) : null;
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [authPromptMessage, setAuthPromptMessage] = useState('');
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminUsersList, setAdminUsersList] = useState([]);
  const [adminAnalytics, setAdminAnalytics] = useState({ totalVisits: 0, registeredUsersCount: 0 });
  const [adminQuotaAnalytics, setAdminQuotaAnalytics] = useState(() => ({
    cycleStartedAt: getPacificCycleStartMs(),
    ptDateKey: getPacificDateKey(),
    plusPlusUsed: 0,
    plusUsed: 0,
    plusPlusChars: 0,
    plusChars: 0
  }));
  const [shareStatus, setShareStatus] = useState(null);
  const [verificationStatus, setVerificationStatus] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [voiceCallPhase, setVoiceCallPhase] = useState('idle');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState(() =>
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
  );
  const mapsLibsRef = useRef({ placesLib: null, routesLib: null });
  const mapsLibsWaitersRef = useRef([]);
  const shareTimerRef = useRef(null);
  const voiceCallRef = useRef(null);
  const callLogoRef = useRef(null);
  const micWarmupPromiseRef = useRef(null);
  const welcomeEmblemRef = useRef(null);

  const imageInputRef = useRef(null);
  const pdfInputRef = useRef(null);
  const composerRef = useRef(null);
  const messageInputRef = useRef(null);
  const toolsStripRef = useRef(null);
  const [toolsRailOverflow, setToolsRailOverflow] = useState({
    isScrollable: false,
    hasMoreLeft: false,
    hasMoreRight: false
  });
  const renameInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceBaseTextRef = useRef('');
  const voiceFinalTextRef = useRef('');
  const voiceLatestTextRef = useRef('');
  const activeScopeRef = useRef(GUEST_SCOPE_KEY);
  const knownRemoteChatIdsRef = useRef(new Set());
  const deletedChatIdsRef = useRef(new Set());
  const pendingDisplayNameRef = useRef({ uid: null, displayName: '' });
  const healedProfileUidsRef = useRef(new Set());
  const quotaSyncInFlightRef = useRef(false);
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  const activeChatIdRef = useRef(activeChatId);
  activeChatIdRef.current = activeChatId;
  const agentAbortRef = useRef(null);
  const videoPollRef = useRef(null);
  const phoneControlAbortRef = useRef(null);
  const phoneSimTimersRef = useRef(new Map());

  const isSpeechSupported = Boolean(
    getSpeechRecognitionConstructor(typeof window !== 'undefined' ? window : null)
  );

  const langMeta = getLanguageMeta(settings.lang);
  const t = getTranslation(langMeta.code);
  const activeModelTier = normalizeModelTier(settings.selectedModel);
  const activeModelOption = MODEL_SELECTOR_OPTIONS.find((opt) => opt.id === activeModelTier) || MODEL_SELECTOR_OPTIONS[0];
  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const filteredChats = useMemo(
    () => filterChatsByTitle(chats, historyQuery),
    [chats, historyQuery]
  );
  const messages = activeChat?.messages || [];
  const hasRunningAgentMessage = useMemo(
    () => messages.some((m) => m?.agentTask?.status === 'running'),
    [messages]
  );
  const hasWaitingVideoMessage = useMemo(
    () => messages.some((m) => m?.videoTask?.status === 'submitting' || m?.videoTask?.status === 'polling'),
    [messages]
  );
  const hasPendingVideoImage = useMemo(
    () => Boolean(extractImageAttachmentForVideo(attachments)),
    [attachments]
  );
  const detectedYouTubeLink = useMemo(() => detectYouTubeLinkInText(input), [input]);

  const activeScopeKey = useMemo(
    () => getUserChatScopeKey(currentUser?.uid || ''),
    [currentUser?.uid]
  );
  activeScopeRef.current = activeScopeKey;

  const readBoolPref = (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v === '1';
    } catch {
      return fallback;
    }
  };
  const writeBoolPref = (key, value) => {
    try {
      localStorage.setItem(key, value ? '1' : '0');
    } catch {
      // ignore
    }
  };
  const [autoRoute, setAutoRoute] = useState(() => readBoolPref('zaka-auto-route', true));
  const [selfReviewEnabled, setSelfReviewEnabled] = useState(() => readBoolPref('zaka-self-review', true));

  function toggleZakaPref(key, setter, value) {
    setter(value);
    writeBoolPref(key, value);
  }

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setError('');
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const updateToolsRailOverflow = useCallback(() => {
    const el = toolsStripRef.current;
    if (!el || !el.firstElementChild || !el.lastElementChild) return;
    const containerRect = el.getBoundingClientRect();
    const firstRect = el.firstElementChild.getBoundingClientRect();
    const lastRect = el.lastElementChild.getBoundingClientRect();
    const next = measureToolsRailOverflow({
      containerLeft: containerRect.left,
      containerRight: containerRect.right,
      firstRectLeft: firstRect.left,
      firstRectRight: firstRect.right,
      lastRectLeft: lastRect.left,
      lastRectRight: lastRect.right,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth
    });
    setToolsRailOverflow((prev) => (
      prev.isScrollable === next.isScrollable
      && prev.hasMoreLeft === next.hasMoreLeft
      && prev.hasMoreRight === next.hasMoreRight
        ? prev
        : next
    ));
  }, []);

  useEffect(() => {
    const el = toolsStripRef.current;
    if (!el) return undefined;
    updateToolsRailOverflow();
    const rafId = window.requestAnimationFrame(updateToolsRailOverflow);
    const handleScroll = () => updateToolsRailOverflow();
    const handleResize = () => updateToolsRailOverflow();
    el.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    let observer = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(updateToolsRailOverflow);
      observer.observe(el);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [updateToolsRailOverflow, langMeta.dir, settings.lang]);

  function handleScrollToolsRail(direction) {
    const el = toolsStripRef.current;
    if (!el) return;
    el.scrollBy({
      left: computeToolsRailScrollStep(el.clientWidth, direction),
      behavior: 'smooth'
    });
  }

  function handleToolsRailWheel(event) {
    const el = toolsStripRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && event.deltaY !== 0) {
      el.scrollLeft += event.deltaY;
    }
  }

  function handleSelectComposerTool(toolKey, buttonEl = null) {
    const nextState = selectComposerToolState({
      deepThinking: settings.deepThinking,
      imageMode,
      smartCode: settings.smartCode,
      bugFixer: settings.bugFixer,
      websiteBuilder: settings.websiteBuilder,
      agentMode: settings.agentMode,
      videoMode,
      phoneControl: settings.phoneControl
    }, toolKey);

    setImageMode(nextState.imageMode);
    setVideoMode(nextState.videoMode);
    setSettings((prev) => normalizeSettings({
      ...prev,
      deepThinking: nextState.deepThinking,
      smartCode: nextState.smartCode,
      bugFixer: nextState.bugFixer,
      websiteBuilder: nextState.websiteBuilder,
      agentMode: nextState.agentMode,
      phoneControl: nextState.phoneControl
    }));

    if (buttonEl && typeof buttonEl.scrollIntoView === 'function') {
      buttonEl.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }

  useEffect(() => {
    const handleMapsQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleMapsQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleMapsQuotaExceeded);
    };
  }, []);

  const handleMapsLibrariesReady = useCallback((libs) => {
    mapsLibsRef.current = {
      placesLib: libs?.placesLib || mapsLibsRef.current.placesLib,
      routesLib: libs?.routesLib || mapsLibsRef.current.routesLib
    };
    if (mapsLibsRef.current.placesLib) {
      const waiters = mapsLibsWaitersRef.current.splice(0);
      for (const resolve of waiters) {
        resolve(mapsLibsRef.current);
      }
    }
  }, []);

  const ensureMapsApiKey = useCallback(async () => {
    if (mapsApiKey) return mapsApiKey;
    try {
      const res = await fetch('/api/maps-config', { cache: 'no-store' });
      const payload = res.ok ? await res.json() : null;
      const serverKey = typeof payload?.apiKey === 'string' ? payload.apiKey.trim() : '';
      if (serverKey) {
        setMapsApiKey(serverKey);
        return serverKey;
      }
    } catch {
      // Ignore config fetch failure gracefully.
    }
    return '';
  }, [mapsApiKey]);

  const ensureMapsLibraries = useCallback(async () => {
    const key = await ensureMapsApiKey();
    if (!key) return null;
    if (mapsLibsRef.current.placesLib) {
      return mapsLibsRef.current;
    }
    if (typeof window !== 'undefined' && window.google?.maps?.importLibrary) {
      try {
        const [placesLib, routesLib] = await Promise.all([
          window.google.maps.importLibrary('places'),
          window.google.maps.importLibrary('routes')
        ]);
        mapsLibsRef.current = { placesLib, routesLib };
        return mapsLibsRef.current;
      } catch {
        // Fall through to bridge waiter.
      }
    }
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => resolve(mapsLibsRef.current), 6000);
      mapsLibsWaitersRef.current.push((libs) => {
        window.clearTimeout(timer);
        resolve(libs);
      });
    });
  }, [ensureMapsApiKey]);

  useEffect(() => {
    const hasMapInChat = messages.some((m) => Boolean(m?.mapData || m?.mapMeta));
    if (hasMapInChat && !mapsApiKey) {
      ensureMapsApiKey();
    }
  }, [messages, mapsApiKey, ensureMapsApiKey]);

  useEffect(() => {
    document.documentElement.lang = langMeta.code;
    document.documentElement.dir = langMeta.dir;
    const origin = typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : undefined;
    const seoMeta = getSeoMetaForLanguage(langMeta.code, '/', origin, true);
    document.title = seoMeta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seoMeta.description);
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute('content', seoMeta.title);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute('content', seoMeta.description);
    const twTitleEl = document.querySelector('meta[name="twitter:title"]');
    if (twTitleEl) twTitleEl.setAttribute('content', seoMeta.title);
    const twDescEl = document.querySelector('meta[name="twitter:description"]');
    if (twDescEl) twDescEl.setAttribute('content', seoMeta.description);
  }, [langMeta.code, langMeta.dir]);

  useEffect(() => {
    if (sidebarOpen) {
      document.body.classList.add('sidebar-is-open');
    } else {
      document.body.classList.remove('sidebar-is-open');
    }
    return () => document.body.classList.remove('sidebar-is-open');
  }, [sidebarOpen]);

  useEffect(() => {
    writeAppSettings(settings);
  }, [settings]);

  useEffect(() => {
    function handleVoiceChangeEvent(event) {
      const nextPrimary = event?.detail?.voiceName;
      const nextSecondary = event?.detail?.secondVoiceName;
      if (!nextPrimary) return;
      setSettings((prev) => {
        const nextNormalized = normalizeSettings({
          ...prev,
          ttsVoice: nextPrimary,
          ...(nextSecondary ? { ttsSecondVoice: nextSecondary } : {})
        });
        if (
          nextNormalized.ttsVoice === prev.ttsVoice
          && nextNormalized.ttsSecondVoice === prev.ttsSecondVoice
        ) {
          return prev;
        }
        return nextNormalized;
      });
    }
    function handleVoiceStorageEvent(event) {
      if (event?.key === TTS_VOICE_STORAGE_KEY || event?.key === TTS_SECOND_VOICE_STORAGE_KEY) {
        const savedVoice = loadSavedTtsVoice();
        const savedSecond = loadSavedSecondTtsVoice(savedVoice);
        setSettings((prev) => normalizeSettings({
          ...prev,
          ttsVoice: savedVoice,
          ttsSecondVoice: savedSecond
        }));
      }
    }
    window.addEventListener(TTS_VOICE_CHANGE_EVENT, handleVoiceChangeEvent);
    window.addEventListener('storage', handleVoiceStorageEvent);
    return () => {
      window.removeEventListener(TTS_VOICE_CHANGE_EVENT, handleVoiceChangeEvent);
      window.removeEventListener('storage', handleVoiceStorageEvent);
    };
  }, []);

  useEffect(() => {
    if (!shouldPersistChatsForScope(activeScopeKey, loadedScopeKey)) return;
    saveOfflineState({ chats, activeChatId, settings }, activeScopeKey);
  }, [chats, activeChatId, settings, activeScopeKey, loadedScopeKey]);

  useEffect(() => {
    const storageKey = getUserCreditsStorageKey(currentUser?.uid || '');
    saveCreditsState(credits, storageKey);
  }, [credits, currentUser?.uid]);

  const activeHydrogenQuota = useMemo(() => {
    const todayKey = getLocalCalendarDateString();
    const limit = clampDailyLimit(userProfile?.dailyLimit || DAILY_HYDROGEN_LIMIT);
    if (currentUser?.uid && userProfile) {
      return getProfileHydrogenQuotaState(userProfile, todayKey, limit);
    }
    const clampedGuestLimit = Math.min(limit, DAILY_HYDROGEN_LIMIT);
    const usedGuest = Math.min(clampedGuestLimit, getHydrogenUsedToday());
    return {
      used: usedGuest,
      remaining: Math.max(0, clampedGuestLimit - usedGuest),
      limit: clampedGuestLimit,
      quotaDate: todayKey,
      needsReset: false
    };
  }, [currentUser?.uid, userProfile]);

  useEffect(() => {
    const canEnforceProfileQuota = !currentUser?.uid || Boolean(userProfile);
    if (!canEnforceProfileQuota) return;
    if (
      shouldAutoSwitchHydrogenToLite({
        selectedModel: activeModelTier,
        usedCount: activeHydrogenQuota.used,
        dailyLimit: activeHydrogenQuota.limit
      })
    ) {
      setSettings((prev) => normalizeSettings({ ...prev, selectedModel: FAST_MODEL_TIER }));
    }
  }, [currentUser?.uid, userProfile, activeHydrogenQuota.used, activeHydrogenQuota.limit, activeModelTier]);

  useEffect(() => {
    if (!renamingChatId) return;
    const inputEl = renameInputRef.current;
    if (!inputEl) return;
    inputEl.focus();
    try {
      const len = inputEl.value.length;
      inputEl.setSelectionRange(len, len);
    } catch {
      // Ignore selection errors on unsupported input types.
    }
  }, [renamingChatId]);

  const userIsAdmin = useMemo(() => isAdminUser(currentUser), [currentUser]);
  const userIsUnverifiedAdmin = useMemo(() => isAdminEmailUnverified(currentUser), [currentUser]);
  const userIsBanned = useMemo(
    () => Boolean(currentUser) && !userIsAdmin && isUserBanned(userProfile),
    [currentUser, userIsAdmin, userProfile]
  );
  const userIsBannedRef = useRef(userIsBanned);
  userIsBannedRef.current = userIsBanned;

  const syncChatToCloud = useCallback((uid, chatObj) => {
    if (!uid || !chatObj || userIsBannedRef.current) return;
    const isKnownRemote = knownRemoteChatIdsRef.current.has(chatObj.id);
    upsertUserChatInFirestore(uid, chatObj, { isKnownRemote })
      .then(() => {
        knownRemoteChatIdsRef.current.add(chatObj.id);
      })
      .catch((err) => {
        console.error('Failed syncing chat to Firestore:', err);
      });
  }, []);

  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    let active = true;
    getRedirectResult(auth).catch((err) => {
      if (!active || !err) return;
      const hostname = typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : '';
      const msg = mapFirebaseAuthError(err, tRef.current, { provider: 'google', hostname });
      setAuthModalMode('login');
      setAuthPromptMessage(msg);
      setAuthModalOpen(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let unsubProfile = null;
    let cancelled = false;
    let previousUid = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (cancelled) return;

      const nextUid = firebaseUser?.uid || null;
      const nextScopeKey = getUserChatScopeKey(nextUid || '');
      const switchedAccount = previousUid !== nextUid;
      previousUid = nextUid;
      activeScopeRef.current = nextScopeKey;

      // Immediately clear previous account's in-memory UI state before hydrating the new account.
      setLoadedScopeKey(null);
      setChats([]);
      setActiveChatId(null);
      if (switchedAccount) {
        setInput('');
        setAttachments([]);
        setHistoryQuery('');
        setError('');
        setIsSending(false);
        setVerificationStatus('');
      }
      knownRemoteChatIdsRef.current = new Set();
      deletedChatIdsRef.current = new Set();

      setCurrentUser(firebaseUser || null);
      setAuthReady(true);

      if (!firebaseUser) {
        setUserProfile(null);
        setAdminModalOpen(false);
        setAdminUsersList([]);
        setCredits(loadCreditsState());
        const guestHydrated = await loadOfflineState(GUEST_SCOPE_KEY);
        if (cancelled || activeScopeRef.current !== GUEST_SCOPE_KEY) return;
        setChats(guestHydrated.chats);
        setActiveChatId(guestHydrated.activeChatId);
        setLoadedScopeKey(GUEST_SCOPE_KEY);
        return;
      }

      const cachedKey = getUserCreditsStorageKey(firebaseUser.uid);
      setCredits(
        reconcileCreditsWithHydrogenQuota(
          loadCreditsState(getLocalDateKey(), Date.now(), DAILY_FREE_CREDITS, cachedKey)
        )
      );

      const userHydrated = await loadOfflineState(nextScopeKey);
      if (cancelled || activeScopeRef.current !== nextScopeKey) return;
      setChats(userHydrated.chats);
      setActiveChatId(userHydrated.activeChatId);
      setLoadedScopeKey(nextScopeKey);

      const pendingName = pendingDisplayNameRef.current?.uid === firebaseUser.uid
        ? pendingDisplayNameRef.current.displayName
        : '';

      let syncedProfile = null;
      try {
        syncedProfile = await syncUserProfileOnSignIn(firebaseUser, { preferredDisplayName: pendingName });
      } catch (err) {
        console.error('Failed syncing user profile:', err);
      }

      if (cancelled || activeScopeRef.current !== nextScopeKey) return;
      if (syncedProfile) {
        setUserProfile(syncedProfile);
        if (!syncedProfile.offlineFallback) {
          const nowMs = Date.now();
          const todayKey = getLocalCalendarDateString(new Date(nowMs));
          const userDailyLimit = clampDailyLimit(syncedProfile.dailyLimit);
          const pq = getProfileHydrogenQuotaState(syncedProfile, todayKey, userDailyLimit);
          const synced = {
            ...normalizeCreditsState(
              {
                remaining: pq.remaining,
                cycleStartedAt: Number(syncedProfile.cycleStartedAt) || nowMs,
                lastResetDate: todayKey,
                totalUsed: Number(syncedProfile.totalUsed) || 0
              },
              todayKey,
              nowMs,
              userDailyLimit
            ),
            remaining: pq.remaining,
            dailyLimit: pq.limit
          };
          setCredits(synced);
          saveCreditsState(synced, cachedKey);
        }
      }

      unsubProfile = subscribeUserProfile(
        firebaseUser.uid,
        (profileData) => {
          if (cancelled || activeScopeRef.current !== nextScopeKey) return;
          setUserProfile(profileData);
          if (isUserBanned(profileData)) {
            return;
          }
          const nowMs = Date.now();
          const todayKey = getLocalCalendarDateString(new Date(nowMs));
          const userDailyLimit = clampDailyLimit(profileData.dailyLimit);
          const pq = getProfileHydrogenQuotaState(profileData, todayKey, userDailyLimit);
          if (pq.needsReset && !quotaSyncInFlightRef.current) {
            quotaSyncInFlightRef.current = true;
            syncDailyHydrogenQuotaInFirestore(firebaseUser.uid, profileData)
              .catch((syncErr) => {
                console.error('Failed syncing daily hydrogen quota on open:', syncErr);
              })
              .finally(() => {
                quotaSyncInFlightRef.current = false;
              });
          }
          const synced = {
            ...normalizeCreditsState(
              {
                remaining: pq.remaining,
                cycleStartedAt: Number(profileData.cycleStartedAt) || nowMs,
                lastResetDate: todayKey,
                totalUsed: Number(profileData.totalUsed) || 0
              },
              todayKey,
              nowMs,
              userDailyLimit
            ),
            remaining: pq.remaining,
            dailyLimit: pq.limit
          };
          setCredits(synced);
          saveCreditsState(synced, cachedKey);
        },
        (subErr) => {
          console.error('User profile subscription error:', subErr);
        },
        () => {
          if (cancelled || activeScopeRef.current !== nextScopeKey) return;
          if (healedProfileUidsRef.current.has(firebaseUser.uid)) return;
          healedProfileUidsRef.current.add(firebaseUser.uid);
          const healName = pendingDisplayNameRef.current?.uid === firebaseUser.uid
            ? pendingDisplayNameRef.current.displayName
            : '';
          syncUserProfileOnSignIn(firebaseUser, { preferredDisplayName: healName })
            .then((healed) => {
              if (healed && !cancelled && activeScopeRef.current === nextScopeKey) {
                setUserProfile(healed);
              }
            })
            .catch((healErr) => {
              console.error('Failed healing missing user profile:', healErr);
            });
        }
      );
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  useEffect(() => {
    const uid = currentUser?.uid || '';
    if (!authReady || !uid || !userProfile || userIsBanned) {
      return undefined;
    }

    const expectedScopeKey = getUserChatScopeKey(uid);
    let cancelled = false;

    const unsubChats = subscribeUserChats(
      uid,
      (remoteChats) => {
        if (cancelled || activeScopeRef.current !== expectedScopeKey) return;
        for (const chat of remoteChats) {
          knownRemoteChatIdsRef.current.add(chat.id);
        }
        const filteredRemote = remoteChats.filter(
          (chat) => !deletedChatIdsRef.current.has(chat.id)
        );
        const merged = mergeStoredChats(filteredRemote, chatsRef.current);
        setChats(merged);
        setActiveChatId((currentActive) => (
          currentActive && merged.some((c) => c.id === currentActive)
            ? currentActive
            : (merged[0]?.id || null)
        ));
      },
      (chatsErr) => {
        console.error('User chats subscription error:', chatsErr);
      }
    );

    return () => {
      cancelled = true;
      unsubChats();
    };
  }, [authReady, currentUser?.uid, userProfile, userIsBanned]);

  useEffect(() => {
    if (!userIsBanned) return;
    setSidebarOpen(false);
    setSettingsOpen(false);
    setAdminModalOpen(false);
    setAuthModalOpen(false);
    setVoiceCallOpen(false);
    setModelMenuOpen(false);
    setAttachMenuOpen(false);
    setIsSending(false);
  }, [userIsBanned]);

  useEffect(() => {
    if (!authReady || !userIsAdmin) {
      setAdminUsersList([]);
      setAdminAnalytics({ totalVisits: 0, registeredUsersCount: 0 });
      setAdminQuotaAnalytics({
        cycleStartedAt: getPacificCycleStartMs(),
        ptDateKey: getPacificDateKey(),
        plusPlusUsed: 0,
        plusUsed: 0,
        plusPlusChars: 0,
        plusChars: 0
      });
      return undefined;
    }

    const unsubAdmin = subscribeAdminDashboardData({
      onUsers: (rows) => setAdminUsersList(rows),
      onAnalytics: (stats) => setAdminAnalytics(stats),
      onQuotaAnalytics: (qStats) => setAdminQuotaAnalytics(qStats),
      onError: (err) => {
        console.error('Admin dashboard subscription error:', err);
      }
    });

    return () => unsubAdmin();
  }, [authReady, userIsAdmin]);

  const syncServerQuota = useCallback(async () => {
    try {
      const response = await fetch('/api/quota', { cache: 'no-store' });
      if (!response.ok) return;
      const serverMeta = await response.json().catch(() => null);
      if (!serverMeta || typeof serverMeta.validKeyCount !== 'number') return;

      const plusPlusMeta = serverMeta?.models?.[SUPER_MODEL_TIER] || serverMeta;
      const plusMeta = serverMeta?.models?.[FAST_MODEL_TIER] || {
        validKeyCount: serverMeta.validKeyCount,
        exhaustedKeyCount: 0,
        quotaPerKey: PLUS_QUOTA_PER_KEY
      };

      setDailyQuota((prev) => {
        const next = reconcileQuotaState(
          prev || loadDailyQuotaState(undefined, QUOTA_STORAGE_KEY),
          plusPlusMeta,
          Date.now()
        );
        saveDailyQuotaState(next, undefined, QUOTA_STORAGE_KEY);
        setGlobalCapacityExhausted(next.validKeyCount > 0 && next.remaining === 0);
        return next;
      });
      setPlusDailyQuota((prev) => {
        const next = reconcileQuotaState(
          prev || loadDailyQuotaState(undefined, PLUS_QUOTA_STORAGE_KEY),
          { ...plusMeta, quotaPerKey: plusMeta.quotaPerKey || PLUS_QUOTA_PER_KEY },
          Date.now()
        );
        saveDailyQuotaState(next, undefined, PLUS_QUOTA_STORAGE_KEY);
        return next;
      });
    } catch {
      setDailyQuota((prev) => {
        const base = prev || loadDailyQuotaState(undefined, QUOTA_STORAGE_KEY);
        if (!base) return prev;
        const next = reconcileQuotaState(base, {}, Date.now());
        saveDailyQuotaState(next, undefined, QUOTA_STORAGE_KEY);
        setGlobalCapacityExhausted(next.validKeyCount > 0 && next.remaining === 0);
        return next;
      });
      setPlusDailyQuota((prev) => {
        const base = prev || loadDailyQuotaState(undefined, PLUS_QUOTA_STORAGE_KEY);
        if (!base) return prev;
        const next = reconcileQuotaState(base, { quotaPerKey: PLUS_QUOTA_PER_KEY }, Date.now());
        saveDailyQuotaState(next, undefined, PLUS_QUOTA_STORAGE_KEY);
        return next;
      });
    }
  }, []);

  const handleRefreshAdminDashboard = useCallback(async () => {
    const tasks = [syncServerQuota()];
    if (userIsAdmin) {
      tasks.push(
        fetchAdminDashboardData().then((fresh) => {
          if (Array.isArray(fresh?.users)) {
            setAdminUsersList(fresh.users);
          }
          if (fresh?.analytics) {
            setAdminAnalytics(fresh.analytics);
          }
          if (fresh?.quotaAnalytics) {
            setAdminQuotaAnalytics(fresh.quotaAnalytics);
          }
        })
      );
    }
    await Promise.all(tasks);
  }, [syncServerQuota, userIsAdmin]);

  useEffect(() => {
    const unsubscribeWorkspaceAuth = initWorkspaceAuth(undefined, () => {
      setLiveConnectorsState((prev) => (prev?.workspace ? { ...prev, workspace: null } : prev));
    });
    syncServerQuota();
    const intervalId = window.setInterval(() => {
      setDailyQuota((prev) => {
        if (!prev) return prev;
        const next = reconcileQuotaState(prev, {}, Date.now());
        if (next.cycleStartedAt !== prev.cycleStartedAt || next.remaining !== prev.remaining) {
          saveDailyQuotaState(next, undefined, QUOTA_STORAGE_KEY);
          setGlobalCapacityExhausted(next.validKeyCount > 0 && next.remaining === 0);
          return next;
        }
        return prev;
      });
      setPlusDailyQuota((prev) => {
        if (!prev) return prev;
        const next = reconcileQuotaState(prev, { quotaPerKey: PLUS_QUOTA_PER_KEY }, Date.now());
        if (next.cycleStartedAt !== prev.cycleStartedAt || next.remaining !== prev.remaining) {
          saveDailyQuotaState(next, undefined, PLUS_QUOTA_STORAGE_KEY);
          return next;
        }
        return prev;
      });
      setCredits((prev) => {
        const now = Date.now();
        const today = getLocalCalendarDateString(new Date(now));
        const limit = clampDailyLimit(userProfile?.dailyLimit || prev.dailyLimit);
        const profileNeedsReset = Boolean(currentUser?.uid && userProfile && doesHydrogenQuotaNeedReset(userProfile, today));
        if (!profileNeedsReset && !isCreditsCycleExpired(prev, today, now)) return prev;
        if (currentUser?.uid && userProfile && !quotaSyncInFlightRef.current) {
          quotaSyncInFlightRef.current = true;
          syncDailyHydrogenQuotaInFirestore(currentUser.uid, userProfile)
            .catch(() => {})
            .finally(() => {
              quotaSyncInFlightRef.current = false;
            });
        }
        return {
          ...normalizeCreditsState(prev, today, now, limit),
          remaining: limit,
          dailyLimit: limit,
          lastResetDate: today
        };
      });
    }, 30000);

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        syncServerQuota();
        setCredits((prev) => {
          const now = Date.now();
          const today = getLocalCalendarDateString(new Date(now));
          const limit = clampDailyLimit(userProfile?.dailyLimit || prev.dailyLimit);
          const profileNeedsReset = Boolean(currentUser?.uid && userProfile && doesHydrogenQuotaNeedReset(userProfile, today));
          if (!profileNeedsReset && !isCreditsCycleExpired(prev, today, now)) return prev;
          if (currentUser?.uid && userProfile && !quotaSyncInFlightRef.current) {
            quotaSyncInFlightRef.current = true;
            syncDailyHydrogenQuotaInFirestore(currentUser.uid, userProfile)
              .catch(() => {})
              .finally(() => {
                quotaSyncInFlightRef.current = false;
              });
          }
          return {
            ...normalizeCreditsState(prev, today, now, limit),
            remaining: limit,
            dailyLimit: limit,
            lastResetDate: today
          };
        });
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      unsubscribeWorkspaceAuth?.();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [syncServerQuota, currentUser?.uid, userProfile]);

  useEffect(() => enableChatAutoScroll(), []);

  useEffect(() => {
    if (!attachMenuOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (event.target instanceof Element && !event.target.closest('.attachment-menu-wrap')) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [attachMenuOpen]);

  useEffect(() => {
    if (!modelMenuOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (event.target instanceof Element && !event.target.closest('.model-dropdown-wrap')) {
        setModelMenuOpen(false);
      }
    };
    const handleKeyDownClose = (event) => {
      if (event.key === 'Escape') setModelMenuOpen(false);
    };
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDownClose);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDownClose);
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    scrollToBottom();
  }, [activeChatId, messages.length, isSending]);

  const commitChatRename = useCallback((chatId, rawTitle) => {
    const nextTitle = typeof rawTitle === 'string' ? rawTitle.trim().slice(0, 80) : '';
    setRenamingChatId(null);
    setRenamingTitle('');
    if (!chatId || !nextTitle) return;
    const uid = currentUser?.uid || '';
    setChats((prev) =>
      prev.map((chat) => {
        if (chat.id !== chatId || chat.title === nextTitle) return chat;
        const updated = { ...chat, title: nextTitle, updatedAt: Date.now() };
        if (uid) syncChatToCloud(uid, updated);
        return updated;
      })
    );
  }, [currentUser?.uid, syncChatToCloud]);

  useEffect(() => {
    const handleExternalRename = (event) => {
      const detail = event?.detail;
      const nextTitle = typeof detail?.title === 'string' ? detail.title.trim().slice(0, 80) : '';
      if (!nextTitle) return;
      const uid = currentUser?.uid || '';
      setChats((prev) =>
        prev.map((chat) => {
          const matches = (detail.chatId && chat.id === detail.chatId)
            || (!detail.chatId && chat.title === detail.previousTitle);
          if (!matches) return chat;
          const updated = { ...chat, title: nextTitle, updatedAt: Date.now() };
          if (uid) syncChatToCloud(uid, updated);
          return updated;
        })
      );
    };
    window.addEventListener('zaka-chat-rename', handleExternalRename);
    return () => window.removeEventListener('zaka-chat-rename', handleExternalRename);
  }, [currentUser?.uid, syncChatToCloud]);

  const stopVoiceDictation = useCallback((abortImmediately = false) => {
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        if (abortImmediately && typeof recognition.abort === 'function') {
          recognition.abort();
        } else if (typeof recognition.stop === 'function') {
          recognition.stop();
        }
      } catch {
        // Ignore stop errors on already-ended recognition sessions.
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopVoiceDictation(true);
      if (videoPollRef.current) {
        videoPollRef.current.cancelled = true;
        if (videoPollRef.current.timerId) {
          window.clearTimeout(videoPollRef.current.timerId);
        }
        videoPollRef.current.abortController?.abort();
        videoPollRef.current = null;
      }
    };
  }, [stopVoiceDictation]);

  useEffect(() => {
    if (isListening) {
      stopVoiceDictation(true);
    }
  }, [langMeta.code]);

  function handleToggleVoiceDictation() {
    if (isListening) {
      const committed = voiceLatestTextRef.current || mergeDictatedText(voiceBaseTextRef.current, voiceFinalTextRef.current, '');
      stopVoiceDictation(false);
      setInput(committed);
      voiceBaseTextRef.current = committed;
      messageInputRef.current?.focus();
      return;
    }

    const SpeechRecognitionCtor = getSpeechRecognitionConstructor(
      typeof window !== 'undefined' ? window : null
    );
    if (!SpeechRecognitionCtor) {
      setError(t.voiceUnsupported);
      return;
    }

    setError('');
    voiceBaseTextRef.current = input;
    voiceFinalTextRef.current = '';
    voiceLatestTextRef.current = input;

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = resolveSpeechLocale(langMeta.code);
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const { finalText, interimText } = extractSpeechTranscript(event?.results);
        voiceFinalTextRef.current = finalText;
        const nextValue = mergeDictatedText(voiceBaseTextRef.current, finalText, interimText);
        voiceLatestTextRef.current = nextValue;
        setInput(nextValue);
      };

      recognition.onerror = (event) => {
        const errKey = mapSpeechErrorToKey(event?.error);
        if (errKey && t[errKey]) {
          setError(t[errKey]);
        }
        stopVoiceDictation(true);
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          setIsListening(false);
          const finalized = mergeDictatedText(voiceBaseTextRef.current, voiceFinalTextRef.current, '');
          if (finalized !== voiceBaseTextRef.current) {
            setInput(finalized);
          }
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setError(t.voiceGenericError);
    }
  }

  function updateSetting(key, value) {
    setSettings((prev) => {
      const patch = { [key]: value };
      if (key === 'ttsVoice') {
        const savedPrimary = saveTtsVoice(value);
        patch.ttsVoice = savedPrimary;
        if (prev.ttsSecondVoice === savedPrimary) {
          patch.ttsSecondVoice = saveSecondTtsVoice(pickDistinctSecondVoice(savedPrimary));
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(TTS_VOICE_CHANGE_EVENT, {
            detail: {
              voiceName: savedPrimary,
              secondVoiceName: patch.ttsSecondVoice || prev.ttsSecondVoice,
              sourceId: 'settings-modal'
            }
          }));
        }
      }
      return normalizeSettings({ ...prev, ...patch });
    });
    if (key === 'lang' && typeof window !== 'undefined' && window.history?.replaceState) {
      const parsed = parseLocaleFromPathname(window.location.pathname || '/');
      if (parsed.basePath === '/') {
        const nextUrl = `${buildLocalePath(value, '/')}${window.location.search || ''}${window.location.hash || ''}`;
        if (nextUrl !== `${window.location.pathname}${window.location.search || ''}${window.location.hash || ''}`) {
          window.history.replaceState(null, '', nextUrl);
        }
      }
    }
  }

  function updateMessageInChat(chatId, messageId, updater, { syncCloud = false } = {}) {
    const uid = currentUser?.uid || '';
    setChats((prev) =>
      prev.map((chat) => {
        if (chat.id !== chatId) return chat;
        const updated = {
          ...chat,
          updatedAt: Date.now(),
          messages: chat.messages.map((m) => (m.id === messageId ? updater(m) : m))
        };
        if (syncCloud && uid) syncChatToCloud(uid, updated);
        return updated;
      })
    );
  }

  function handleNewChat() {
    setActiveChatId(null);
    setError('');
    setSidebarOpen(false);
  }

  function openAuthDialog(mode = 'login', prompt = '') {
    setAuthModalMode(mode);
    setAuthPromptMessage(prompt);
    setAuthModalOpen(true);
    setSidebarOpen(false);
  }

  async function handleResendAdminVerification() {
    if (!currentUser || sendingVerification) return;
    setSendingVerification(true);
    setVerificationStatus('');
    try {
      await sendEmailVerification(currentUser);
      setVerificationStatus(t.adminVerificationSentNotice);
    } catch (err) {
      setVerificationStatus(mapFirebaseAuthError(err, t));
    } finally {
      setSendingVerification(false);
    }
  }

  async function handleSignOut() {
    try {
      if (agentAbortRef.current) {
        agentAbortRef.current.controller.abort();
        agentAbortRef.current = null;
      }
      if (videoPollRef.current) {
        videoPollRef.current.cancelled = true;
        if (videoPollRef.current.timerId) {
          window.clearTimeout(videoPollRef.current.timerId);
        }
        videoPollRef.current.abortController?.abort();
        videoPollRef.current = null;
      }
      if (phoneControlAbortRef.current) {
        phoneControlAbortRef.current.controller.abort();
        phoneControlAbortRef.current = null;
      }
      for (const timerId of phoneSimTimersRef.current.values()) {
        window.clearTimeout(timerId);
      }
      phoneSimTimersRef.current.clear();
      stopVoiceDictation(true);
      setLoadedScopeKey(null);
      setChats([]);
      setActiveChatId(null);
      setInput('');
      setAttachments([]);
      setHistoryQuery('');
      setRenamingChatId(null);
      setRenamingTitle('');
      knownRemoteChatIdsRef.current = new Set();
      deletedChatIdsRef.current = new Set();
      setAdminModalOpen(false);
      setSidebarOpen(false);
      setError('');
      await signOut(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.genericError);
    }
  }

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) {
        window.clearTimeout(shareTimerRef.current);
      }
      for (const timerId of phoneSimTimersRef.current.values()) {
        window.clearTimeout(timerId);
      }
      phoneSimTimersRef.current.clear();
      if (phoneControlAbortRef.current) {
        phoneControlAbortRef.current.controller.abort();
        phoneControlAbortRef.current = null;
      }
    };
  }, []);

  async function handleShareApp() {
    if (shareTimerRef.current) {
      window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = null;
    }
    const payload = buildSharePayload(t, typeof window !== 'undefined' ? window.location : null);
    const result = await shareOrCopyApp({ payload });
    if (result.aborted) {
      return;
    }
    if (result.ok) {
      setShareStatus({
        isError: false,
        message: result.method === 'web-share' ? t.shareAppSharedStatus : t.shareAppCopiedStatus
      });
    } else {
      setShareStatus({
        isError: true,
        message: t.shareAppErrorStatus
      });
    }
    shareTimerRef.current = window.setTimeout(() => {
      setShareStatus(null);
      shareTimerRef.current = null;
    }, 4500);
  }

  function handleSelectChat(chatId) {
    setActiveChatId(chatId);
    setError('');
    setSidebarOpen(false);
  }

  function handleDeleteChat(chatId) {
    if (userIsBanned) return;
    if (renamingChatId === chatId) {
      setRenamingChatId(null);
      setRenamingTitle('');
    }
    deletedChatIdsRef.current.add(chatId);
    knownRemoteChatIdsRef.current.delete(chatId);
    const remainingChats = chatsRef.current.filter((c) => c.id !== chatId);
    setChats(remainingChats);
    if (activeChatIdRef.current === chatId) {
      setActiveChatId(remainingChats[0]?.id || null);
    }
    if (currentUser?.uid) {
      deleteUserChatInFirestore(currentUser.uid, chatId).catch((err) => {
        console.error('Failed deleting chat from Firestore:', err);
      });
    }
  }

  async function handleClearHistory() {
    if (userIsBanned) return;
    if (agentAbortRef.current) {
      agentAbortRef.current.controller.abort();
      agentAbortRef.current = null;
      setIsSending(false);
    }
    if (videoPollRef.current) {
      videoPollRef.current.cancelled = true;
      if (videoPollRef.current.timerId) {
        window.clearTimeout(videoPollRef.current.timerId);
      }
      videoPollRef.current.abortController?.abort();
      videoPollRef.current = null;
      setIsSending(false);
    }
    if (phoneControlAbortRef.current) {
      phoneControlAbortRef.current.controller.abort();
      phoneControlAbortRef.current = null;
      setIsSending(false);
    }
    for (const timerId of phoneSimTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    phoneSimTimersRef.current.clear();
    const existingIds = chatsRef.current.map((c) => c.id);
    for (const id of existingIds) {
      deletedChatIdsRef.current.add(id);
      knownRemoteChatIdsRef.current.delete(id);
    }
    setChats([]);
    setActiveChatId(null);
    setSettingsOpen(false);
    await clearOfflineChats(settings, activeScopeKey);
    if (currentUser?.uid && existingIds.length > 0) {
      clearUserChatsInFirestore(currentUser.uid, existingIds).catch((err) => {
        console.error('Failed clearing user chats in Firestore:', err);
      });
    }
  }

  async function handleFileSelect(event) {
    setAttachMenuOpen(false);
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;

    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      setError(t.maxAttachmentsError);
      return;
    }

    const nextItems = [];
    for (const file of files) {
      const isValidType = file.type.startsWith('image/') || file.type === 'application/pdf';
      if (!isValidType) {
        setError(t.fileTypeError);
        return;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(t.fileSizeError);
        return;
      }
      const data = await readFileAsDataUrl(file);
      nextItems.push({
        id: createId('file'),
        name: file.name,
        mimeType: file.type,
        data
      });
    }

    setError('');
    setAttachments((prev) => [...prev, ...nextItems]);
  }

  function removeAttachment(id) {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleDownloadImage(url) {
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const mimeExt = blob.type?.split('/')[1]?.split(';')[0]?.replace('jpeg', 'jpg') || 'jpg';
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `zaka-plus-${Date.now()}.${mimeExt}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      const link = document.createElement('a');
      link.href = url;
      link.download = `zaka-plus-${Date.now()}.jpg`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  }

  async function handleRegenerateImage(chatId, msg) {
    if (!chatId || !msg?.prompt || isSending) return;
    if (!currentUser?.uid) {
      openAuthDialog('login', t.authRequiredToSend);
      return;
    }
    const nextSeed = Math.floor(Math.random() * 100000);
    setIsSending(true);
    updateMessageInChat(chatId, msg.id, (m) => ({
      ...m,
      imageLoading: true,
      imageError: false,
      imageErrorMessage: ''
    }));
    try {
      const result = await generateImageViaApi(msg.prompt, {
        style: msg.imageStyle || 'auto',
        aspectRatio: msg.imageAspectRatio || '1:1',
        seed: nextSeed
      });
      updateMessageInChat(
        chatId,
        msg.id,
        (m) => ({
          ...m,
          englishPrompt: result.englishPrompt,
          imageUrl: result.imageUrl,
          imageSeed: result.seed,
          imageModel: result.model || 'flux',
          imageError: false,
          imageErrorMessage: ''
        }),
        { syncCloud: true }
      );
      scrollToBottom();
    } catch (err) {
      const msgText = err instanceof Error && err.message ? err.message : t.imageLoadError;
      updateMessageInChat(
        chatId,
        msg.id,
        (m) => ({
          ...m,
          imageLoading: false,
          imageError: true,
          imageErrorMessage: msgText
        }),
        { syncCloud: true }
      );
    } finally {
      setIsSending(false);
    }
  }

  async function handleRetryChatError(chatId, errorMsg) {
    if (!chatId || !errorMsg?.retryPayload || isSending) return;
    if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setIsOnline(false);
      setError(t.offlineSendError);
      return;
    }
    if (!currentUser) {
      openAuthDialog('login', t.authRequiredToSend);
      return;
    }
    setError('');
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId
          ? { ...chat, messages: chat.messages.filter((m) => m.id !== errorMsg.id) }
          : chat
      )
    );
    await executeChatTurn({
      ...errorMsg.retryPayload,
      skipAppendUserMessage: true,
      existingChatIdOverride: chatId
    });
  }

  async function executeChatTurn({
    promptText,
    outgoingAttachments = [],
    messageAttachments = [],
    extraSystemInstruction = '',
    youtubeVideoUrl = '',
    youtubeSummaryMode: requestedYoutubeSummaryMode = '',
    responseLangCode = '',
    skipAppendUserMessage = false,
    existingChatIdOverride = null
  }) {
    if (userIsBannedRef.current) {
      return { error: t.bannedScreenTitle };
    }
    const trimmed = typeof promptText === 'string' ? promptText.trim() : '';
    const nowMs = Date.now();
    const todayKey = getLocalCalendarDateString(new Date(nowMs));
    const userLimit = clampDailyLimit(userProfile?.dailyLimit || credits.dailyLimit);
    let currentHydrogenUsed = getHydrogenUsedToday(new Date(nowMs));
    let currentCredits;
    if (currentUser?.uid && userProfile) {
      const pq = getProfileHydrogenQuotaState(userProfile, todayKey, userLimit);
      if (pq.needsReset && !quotaSyncInFlightRef.current) {
        quotaSyncInFlightRef.current = true;
        syncDailyHydrogenQuotaInFirestore(currentUser.uid, userProfile)
          .then((syncedFields) => {
            if (syncedFields) {
              setUserProfile((p) => (p ? { ...p, ...syncedFields } : p));
            }
          })
          .catch(() => {})
          .finally(() => {
            quotaSyncInFlightRef.current = false;
          });
      }
      currentHydrogenUsed = pq.used;
      currentCredits = {
        ...normalizeCreditsState(credits, todayKey, nowMs, userLimit),
        remaining: pq.remaining,
        dailyLimit: pq.limit,
        lastResetDate: todayKey
      };
    } else {
      currentCredits = reconcileCreditsWithHydrogenQuota(
        normalizeCreditsState(credits, todayKey, nowMs, userLimit),
        userLimit
      );
    }
    if (
      currentCredits.remaining !== credits.remaining
      || currentCredits.lastResetDate !== credits.lastResetDate
      || currentCredits.cycleStartedAt !== credits.cycleStartedAt
    ) {
      setCredits(currentCredits);
    }

    const hydrogenExhausted = hasExhaustedDailyHydrogenAttempts({
      usedCount: currentHydrogenUsed,
      dailyLimit: userLimit
    });
    // Smart router: simple → flash-lite, complex → strong model.
    const routeDecision = autoRoute
      ? classifyQuery({
          text: trimmed,
          attachmentsCount: outgoingAttachments.length,
          deepThinking: Boolean(settings.deepThinking),
          specialMode: Boolean(settings.websiteBuilder || youtubeVideoUrl || settings.smartCode || settings.bugFixer)
        })
      : null;
    const turnTier = routeDecision ? routeDecision.tier : activeModelTier;
    const useFallbackMode = turnTier === FAST_MODEL_TIER || hydrogenExhausted;

    const userText = trimmed || '📎';
    const now = Date.now();
    const userMessage = {
      id: createId('msg'),
      role: 'user',
      content: userText,
      createdAt: now,
      attachments: messageAttachments
    };

    const ownerUid = currentUser?.uid || '';
    if (!ownerUid) {
      return { error: t.authRequiredToSend };
    }
    let targetChatId = existingChatIdOverride || activeChatIdRef.current;
    const currentChatObj = targetChatId ? chatsRef.current.find((c) => c.id === targetChatId) : null;
    let existingMessages = (currentChatObj?.messages || []).filter((m) => !m.isError);
    let chatAfterUserMsg = null;

    if (!skipAppendUserMessage) {
      if (!targetChatId || !currentChatObj) {
        targetChatId = createId('chat');
        activeChatIdRef.current = targetChatId;
        const title = userText.slice(0, 48) || t.defaultChatTitle;
        const newChat = {
          id: targetChatId,
          title,
          createdAt: now,
          updatedAt: now,
          messages: [userMessage]
        };
        chatAfterUserMsg = newChat;
        setChats((prev) => [newChat, ...prev]);
        setActiveChatId(targetChatId);
        existingMessages = [];
      } else {
        chatAfterUserMsg = {
          ...currentChatObj,
          updatedAt: now,
          title: currentChatObj.messages.length === 0 ? userText.slice(0, 48) : currentChatObj.title,
          messages: [...currentChatObj.messages.filter((m) => !m.isError), userMessage]
        };
        setChats((prev) =>
          prev.map((chat) =>
            chat.id === targetChatId
              ? {
                  ...chat,
                  updatedAt: now,
                  title: chat.messages.length === 0 ? userText.slice(0, 48) : chat.title,
                  messages: [...chat.messages.filter((m) => !m.isError), userMessage]
                }
              : chat
          )
        );
      }

      if (chatAfterUserMsg) {
        syncChatToCloud(ownerUid, chatAfterUserMsg);
      }
    } else if (existingMessages.length > 0 && existingMessages[existingMessages.length - 1]?.role === 'user') {
      existingMessages = existingMessages.slice(0, -1);
    }

    setIsSending(true);
    try {
      const historyPayload = buildChatHistoryPayload([...existingMessages, userMessage], 10);
      if (historyPayload.length === 0) {
        return { replyText: '' };
      }

      if (hydrogenExhausted && activeModelTier !== FAST_MODEL_TIER) {
        updateSetting('selectedModel', FAST_MODEL_TIER);
      }

      const turnUrls = extractUrlsFromText(trimmed);
      const hasNonYouTubeUrl = turnUrls.some((url) => !detectYouTubeLinkInText(url).valid);
      const resolvedYouTubeVideoUrl = youtubeVideoUrl
        || (!hasNonYouTubeUrl ? findActiveYouTubeUrlInMessages(existingMessages) : '');

      // Automatic Google Maps & Places resolution inside chat when user asks about location/places
      let inlineMapData = null;
      let mapsGroundingNote = '';
      const isWebsiteBuilderTurn = Boolean(settings.websiteBuilder && !resolvedYouTubeVideoUrl);
      const mapsIntent = (resolvedYouTubeVideoUrl || isWebsiteBuilderTurn)
        ? { isMapsQuery: false }
        : detectLocationOrPlaceIntent(trimmed);
      if (mapsIntent.isMapsQuery) {
        let userLocation = null;
        let locationDenied = false;

        if (mapsIntent.needsGeolocation && typeof navigator !== 'undefined' && navigator.geolocation) {
          try {
            userLocation = await new Promise((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  const coords = toLatLngLiteral({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude
                  });
                  if (coords) resolve(coords);
                  else reject(new Error('Invalid location coordinates'));
                },
                (geoErr) => reject(geoErr),
                { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
              );
            });
          } catch {
            locationDenied = true;
          }
        }

        const libs = await ensureMapsLibraries();
        const placesLib = libs?.placesLib || null;
        const routesLib = libs?.routesLib || null;
        let foundPlaces = [];
        let routeMetrics = null;

        if (placesLib?.Place) {
          try {
            if (mapsIntent.intentType === 'current_location' && userLocation && typeof placesLib.Place.searchNearby === 'function') {
              const nearbyRes = await placesLib.Place.searchNearby({
                locationRestriction: { center: userLocation, radius: 400 },
                maxResultCount: 3,
                fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
                language: langMeta.code
              });
              foundPlaces = (Array.isArray(nearbyRes?.places) ? nearbyRes.places : [])
                .map(normalizeGooglePlace)
                .filter(Boolean);
            } else if (mapsIntent.searchQuery && typeof placesLib.Place.searchByText === 'function') {
              const textReq = {
                textQuery: mapsIntent.searchQuery,
                fields: [
                  'id',
                  'displayName',
                  'formattedAddress',
                  'location',
                  'viewport',
                  'rating',
                  'userRatingCount',
                  'googleMapsURI'
                ],
                maxResultCount: 5,
                language: langMeta.code
              };
              if (userLocation) {
                textReq.locationBias = { center: userLocation, radius: 15000 };
              }
              const textRes = await placesLib.Place.searchByText(textReq);
              foundPlaces = (Array.isArray(textRes?.places) ? textRes.places : [])
                .map(normalizeGooglePlace)
                .filter(Boolean);
            }

            if (
              mapsIntent.wantsDirections
              && userLocation
              && foundPlaces[0]?.position
              && routesLib?.Route?.computeRoutes
            ) {
              const routeRes = await routesLib.Route.computeRoutes({
                origin: userLocation,
                destination: foundPlaces[0].position,
                travelMode: 'DRIVING',
                fields: ['distanceMeters', 'durationMillis']
              });
              const primaryRoute = routeRes?.routes?.[0];
              if (primaryRoute) {
                routeMetrics = formatRouteMetrics(
                  primaryRoute.distanceMeters,
                  primaryRoute.durationMillis,
                  langMeta.code
                );
              }
            }
          } catch (mapsErr) {
            if (isMapsQuotaError(mapsErr)) {
              window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            }
          }
        }

        if (userLocation || foundPlaces.length > 0) {
          inlineMapData = {
            query: mapsIntent.searchQuery,
            intentType: mapsIntent.intentType,
            center: foundPlaces[0]?.position || userLocation || DEFAULT_MAP_CENTER,
            userLocation,
            places: foundPlaces,
            routeMetrics
          };
        }

        mapsGroundingNote = buildMapsGroundingPromptContext({
          intent: mapsIntent,
          userLocation,
          places: foundPlaces,
          routeMetrics,
          locationDenied,
          langCode: langMeta.code
        });
      }

      const baseSystemText = extraSystemInstruction || settings.systemInstruction.trim();
      const systemText = [baseSystemText, mapsGroundingNote].filter(Boolean).join('\n\n');
      const existingWebsiteProject = isWebsiteBuilderTurn
        ? findLatestWebsiteProjectInMessages(existingMessages)
        : null;

      const detectedTurnLang = responseLangCode
        || detectSpokenTextLanguage(trimmed, langMeta.code)
        || langMeta.code;

      const connectedPlatforms = formatConnectedPlatformsSummary(connectedConnectorIds, liveConnectorsState);

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyPayload,
          attachments: outgoingAttachments.length ? outgoingAttachments : undefined,
          systemInstruction: systemText || undefined,
          langCode: detectedTurnLang,
          hasMapsContext: Boolean(mapsGroundingNote),
          mapsIntentType: mapsIntent.intentType || undefined,
          selectedModel: useFallbackMode ? FAST_MODEL_TIER : turnTier,
          feature: settings.deepThinking || (!useFallbackMode && turnTier === SUPER_MODEL_TIER) ? 'deep' : 'chat',
          model: useFallbackMode ? GEMINI_FALLBACK_LITE_MODEL_ID : GEMINI_HYDROGEN_MODEL_ID,
          useFallbackOnly: useFallbackMode,
          plusPlusUsedCount: currentHydrogenUsed,
          hasUpgradedPlan: userLimit > DAILY_HYDROGEN_LIMIT,
          deepThinking: settings.deepThinking,
          selfReview: Boolean(selfReviewEnabled && routeDecision?.complex && !isWebsiteBuilderTurn && !resolvedYouTubeVideoUrl),
          smartCode: Boolean(settings.smartCode),
          bugFixer: Boolean(settings.bugFixer),
          ...(connectedPlatforms.length ? { connectedPlatforms } : {}),
          ...(isWebsiteBuilderTurn ? { websiteBuilder: true } : {}),
          ...(isWebsiteBuilderTurn && existingWebsiteProject?.files?.length
            ? { existingWebsiteFiles: existingWebsiteProject.files }
            : {}),
          ...(resolvedYouTubeVideoUrl ? { youtubeVideoUrl: resolvedYouTubeVideoUrl } : {}),
          ...(resolvedYouTubeVideoUrl && requestedYoutubeSummaryMode
            ? { youtubeSummaryMode: requestedYoutubeSummaryMode }
            : {})
        })
      });

      const rawText = await response.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      const readableRaw = rawText
        ? rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260)
        : '';

      if (!response.ok || data?.ok === false) {
        if (data?.quotaMeta && typeof data.quotaMeta === 'object') {
          setDailyQuota((prev) => {
            const base = prev || loadDailyQuotaState();
            const next = applyMessageSendQuota(base, {
              ...data.quotaMeta,
              succeeded: false
            }, Date.now());
            saveDailyQuotaState(next);
            return next;
          });
        }
        const guardError = formatApiGuardError(
          response.status,
          data,
          response.headers.get('Retry-After'),
          t,
          langMeta.code
        );
        if (guardError) {
          throw new Error(guardError);
        }
        const serverErr = data?.error || data?.message || readableRaw;
        if (isQuotaExhaustedResponse(response.status, data, serverErr)) {
          setGlobalCapacityExhausted(true);
          throw new Error(t.globalQuotaExhaustedMessage);
        }
        throw new Error(serverErr || t.genericError);
      }

      const replyText = typeof data?.reply === 'string'
        ? data.reply.trim()
        : (typeof data?.text === 'string' ? data.text.trim() : '');
      if (!replyText) {
        throw new Error(data?.error || data?.message || t.genericError);
      }

      const usedFallback = Boolean(data?.usedFallback || data?.fallbackToPlus);
      const primaryExhausted = Boolean(data?.primaryCapacityExhausted);
      const usedPlusPlus = data?.model === GEMINI_HYDROGEN_MODEL_ID
        || (!data?.model && data?.usedTier === SUPER_MODEL_TIER);
      const resolvedModelId = data?.model || (usedPlusPlus ? GEMINI_HYDROGEN_MODEL_ID : GEMINI_FALLBACK_LITE_MODEL_ID);
      const consumedChars = calculateExchangeCharCount(trimmed, replyText);
      setGlobalCapacityExhausted(primaryExhausted || (useFallbackMode && globalCapacityExhausted));

      if (usedPlusPlus) {
        const plusPlusMeta = data?.quotaMeta && typeof data.quotaMeta === 'object'
          ? {
              ...data.quotaMeta,
              reachedModel: true,
              succeeded: true,
              charsCount: consumedChars
            }
          : {
              reachedModel: true,
              succeeded: true,
              charsCount: consumedChars
            };
        setDailyQuota((prev) => {
          const base = prev || loadDailyQuotaState(undefined, QUOTA_STORAGE_KEY);
          const next = applyMessageSendQuota(base, plusPlusMeta, Date.now());
          saveDailyQuotaState(next, undefined, QUOTA_STORAGE_KEY);
          return next;
        });
      } else {
        if (data?.quotaMeta && typeof data.quotaMeta === 'object' && !useFallbackMode) {
          setDailyQuota((prev) => {
            const base = prev || loadDailyQuotaState(undefined, QUOTA_STORAGE_KEY);
            const next = applyMessageSendQuota(base, {
              ...data.quotaMeta,
              reachedModel: true,
              succeeded: false
            }, Date.now());
            saveDailyQuotaState(next, undefined, QUOTA_STORAGE_KEY);
            return next;
          });
        }
        const plusMeta = data?.plusQuotaMeta && typeof data.plusQuotaMeta === 'object'
          ? {
              ...data.plusQuotaMeta,
              quotaPerKey: data.plusQuotaMeta.quotaPerKey || PLUS_QUOTA_PER_KEY,
              reachedModel: true,
              succeeded: true,
              charsCount: consumedChars
            }
          : {
              quotaPerKey: PLUS_QUOTA_PER_KEY,
              reachedModel: true,
              succeeded: true,
              charsCount: consumedChars
            };
        setPlusDailyQuota((prev) => {
          const base = prev || loadDailyQuotaState(undefined, PLUS_QUOTA_STORAGE_KEY);
          const next = applyMessageSendQuota(base, plusMeta, Date.now());
          saveDailyQuotaState(next, undefined, PLUS_QUOTA_STORAGE_KEY);
          return next;
        });
      }

      if (currentUser?.uid) {
        recordModelUsageInFirestore(usedPlusPlus ? SUPER_MODEL_TIER : FAST_MODEL_TIER, consumedChars)
          .then((updatedQuotaDoc) => {
            if (updatedQuotaDoc && userIsAdmin) {
              setAdminQuotaAnalytics(updatedQuotaDoc);
            }
          })
          .catch((quotaSyncErr) => {
            console.error('Failed syncing model usage counter to Firestore:', quotaSyncErr);
          });
      }

      const canDeductHydrogenAttempt = shouldDeductCreditForReply({ usedFallback }) && shouldDeductHydrogenAttempt({
        responseOk: response.ok,
        ok: data?.ok,
        status: response.status,
        replyText,
        usedFallback,
        usedModel: resolvedModelId
      });

      if (canDeductHydrogenAttempt) {
        if (currentUser?.uid && userProfile) {
          const nextUsed = currentHydrogenUsed + 1;
          const nextRemaining = Math.max(0, userLimit - nextUsed);
          setUserProfile((prevProfile) => (prevProfile ? {
            ...prevProfile,
            hydrogenUsedCount: nextUsed,
            hydrogenQuotaDate: todayKey,
            remainingCredits: nextRemaining,
            totalUsed: Math.max(0, Math.floor(Number(prevProfile.totalUsed) || 0)) + 1
          } : prevProfile));
          setCredits((prev) => {
            const next = {
              ...normalizeCreditsState(prev, todayKey, Date.now(), userLimit),
              remaining: nextRemaining,
              dailyLimit: userLimit,
              lastResetDate: todayKey,
              totalUsed: (Number(prev.totalUsed) || 0) + 1
            };
            saveCreditsState(next, getUserCreditsStorageKey(currentUser.uid));
            return next;
          });
          if (nextUsed >= userLimit && activeModelTier !== FAST_MODEL_TIER) {
            updateSetting('selectedModel', FAST_MODEL_TIER);
          }
          consumeUserCreditInFirestore(currentUser.uid, userProfile)
            .then((committedFields) => {
              if (committedFields) {
                setUserProfile((prevProfile) => (prevProfile ? { ...prevProfile, ...committedFields } : prevProfile));
              }
            })
            .catch((consumeErr) => {
              console.error('Failed syncing consumed message credit:', consumeErr);
            });
        } else {
          const nextGuestUsed = incrementHydrogenUsedToday();
          setCredits((prev) => {
            const limit = clampDailyLimit(prev.dailyLimit);
            const next = reconcileCreditsWithHydrogenQuota(
              consumeOneCredit(prev, getLocalDateKey(), Date.now(), limit),
              limit
            );
            saveCreditsState(next, getUserCreditsStorageKey(''));
            return next;
          });
          if (nextGuestUsed >= userLimit && activeModelTier !== FAST_MODEL_TIER) {
            updateSetting('selectedModel', FAST_MODEL_TIER);
          }
        }
      }

      const safeSources = sanitizeClientSources(data?.sources);
      const safeMapMeta = inlineMapData ? sanitizeMapMetaForStorage(inlineMapData) : null;
      const assistantMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: replyText,
        ...(data?.websiteProject ? { websiteProject: data.websiteProject } : {}),
        ...(safeSources.length > 0 ? { sources: safeSources } : {}),
        ...(inlineMapData ? { mapData: inlineMapData } : {}),
        ...(safeMapMeta ? { mapMeta: safeMapMeta } : {}),
        createdAt: Date.now()
      };

      setChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== targetChatId) return chat;
          const updated = {
            ...chat,
            updatedAt: Date.now(),
            messages: [...chat.messages, assistantMessage]
          };
          if (activeScopeRef.current === getUserChatScopeKey(ownerUid)) {
            syncChatToCloud(ownerUid, updated);
          }
          return updated;
        })
      );

      return { replyText };
    } catch (err) {
      const rawMsg = err instanceof Error && err.message ? err.message : t.genericError;
      const quotaExhausted = isQuotaExhaustedResponse(0, null, rawMsg);
      const displayMsg = quotaExhausted ? t.globalQuotaExhaustedMessage : rawMsg;
      if (quotaExhausted) {
        setGlobalCapacityExhausted(true);
      }
      setError(displayMsg);
      if (targetChatId) {
        const errorBubble = {
          id: createId('msg'),
          role: 'assistant',
          content: displayMsg,
          isError: true,
          retryPayload: {
            promptText: trimmed,
            outgoingAttachments,
            messageAttachments,
            extraSystemInstruction,
            youtubeVideoUrl,
            youtubeSummaryMode: requestedYoutubeSummaryMode
          },
          createdAt: Date.now()
        };
        setChats((prev) =>
          prev.map((chat) =>
            chat.id === targetChatId
              ? { ...chat, messages: [...chat.messages.filter((m) => !m.isError), errorBubble] }
              : chat
          )
        );
      }
      return { error: displayMsg };
    } finally {
      setIsSending(false);
    }
  }

  function handleStopAgentTask() {
    const activeRun = agentAbortRef.current;
    if (!activeRun) return;
    agentAbortRef.current = null;
    try {
      activeRun.controller.abort();
    } catch {
      // Ignore abort failures.
    }
    updateMessageInChat(
      activeRun.chatId,
      activeRun.messageId,
      (m) => ({
        ...m,
        agentTask: m.agentTask
          ? {
              ...m.agentTask,
              status: 'stopped',
              steps: (Array.isArray(m.agentTask.steps) ? m.agentTask.steps : []).map((step) => (
                step.status === 'running'
                  ? { ...step, status: 'stopped', resultSummary: step.resultSummary || t.agentStopped }
                  : step
              ))
            }
          : m.agentTask
      }),
      { syncCloud: true }
    );
    setIsSending(false);
  }

  function handleApprovePhoneControl(chatId, messageId) {
    if (!chatId || !messageId) return;
    const timerKey = `${chatId}:${messageId}`;
    if (phoneSimTimersRef.current.has(timerKey)) {
      window.clearTimeout(phoneSimTimersRef.current.get(timerKey));
      phoneSimTimersRef.current.delete(timerKey);
    }
    updateMessageInChat(
      chatId,
      messageId,
      (m) => (m.phoneControlTask
        ? { ...m, phoneControlTask: applyPhoneControlTaskTransition(m.phoneControlTask, 'approve', langMeta.code) }
        : m),
      { syncCloud: false }
    );
    const timerId = window.setTimeout(() => {
      phoneSimTimersRef.current.delete(timerKey);
      updateMessageInChat(
        chatId,
        messageId,
        (m) => (m.phoneControlTask
          ? {
              ...m,
              phoneControlTask: applyPhoneControlTaskTransition(
                m.phoneControlTask,
                'simulation_complete',
                langMeta.code
              )
            }
          : m),
        { syncCloud: true }
      );
    }, 650);
    phoneSimTimersRef.current.set(timerKey, timerId);
  }

  function handleCancelPhoneControl(chatId, messageId) {
    if (!chatId || !messageId) return;
    const timerKey = `${chatId}:${messageId}`;
    if (phoneSimTimersRef.current.has(timerKey)) {
      window.clearTimeout(phoneSimTimersRef.current.get(timerKey));
      phoneSimTimersRef.current.delete(timerKey);
    }
    updateMessageInChat(
      chatId,
      messageId,
      (m) => (m.phoneControlTask
        ? { ...m, phoneControlTask: applyPhoneControlTaskTransition(m.phoneControlTask, 'cancel', langMeta.code) }
        : m),
      { syncCloud: true }
    );
  }

  async function executePhoneControlTurn({ promptText, messageAttachments = [] }) {
    if (userIsBannedRef.current) {
      return { error: t.bannedScreenTitle };
    }
    const trimmed = typeof promptText === 'string' ? promptText.trim() : '';
    if (!trimmed) return { error: t.genericError };

    const ownerUid = currentUser?.uid || '';
    if (!ownerUid) {
      return { error: t.authRequiredToSend };
    }

    const nowMs = Date.now();
    const todayKey = getLocalCalendarDateString(new Date(nowMs));
    const userLimit = clampDailyLimit(userProfile?.dailyLimit || credits.dailyLimit);
    let currentHydrogenUsed = getHydrogenUsedToday(new Date(nowMs));
    if (userProfile) {
      const pq = getProfileHydrogenQuotaState(userProfile, todayKey, userLimit);
      currentHydrogenUsed = pq.used;
    }
    const hydrogenExhausted = hasExhaustedDailyHydrogenAttempts({
      usedCount: currentHydrogenUsed,
      dailyLimit: userLimit
    });
    const useFallbackMode = activeModelTier === FAST_MODEL_TIER || hydrogenExhausted;

    const now = Date.now();
    const userMessage = {
      id: createId('msg'),
      role: 'user',
      content: trimmed,
      createdAt: now,
      attachments: messageAttachments
    };
    const pcMessageId = createId('msg');
    const initialPcMessage = {
      id: pcMessageId,
      role: 'assistant',
      content: langMeta.code === 'ar'
        ? 'جاري تحليل أمر الهاتف وتجهيز بطاقة التأكيد...'
        : 'Analyzing phone command and preparing confirmation card...',
      createdAt: now + 1
    };

    let targetChatId = activeChatIdRef.current;
    const currentChatObj = targetChatId ? chatsRef.current.find((c) => c.id === targetChatId) : null;
    const existingMessages = (currentChatObj?.messages || []).filter((m) => !m.isError);
    let chatAfterInit = null;

    if (!targetChatId || !currentChatObj) {
      targetChatId = createId('chat');
      activeChatIdRef.current = targetChatId;
      const newChat = {
        id: targetChatId,
        title: trimmed.slice(0, 48) || t.defaultChatTitle,
        createdAt: now,
        updatedAt: now,
        messages: [userMessage, initialPcMessage]
      };
      chatAfterInit = newChat;
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(targetChatId);
    } else {
      chatAfterInit = {
        ...currentChatObj,
        updatedAt: now,
        title: currentChatObj.messages.length === 0 ? trimmed.slice(0, 48) : currentChatObj.title,
        messages: [...existingMessages, userMessage, initialPcMessage]
      };
      setChats((prev) =>
        prev.map((chat) => (chat.id === targetChatId ? chatAfterInit : chat))
      );
    }

    if (chatAfterInit) {
      syncChatToCloud(ownerUid, chatAfterInit);
    }

    const controller = new AbortController();
    phoneControlAbortRef.current = { controller, chatId: targetChatId, messageId: pcMessageId };
    setIsSending(true);

    try {
      const historyPayload = buildChatHistoryPayload([...existingMessages, userMessage], 6);
      const response = await fetch('/api/phone-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: trimmed,
          messages: historyPayload,
          langCode: detectSpokenTextLanguage(trimmed, langMeta.code) || langMeta.code,
          useFallbackOnly: useFallbackMode
        })
      });

      const rawText = await response.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!response.ok || !data?.ok) {
        const guardError = formatApiGuardError(
          response.status,
          data,
          response.headers.get('Retry-After'),
          t,
          langMeta.code
        );
        if (guardError) {
          throw new Error(guardError);
        }
        const serverErr = data?.error || data?.message || t.genericError;
        if (isQuotaExhaustedResponse(response.status, data, serverErr)) {
          setGlobalCapacityExhausted(true);
          throw new Error(t.globalQuotaExhaustedMessage);
        }
        throw new Error(serverErr);
      }

      const commands = Array.isArray(data.commands) ? data.commands : [];
      const replyText = typeof data.reply === 'string' && data.reply.trim()
        ? data.reply.trim()
        : '';

      updateMessageInChat(
        targetChatId,
        pcMessageId,
        (m) => ({
          ...m,
          content: replyText,
          phoneControlTask: commands.length > 0
            ? {
                goal: trimmed,
                status: 'pending_confirmation',
                commands
              }
            : null
        }),
        { syncCloud: true }
      );
      scrollToBottom();
      return { replyText };
    } catch (err) {
      const isAbort = err && (err.name === 'AbortError' || String(err).toLowerCase().includes('abort'));
      if (isAbort) {
        updateMessageInChat(
          targetChatId,
          pcMessageId,
          (m) => ({
            ...m,
            content: t.phoneControlEmergencyNotice
          }),
          { syncCloud: true }
        );
        return { stopped: true };
      }
      const friendlyMsg = err instanceof Error && err.message ? err.message : t.genericError;
      updateMessageInChat(
        targetChatId,
        pcMessageId,
        (m) => ({
          ...m,
          isError: true,
          content: friendlyMsg
        }),
        { syncCloud: false }
      );
      setError(friendlyMsg);
      return { error: friendlyMsg };
    } finally {
      if (phoneControlAbortRef.current?.controller === controller) {
        phoneControlAbortRef.current = null;
      }
      setIsSending(false);
    }
  }

  async function executeAgentTurn({ promptText, messageAttachments = [] }) {
    if (userIsBannedRef.current) {
      return { error: t.bannedScreenTitle };
    }
    const trimmed = typeof promptText === 'string' ? promptText.trim() : '';
    if (!trimmed) return { error: t.genericError };

    const nowMs = Date.now();
    const todayKey = getLocalCalendarDateString(new Date(nowMs));
    const userLimit = clampDailyLimit(userProfile?.dailyLimit || credits.dailyLimit);
    let currentHydrogenUsed = getHydrogenUsedToday(new Date(nowMs));
    let currentCredits;
    if (currentUser?.uid && userProfile) {
      const pq = getProfileHydrogenQuotaState(userProfile, todayKey, userLimit);
      currentHydrogenUsed = pq.used;
      currentCredits = {
        ...normalizeCreditsState(credits, todayKey, nowMs, userLimit),
        remaining: pq.remaining,
        dailyLimit: pq.limit,
        lastResetDate: todayKey
      };
    } else {
      currentCredits = reconcileCreditsWithHydrogenQuota(
        normalizeCreditsState(credits, todayKey, nowMs, userLimit),
        userLimit
      );
    }
    if (
      currentCredits.remaining !== credits.remaining
      || currentCredits.lastResetDate !== credits.lastResetDate
      || currentCredits.cycleStartedAt !== credits.cycleStartedAt
    ) {
      setCredits(currentCredits);
    }

    const hydrogenExhausted = hasExhaustedDailyHydrogenAttempts({
      usedCount: currentHydrogenUsed,
      dailyLimit: userLimit
    });
    const useFallbackMode = activeModelTier === FAST_MODEL_TIER || hydrogenExhausted;

    const now = Date.now();
    const userMessage = {
      id: createId('msg'),
      role: 'user',
      content: trimmed,
      createdAt: now,
      attachments: messageAttachments
    };
    const agentMessageId = createId('msg');
    const initialAgentMessage = {
      id: agentMessageId,
      role: 'assistant',
      content: '',
      agentTask: {
        goal: trimmed,
        status: 'running',
        maxSteps: AGENT_MAX_STEPS,
        steps: [],
        files: [],
        plan: [],
        phase: 'planning'
      },
      createdAt: now + 1
    };

    const ownerUid = currentUser?.uid || '';
    if (!ownerUid) {
      return { error: t.authRequiredToSend };
    }
    let targetChatId = activeChatIdRef.current;
    const currentChatObj = targetChatId ? chatsRef.current.find((c) => c.id === targetChatId) : null;
    const existingMessages = currentChatObj?.messages || [];
    let chatAfterInit = null;

    if (!targetChatId || !currentChatObj) {
      targetChatId = createId('chat');
      activeChatIdRef.current = targetChatId;
      const newChat = {
        id: targetChatId,
        title: trimmed.slice(0, 48) || t.defaultChatTitle,
        createdAt: now,
        updatedAt: now,
        messages: [userMessage, initialAgentMessage]
      };
      chatAfterInit = newChat;
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(targetChatId);
    } else {
      chatAfterInit = {
        ...currentChatObj,
        updatedAt: now,
        title: currentChatObj.messages.length === 0 ? trimmed.slice(0, 48) : currentChatObj.title,
        messages: [...currentChatObj.messages, userMessage, initialAgentMessage]
      };
      setChats((prev) =>
        prev.map((chat) => (chat.id === targetChatId ? chatAfterInit : chat))
      );
    }

    if (chatAfterInit) {
      syncChatToCloud(ownerUid, chatAfterInit);
    }

    const controller = new AbortController();
    agentAbortRef.current = { controller, chatId: targetChatId, messageId: agentMessageId };
    setIsSending(true);

    try {
      const historyPayload = buildChatHistoryPayload([...existingMessages, userMessage], 6);
      if (hydrogenExhausted && activeModelTier !== FAST_MODEL_TIER) {
        updateSetting('selectedModel', FAST_MODEL_TIER);
      }

      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          goal: trimmed,
          messages: historyPayload,
          systemInstruction: settings.systemInstruction.trim() || undefined,
          langCode: detectSpokenTextLanguage(trimmed, langMeta.code) || langMeta.code,
          selectedModel: useFallbackMode ? FAST_MODEL_TIER : activeModelTier,
          model: useFallbackMode ? GEMINI_FALLBACK_LITE_MODEL_ID : GEMINI_HYDROGEN_MODEL_ID,
          useFallbackOnly: useFallbackMode,
          plusPlusUsedCount: currentHydrogenUsed,
          hasUpgradedPlan: userLimit > DAILY_HYDROGEN_LIMIT,
          deepThinking: settings.deepThinking,
          selfReview: selfReviewEnabled,
          maxSteps: AGENT_MAX_STEPS
        })
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        const rawText = await response.text();
        let data = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          data = {};
        }
        const guardError = formatApiGuardError(
          response.status,
          data,
          response.headers.get('Retry-After'),
          t,
          langMeta.code
        );
        if (guardError) {
          throw new Error(guardError);
        }
        const serverErr = data?.error || data?.message || t.genericError;
        if (isQuotaExhaustedResponse(response.status, data, serverErr)) {
          setGlobalCapacityExhausted(true);
          throw new Error(t.globalQuotaExhaustedMessage);
        }
        throw new Error(serverErr);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalPayload = null;
      let streamErrorPayload = null;

      const applyStepUpdate = (incomingStep, incomingFile = null) => {
        if (!incomingStep || typeof incomingStep !== 'object') return;
        updateMessageInChat(targetChatId, agentMessageId, (m) => {
          const prevTask = m.agentTask || {
            goal: trimmed,
            status: 'running',
            maxSteps: AGENT_MAX_STEPS,
            steps: [],
            files: []
          };
          const prevSteps = Array.isArray(prevTask.steps) ? prevTask.steps : [];
          const existingIdx = prevSteps.findIndex((s) => s.stepNumber === incomingStep.stepNumber);
          const nextSteps = existingIdx >= 0
            ? prevSteps.map((s, idx) => (idx === existingIdx ? incomingStep : s))
            : [...prevSteps, incomingStep].sort((a, b) => a.stepNumber - b.stepNumber);

          let nextFiles = Array.isArray(prevTask.files) ? prevTask.files : [];
          if (incomingFile && typeof incomingFile === 'object') {
            const existsFile = nextFiles.some((f) => (
              (f.id && incomingFile.id && f.id === incomingFile.id)
              || f.filename === incomingFile.filename
            ));
            nextFiles = existsFile
              ? nextFiles.map((f) => (
                ((f.id && incomingFile.id && f.id === incomingFile.id) || f.filename === incomingFile.filename)
                  ? incomingFile
                  : f
              ))
              : [...nextFiles, incomingFile];
          }

          return {
            ...m,
            agentTask: {
              ...prevTask,
              status: 'running',
              phase: 'executing',
              steps: nextSteps,
              files: nextFiles
            }
          };
        });
      };

      const applyTaskPatch = (patch) => {
        updateMessageInChat(targetChatId, agentMessageId, (m) => ({
          ...m,
          agentTask: { ...(m.agentTask || {}), ...patch }
        }));
      };

      const processEventChunk = (rawBlock) => {
        const lines = rawBlock.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          let evt;
          try {
            evt = JSON.parse(jsonStr);
          } catch {
            continue;
          }
          if (evt.type === 'plan_start') {
            applyTaskPatch({ phase: 'planning' });
          } else if (evt.type === 'plan') {
            applyTaskPatch({ plan: Array.isArray(evt.plan) ? evt.plan.slice(0, AGENT_MAX_STEPS) : [], phase: 'executing' });
            scrollToBottom();
          } else if (evt.type === 'review_start') {
            applyTaskPatch({ phase: 'reviewing' });
          } else if (evt.type === 'review') {
            applyTaskPatch({ review: { reviewed: Boolean(evt.reviewed), revised: Boolean(evt.revised) } });
          } else if (evt.type === 'step_start') {
            applyStepUpdate(evt.step);
            scrollToBottom();
          } else if (evt.type === 'step_result') {
            applyStepUpdate(evt.step, evt.file || null);
            scrollToBottom();
          } else if (evt.type === 'final_report') {
            finalPayload = evt;
          } else if (evt.type === 'error') {
            streamErrorPayload = evt;
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          const block = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          if (block.trim()) {
            processEventChunk(block);
          }
          sepIdx = buffer.indexOf('\n\n');
        }
      }
      const trailing = (buffer + decoder.decode()).replace(/\r\n/g, '\n').trim();
      if (trailing) {
        processEventChunk(trailing);
      }

      if (streamErrorPayload) {
        if (streamErrorPayload.errorCode === 'USER_KEY_INVALID') {
          throw new Error(streamErrorPayload.error || t.genericError);
        }
        if (isQuotaExhaustedResponse(streamErrorPayload.status || 0, streamErrorPayload, streamErrorPayload.error)) {
          setGlobalCapacityExhausted(true);
          throw new Error(t.globalQuotaExhaustedMessage);
        }
        throw new Error(streamErrorPayload.error || t.genericError);
      }

      if (controller.signal.aborted) {
        return { stopped: true };
      }

      const reportText = typeof finalPayload?.report === 'string' && finalPayload.report.trim()
        ? finalPayload.report.trim()
        : '';
      if (!finalPayload || !reportText) {
        throw new Error(t.genericError);
      }

      updateMessageInChat(
        targetChatId,
        agentMessageId,
        (m) => ({
          ...m,
          content: reportText,
          agentTask: {
            goal: trimmed,
            status: 'completed',
            phase: 'done',
            maxSteps: AGENT_MAX_STEPS,
            plan: Array.isArray(finalPayload.plan) ? finalPayload.plan : (m.agentTask?.plan || []),
            ...(finalPayload.review ? { review: finalPayload.review } : {}),
            steps: Array.isArray(finalPayload.steps)
              ? finalPayload.steps
              : (m.agentTask?.steps || []),
            files: Array.isArray(finalPayload.files)
              ? finalPayload.files
              : (m.agentTask?.files || [])
          }
        }),
        { syncCloud: true }
      );

      const usedFallback = Boolean(finalPayload.usedFallback);
      const primaryExhausted = Boolean(finalPayload.primaryCapacityExhausted);
      const usedPlusPlus = finalPayload.model === GEMINI_HYDROGEN_MODEL_ID
        || (!finalPayload.model && finalPayload.usedTier === SUPER_MODEL_TIER);
      const resolvedModelId = finalPayload.model || (usedPlusPlus ? GEMINI_HYDROGEN_MODEL_ID : GEMINI_FALLBACK_LITE_MODEL_ID);
      const consumedChars = calculateExchangeCharCount(trimmed, reportText);
      setGlobalCapacityExhausted(primaryExhausted || (useFallbackMode && globalCapacityExhausted));

      if (usedPlusPlus && finalPayload.quotaMeta) {
        setDailyQuota((prev) => {
          const base = prev || loadDailyQuotaState(undefined, QUOTA_STORAGE_KEY);
          const next = applyMessageSendQuota(base, {
            ...finalPayload.quotaMeta,
            reachedModel: true,
            succeeded: true,
            charsCount: consumedChars
          }, Date.now());
          saveDailyQuotaState(next, undefined, QUOTA_STORAGE_KEY);
          return next;
        });
      } else if (finalPayload.plusQuotaMeta) {
        setPlusDailyQuota((prev) => {
          const base = prev || loadDailyQuotaState(undefined, PLUS_QUOTA_STORAGE_KEY);
          const next = applyMessageSendQuota(base, {
            ...finalPayload.plusQuotaMeta,
            quotaPerKey: finalPayload.plusQuotaMeta.quotaPerKey || PLUS_QUOTA_PER_KEY,
            reachedModel: true,
            succeeded: true,
            charsCount: consumedChars
          }, Date.now());
          saveDailyQuotaState(next, undefined, PLUS_QUOTA_STORAGE_KEY);
          return next;
        });
      }

      if (currentUser?.uid) {
        recordModelUsageInFirestore(usedPlusPlus ? SUPER_MODEL_TIER : FAST_MODEL_TIER, consumedChars)
          .then((updatedQuotaDoc) => {
            if (updatedQuotaDoc && userIsAdmin) {
              setAdminQuotaAnalytics(updatedQuotaDoc);
            }
          })
          .catch((quotaSyncErr) => {
            console.error('Failed syncing agent model usage counter:', quotaSyncErr);
          });
      }

      const canDeductHydrogenAttempt = shouldDeductCreditForReply({ usedFallback }) && shouldDeductHydrogenAttempt({
        responseOk: true,
        ok: true,
        status: 200,
        replyText: reportText,
        usedFallback,
        usedModel: resolvedModelId
      });

      if (canDeductHydrogenAttempt) {
        if (currentUser?.uid && userProfile) {
          const nextUsed = currentHydrogenUsed + 1;
          const nextRemaining = Math.max(0, userLimit - nextUsed);
          setUserProfile((prevProfile) => (prevProfile ? {
            ...prevProfile,
            hydrogenUsedCount: nextUsed,
            hydrogenQuotaDate: todayKey,
            remainingCredits: nextRemaining,
            totalUsed: Math.max(0, Math.floor(Number(prevProfile.totalUsed) || 0)) + 1
          } : prevProfile));
          setCredits((prev) => {
            const next = {
              ...normalizeCreditsState(prev, todayKey, Date.now(), userLimit),
              remaining: nextRemaining,
              dailyLimit: userLimit,
              lastResetDate: todayKey,
              totalUsed: (Number(prev.totalUsed) || 0) + 1
            };
            saveCreditsState(next, getUserCreditsStorageKey(currentUser.uid));
            return next;
          });
          if (nextUsed >= userLimit && activeModelTier !== FAST_MODEL_TIER) {
            updateSetting('selectedModel', FAST_MODEL_TIER);
          }
          consumeUserCreditInFirestore(currentUser.uid, userProfile)
            .then((committedFields) => {
              if (committedFields) {
                setUserProfile((prevProfile) => (prevProfile ? { ...prevProfile, ...committedFields } : prevProfile));
              }
            })
            .catch((consumeErr) => {
              console.error('Failed syncing consumed agent credit:', consumeErr);
            });
        } else {
          const nextGuestUsed = incrementHydrogenUsedToday();
          setCredits((prev) => {
            const limit = clampDailyLimit(prev.dailyLimit);
            const next = reconcileCreditsWithHydrogenQuota(
              consumeOneCredit(prev, getLocalDateKey(), Date.now(), limit),
              limit
            );
            saveCreditsState(next, getUserCreditsStorageKey(''));
            return next;
          });
          if (nextGuestUsed >= userLimit && activeModelTier !== FAST_MODEL_TIER) {
            updateSetting('selectedModel', FAST_MODEL_TIER);
          }
        }
      }

      scrollToBottom();
      return { replyText: reportText };
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        updateMessageInChat(
          targetChatId,
          agentMessageId,
          (m) => ({
            ...m,
            agentTask: m.agentTask
              ? {
                  ...m.agentTask,
                  status: 'stopped',
                  steps: (Array.isArray(m.agentTask.steps) ? m.agentTask.steps : []).map((step) => (
                    step.status === 'running'
                      ? { ...step, status: 'stopped', resultSummary: step.resultSummary || t.agentStopped }
                      : step
                  ))
                }
              : m.agentTask
          }),
          { syncCloud: true }
        );
        return { stopped: true };
      }

      const rawMsg = err instanceof Error && err.message ? err.message : t.genericError;
      const friendlyMsg = isQuotaExhaustedResponse(0, null, rawMsg)
        ? t.globalQuotaExhaustedMessage
        : rawMsg;
      if (friendlyMsg === t.globalQuotaExhaustedMessage) {
        setGlobalCapacityExhausted(true);
      }
      updateMessageInChat(
        targetChatId,
        agentMessageId,
        (m) => ({
          ...m,
          content: m.content || friendlyMsg,
          agentTask: m.agentTask
            ? {
                ...m.agentTask,
                status: 'error',
                steps: (Array.isArray(m.agentTask.steps) ? m.agentTask.steps : []).map((step) => (
                  step.status === 'running'
                    ? { ...step, status: 'error', resultSummary: step.resultSummary || friendlyMsg }
                    : step
                ))
              }
            : m.agentTask
        }),
        { syncCloud: true }
      );
      setError(friendlyMsg);
      return { error: friendlyMsg };
    } finally {
      if (agentAbortRef.current?.controller === controller) {
        agentAbortRef.current = null;
      }
      setIsSending(false);
    }
  }

  function handleCancelVideoWait() {
    const active = videoPollRef.current;
    if (active) {
      active.cancelled = true;
      if (active.timerId) {
        window.clearTimeout(active.timerId);
        active.timerId = null;
      }
      active.abortController?.abort();
      updateMessageInChat(
        active.chatId,
        active.messageId,
        (m) => (m.videoTask ? { ...m, videoTask: { ...m.videoTask, status: 'cancelled' } } : m),
        { syncCloud: true }
      );
      videoPollRef.current = null;
    } else if (activeChatId) {
      const pendingVideoMsg = messages.find(
        (m) => m?.videoTask?.status === 'submitting' || m?.videoTask?.status === 'polling'
      );
      if (pendingVideoMsg) {
        updateMessageInChat(
          activeChatId,
          pendingVideoMsg.id,
          (m) => (m.videoTask ? { ...m, videoTask: { ...m.videoTask, status: 'cancelled' } } : m),
          { syncCloud: true }
        );
      }
    }
    setIsSending(false);
  }

  async function executeVideoTurn({ promptText = '', outgoingAttachments = [], messageAttachments = [] }) {
    const trimmed = typeof promptText === 'string' ? promptText.trim() : '';
    const imagePayload = extractImageAttachmentForVideo(messageAttachments)
      || extractImageAttachmentForVideo(outgoingAttachments);
    if (!trimmed && !imagePayload) return { error: t.videoFailedNotice };
    if (userIsBannedRef.current) return { error: t.bannedScreenTitle };

    const chatTitleSeed = trimmed || imagePayload?.name || t.videoMode;
    const now = Date.now();
    const userMessage = {
      id: createId('msg'),
      role: 'user',
      content: trimmed || t.videoImageAttachedHint,
      createdAt: now,
      attachments: messageAttachments
    };
    const videoMessageId = createId('msg');
    const initialVideoMessage = {
      id: videoMessageId,
      role: 'assistant',
      content: '',
      videoTask: {
        interactionId: '',
        prompt: trimmed,
        aspectRatio: videoAspectRatio,
        duration: videoDuration,
        hasImageInput: Boolean(imagePayload),
        status: 'submitting',
        pollCount: 0,
        model: VIDEO_MODEL_ID,
        mimeType: 'video/mp4',
        createdAt: now
      },
      createdAt: now + 1
    };

    const ownerUid = currentUser?.uid || '';
    if (!ownerUid) {
      return { error: t.authRequiredToSend };
    }
    let targetChatId = activeChatIdRef.current;
    const currentChatObj = targetChatId ? chatsRef.current.find((c) => c.id === targetChatId) : null;
    let chatAfterInit = null;

    if (!targetChatId || !currentChatObj) {
      targetChatId = createId('chat');
      activeChatIdRef.current = targetChatId;
      const newChat = {
        id: targetChatId,
        title: chatTitleSeed.slice(0, 48) || t.defaultChatTitle,
        createdAt: now,
        updatedAt: now,
        messages: [userMessage, initialVideoMessage]
      };
      chatAfterInit = newChat;
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(targetChatId);
    } else {
      chatAfterInit = {
        ...currentChatObj,
        updatedAt: now,
        title: currentChatObj.messages.length === 0 ? chatTitleSeed.slice(0, 48) : currentChatObj.title,
        messages: [...currentChatObj.messages, userMessage, initialVideoMessage]
      };
      setChats((prev) =>
        prev.map((chat) => (chat.id === targetChatId ? chatAfterInit : chat))
      );
    }

    if (chatAfterInit) {
      syncChatToCloud(ownerUid, chatAfterInit);
    }

    if (videoPollRef.current) {
      videoPollRef.current.cancelled = true;
      if (videoPollRef.current.timerId) {
        window.clearTimeout(videoPollRef.current.timerId);
      }
      videoPollRef.current.abortController?.abort();
    }

    const startController = new AbortController();
    const pollState = {
      cancelled: false,
      timerId: null,
      abortController: startController,
      chatId: targetChatId,
      messageId: videoMessageId
    };
    videoPollRef.current = pollState;
    setIsSending(true);
    scrollToBottom();

    try {
      const startRes = await fetch('/api/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: startController.signal,
        body: JSON.stringify({
          prompt: trimmed,
          aspectRatio: videoAspectRatio,
          duration: videoDuration,
          image: imagePayload
            ? { mimeType: imagePayload.mimeType, data: imagePayload.data }
            : undefined
        })
      });

      const startData = await startRes.json().catch(() => ({}));
      if (!startRes.ok || !startData?.ok || !startData?.interactionId) {
        throw new Error(startData?.error || startData?.message || t.videoFailedNotice);
      }

      if (pollState.cancelled) return { cancelled: true };

      const interactionId = startData.interactionId;
      let pollCount = 0;

      updateMessageInChat(
        targetChatId,
        videoMessageId,
        (m) => (m.videoTask
          ? {
              ...m,
              videoTask: {
                ...m.videoTask,
                interactionId,
                status: 'polling',
                pollCount
              }
            }
          : m),
        { syncCloud: true }
      );

      while (!pollState.cancelled) {
        if (Date.now() - now > VIDEO_MAX_WAIT_MS) {
          throw new Error(t.videoFailedNotice);
        }

        await new Promise((resolve) => {
          pollState.timerId = window.setTimeout(() => {
            pollState.timerId = null;
            resolve();
          }, VIDEO_POLL_INTERVAL_MS);
        });

        if (pollState.cancelled) {
          return { cancelled: true };
        }

        pollCount += 1;
        const pollController = new AbortController();
        pollState.abortController = pollController;

        const pollRes = await fetch(`/api/video?id=${encodeURIComponent(interactionId)}`, {
          cache: 'no-store',
          signal: pollController.signal
        });
        const pollData = await pollRes.json().catch(() => ({}));

        if (pollState.cancelled) {
          return { cancelled: true };
        }

        if (!pollRes.ok || pollData?.ok === false) {
          throw new Error(pollData?.error || pollData?.message || t.videoFailedNotice);
        }

        if (pollData?.status === 'completed') {
          const completedVideoUrl = pollData.videoUrl || `/api/video?id=${encodeURIComponent(interactionId)}&raw=1`;
          updateMessageInChat(
            targetChatId,
            videoMessageId,
            (m) => (m.videoTask
              ? {
                  ...m,
                  videoTask: {
                    ...m.videoTask,
                    interactionId,
                    status: 'completed',
                    pollCount,
                    videoUrl: completedVideoUrl,
                    mimeType: pollData.mimeType || 'video/mp4',
                    completedAt: Date.now()
                  }
                }
              : m),
            { syncCloud: true }
          );
          scrollToBottom();
          return { videoUrl: completedVideoUrl };
        }

        updateMessageInChat(targetChatId, videoMessageId, (m) => (
          m.videoTask
            ? {
                ...m,
                videoTask: {
                  ...m.videoTask,
                  interactionId,
                  status: 'polling',
                  pollCount
                }
              }
            : m
        ));
      }

      return { cancelled: true };
    } catch (err) {
      if (pollState.cancelled || err?.name === 'AbortError') {
        updateMessageInChat(
          targetChatId,
          videoMessageId,
          (m) => (m.videoTask ? { ...m, videoTask: { ...m.videoTask, status: 'cancelled' } } : m),
          { syncCloud: true }
        );
        return { cancelled: true };
      }

      const rawMsg = err instanceof Error && err.message ? err.message : t.videoFailedNotice;
      updateMessageInChat(
        targetChatId,
        videoMessageId,
        (m) => (m.videoTask
          ? {
              ...m,
              videoTask: {
                ...m.videoTask,
                status: 'failed',
                errorMessage: rawMsg
              }
            }
          : m),
        { syncCloud: true }
      );
      setError(rawMsg);
      return { error: rawMsg };
    } finally {
      if (videoPollRef.current === pollState) {
        videoPollRef.current = null;
      }
      setIsSending(false);
    }
  }

  function handleOpenVoiceCall() {
    if (userIsBanned) return;
    if (isListening) {
      stopVoiceDictation(true);
    }
    setAttachMenuOpen(false);
    setModelMenuOpen(false);
    setError('');
    if (!voiceCallOpen && typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!window.__plusAiSharedAudioCtx) {
            window.__plusAiSharedAudioCtx = new AudioCtx();
          }
          if (window.__plusAiSharedAudioCtx.state === 'suspended') {
            window.__plusAiSharedAudioCtx.resume().catch(() => {});
          }
        }
      } catch {
        // Ignore AudioContext warmup errors.
      }
      const hasSpeechRecognition = Boolean(getSpeechRecognitionConstructor(window));
      if (!hasSpeechRecognition && currentUser && navigator.mediaDevices?.getUserMedia) {
        micWarmupPromiseRef.current = navigator.mediaDevices.getUserMedia({ audio: true })
          .then((stream) => {
            for (const track of stream.getTracks()) track.stop();
            return { ok: true };
          })
          .catch((err) => ({ ok: false, error: err }));
      } else {
        micWarmupPromiseRef.current = null;
      }
    }
    setVoiceCallOpen((prev) => !prev);
  }

  async function handleSendVoiceTurn(spokenText, opts = {}) {
    if (userIsBannedRef.current) {
      return { error: t.bannedScreenTitle };
    }
    if (!currentUser) {
      return { error: t.authRequiredToSend };
    }
    const turnLang = opts?.detectedLang || detectSpokenTextLanguage(spokenText, langMeta.code) || langMeta.code;
    const voiceInstruction = buildVoiceSystemInstruction(settings.systemInstruction, turnLang);
    return executeChatTurn({
      promptText: spokenText,
      extraSystemInstruction: voiceInstruction,
      responseLangCode: turnLang
    });
  }

  async function handleSummarizeYouTubeVideo() {
    if (userIsBanned || isSending) return;
    if (isListening) {
      stopVoiceDictation(true);
    }
    if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setIsOnline(false);
      setError(t.offlineSendError);
      return;
    }
    if (!currentUser) {
      openAuthDialog('login', t.authRequiredToSend);
      return;
    }
    if (!detectedYouTubeLink.hasYouTubeLink) return;
    if (!detectedYouTubeLink.valid) {
      setError(detectedYouTubeLink.errorMessage);
      return;
    }

    const outgoingAttachments = attachments.map(({ mimeType, data }) => ({ mimeType, data }));
    const messageAttachments = attachments.map(({ name, mimeType, data }) => ({ name, mimeType, data }));
    const summaryPrompt = buildYouTubeSummaryPrompt({
      mode: youtubeSummaryMode,
      canonicalUrl: detectedYouTubeLink.canonicalUrl,
      customText: detectedYouTubeLink.remainingText,
      langCode: langMeta.code
    });

    if (imageMode) {
      setImageMode(false);
    }
    setInput('');
    setAttachments([]);
    setError('');

    await executeChatTurn({
      promptText: summaryPrompt,
      outgoingAttachments,
      messageAttachments,
      youtubeVideoUrl: detectedYouTubeLink.canonicalUrl,
      youtubeSummaryMode
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (userIsBanned) return;
    if (isListening) {
      stopVoiceDictation(true);
    }
    const trimmed = input.trim();
    if ((!trimmed && attachments.length === 0) || isSending) return;

    if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setIsOnline(false);
      setError(t.offlineSendError);
      return;
    }

    if (!currentUser) {
      openAuthDialog('login', t.authRequiredToSend);
      return;
    }

    if (detectedYouTubeLink.hasYouTubeLink && !detectedYouTubeLink.valid) {
      setError(detectedYouTubeLink.errorMessage);
      return;
    }

    const wantsImage = !detectedYouTubeLink.hasYouTubeLink
      && !videoMode
      && !settings.websiteBuilder
      && !settings.agentMode
      && !settings.phoneControl
      && (imageMode || (!settings.smartCode && !settings.bugFixer && trimmed && isImageGenerationRequest(trimmed)));

    const outgoingAttachments = attachments.map(({ mimeType, data }) => ({ mimeType, data }));
    const messageAttachments = attachments.map(({ name, mimeType, data }) => ({ name, mimeType, data }));
    setInput('');
    setAttachments([]);
    setError('');

    if (videoMode && !detectedYouTubeLink.hasYouTubeLink) {
      await executeVideoTurn({
        promptText: trimmed,
        outgoingAttachments,
        messageAttachments
      });
      return;
    }

    if (wantsImage && trimmed) {
      const userText = trimmed;
      const now = Date.now();
      const userMessage = {
        id: createId('msg'),
        role: 'user',
        content: userText,
        createdAt: now,
        attachments: messageAttachments
      };
      const ownerUid = currentUser?.uid || '';
      if (!ownerUid) {
        openAuthDialog('login', t.authRequiredToSend);
        return;
      }
      let targetChatId = activeChatIdRef.current;
      const currentChatObj = targetChatId ? chatsRef.current.find((c) => c.id === targetChatId) : null;
      let chatAfterUserMsg = null;

      if (!targetChatId || !currentChatObj) {
        targetChatId = createId('chat');
        activeChatIdRef.current = targetChatId;
        const newChat = {
          id: targetChatId,
          title: userText.slice(0, 48) || t.defaultChatTitle,
          createdAt: now,
          updatedAt: now,
          messages: [userMessage]
        };
        chatAfterUserMsg = newChat;
        setChats((prev) => [newChat, ...prev]);
        setActiveChatId(targetChatId);
      } else {
        chatAfterUserMsg = {
          ...currentChatObj,
          updatedAt: now,
          title: currentChatObj.messages.length === 0 ? userText.slice(0, 48) : currentChatObj.title,
          messages: [...currentChatObj.messages, userMessage]
        };
        setChats((prev) =>
          prev.map((chat) => (chat.id === targetChatId ? chatAfterUserMsg : chat))
        );
      }

      if (chatAfterUserMsg) {
        syncChatToCloud(ownerUid, chatAfterUserMsg);
      }

      const imageMessageId = createId('msg');
      const activeStyle = imageMode ? imageStyle : 'auto';
      const activeAspectRatio = imageMode ? imageAspectRatio : '1:1';
      const pendingMessage = {
        id: imageMessageId,
        role: 'assistant',
        type: 'image',
        content: '',
        prompt: trimmed,
        englishPrompt: '',
        imageUrl: '',
        imageModel: 'flux',
        imageStyle: activeStyle,
        imageAspectRatio: activeAspectRatio,
        imageSeed: null,
        imageLoading: true,
        imageError: false,
        imageErrorMessage: '',
        createdAt: Date.now()
      };

      setChats((prev) =>
        prev.map((chat) =>
          chat.id === targetChatId
            ? { ...chat, updatedAt: Date.now(), messages: [...chat.messages, pendingMessage] }
            : chat
        )
      );

      setIsSending(true);
      try {
        const result = await generateImageViaApi(trimmed, {
          style: activeStyle,
          aspectRatio: activeAspectRatio
        });
        updateMessageInChat(
          targetChatId,
          imageMessageId,
          (m) => ({
            ...m,
            englishPrompt: result.englishPrompt,
            imageUrl: result.imageUrl,
            imageSeed: result.seed,
            imageModel: result.model || 'flux',
            imageError: false,
            imageErrorMessage: ''
          }),
          { syncCloud: true }
        );
        if (result?.promptModel === GEMINI_HYDROGEN_MODEL_ID) {
          if (currentUser?.uid && userProfile) {
            const imgToday = getLocalCalendarDateString();
            const imgLimit = clampDailyLimit(userProfile.dailyLimit || credits.dailyLimit);
            const imgQuota = getProfileHydrogenQuotaState(userProfile, imgToday, imgLimit);
            const nextUsed = imgQuota.used + 1;
            const nextRemaining = Math.max(0, imgLimit - nextUsed);
            setUserProfile((prevProfile) => (prevProfile ? {
              ...prevProfile,
              hydrogenUsedCount: nextUsed,
              hydrogenQuotaDate: imgToday,
              remainingCredits: nextRemaining,
              totalUsed: Math.max(0, Math.floor(Number(prevProfile.totalUsed) || 0)) + 1
            } : prevProfile));
            setCredits((prev) => {
              const next = {
                ...normalizeCreditsState(prev, imgToday, Date.now(), imgLimit),
                remaining: nextRemaining,
                dailyLimit: imgLimit,
                lastResetDate: imgToday,
                totalUsed: (Number(prev.totalUsed) || 0) + 1
              };
              saveCreditsState(next, getUserCreditsStorageKey(currentUser.uid));
              return next;
            });
            consumeUserCreditInFirestore(currentUser.uid, userProfile)
              .then((committedFields) => {
                if (committedFields) {
                  setUserProfile((prevProfile) => (prevProfile ? { ...prevProfile, ...committedFields } : prevProfile));
                }
              })
              .catch((consumeErr) => {
                console.error('Failed syncing consumed image credit:', consumeErr);
              });
          } else {
            incrementHydrogenUsedToday();
            setCredits((prev) => {
              const limit = clampDailyLimit(prev.dailyLimit);
              const next = reconcileCreditsWithHydrogenQuota(
                consumeOneCredit(prev, getLocalDateKey(), Date.now(), limit),
                limit
              );
              saveCreditsState(next, getUserCreditsStorageKey(''));
              return next;
            });
          }
        }
        if (currentUser?.uid && result.promptModel) {
          const promptChars = result.promptChars || calculateExchangeCharCount(trimmed, result.englishPrompt);
          recordModelUsageInFirestore(result.promptModel, promptChars)
            .then((updatedQuotaDoc) => {
              if (updatedQuotaDoc && userIsAdmin) {
                setAdminQuotaAnalytics(updatedQuotaDoc);
              }
            })
            .catch((quotaSyncErr) => {
              console.error('Failed syncing image prompt usage counter to Firestore:', quotaSyncErr);
            });
        }
        scrollToBottom();
      } catch (err) {
        const rawErrMsg = err instanceof Error && err.message ? err.message : '';
        const friendlyErr = isQuotaExhaustedResponse(0, null, rawErrMsg)
          ? t.globalQuotaExhaustedMessage
          : (rawErrMsg || t.imageLoadError);
        if (isQuotaExhaustedResponse(0, null, rawErrMsg)) {
          setGlobalCapacityExhausted(true);
        }
        updateMessageInChat(
          targetChatId,
          imageMessageId,
          (m) => ({
            ...m,
            imageLoading: false,
            imageError: true,
            imageErrorMessage: friendlyErr
          }),
          { syncCloud: true }
        );
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (voiceCallOpen && !wantsImage && outgoingAttachments.length === 0 && trimmed && voiceCallRef.current) {
      await voiceCallRef.current.submitTextTurn(trimmed);
      return;
    }

    if (settings.agentMode && !detectedYouTubeLink.hasYouTubeLink && trimmed) {
      await executeAgentTurn({
        promptText: trimmed,
        messageAttachments
      });
      return;
    }

    const shouldRunPhoneControl = !detectedYouTubeLink.hasYouTubeLink
      && !imageMode
      && !videoMode
      && !settings.websiteBuilder
      && !settings.smartCode
      && !settings.bugFixer
      && trimmed
      && (settings.phoneControl || isPhoneControlCommandIntent(trimmed));

    if (shouldRunPhoneControl) {
      await executePhoneControlTurn({
        promptText: trimmed,
        messageAttachments
      });
      return;
    }

    await executeChatTurn({
      promptText: trimmed,
      outgoingAttachments,
      messageAttachments,
      ...(detectedYouTubeLink.valid
        ? {
            youtubeVideoUrl: detectedYouTubeLink.canonicalUrl,
            youtubeSummaryMode: detectedYouTubeLink.remainingText ? undefined : youtubeSummaryMode
          }
        : {})
    });
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      composerRef.current?.requestSubmit();
    }
  }

  function handleImageLoad(chatId, messageId) {
    updateMessageInChat(
      chatId,
      messageId,
      (m) => ({
        ...m,
        imageLoading: false,
        imageError: false
      }),
      { syncCloud: true }
    );
    scrollToBottom();
  }

  function handleImageError(chatId, msg) {
    if (msg.imageModel !== 'turbo' && msg.englishPrompt) {
      const retrySeed = Math.floor(Math.random() * 100000);
      const fallbackUrl = buildPollinationsImageUrl(msg.englishPrompt, {
        width: 768,
        height: 768,
        model: 'turbo',
        nologo: true,
        seed: retrySeed
      });
      updateMessageInChat(chatId, msg.id, (m) => ({
        ...m,
        imageModel: 'turbo',
        imageSeed: retrySeed,
        imageUrl: fallbackUrl
      }));
      return;
    }
    updateMessageInChat(
      chatId,
      msg.id,
      (m) => ({
        ...m,
        imageLoading: false,
        imageError: true,
        imageErrorMessage: m.imageErrorMessage || t.imageLoadError
      }),
      { syncCloud: true }
    );
  }

  if (userIsBanned) {
    return (
      <div
        className={`chat-app chat-banned-screen ${settings.darkMode ? 'chat-dark' : ''}`}
        dir={langMeta.dir}
        data-testid="banned-lockout-screen"
      >
        <div
          className="banned-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="banned-screen-title"
        >
          <h1 id="banned-screen-title" className="banned-title">
            {t.bannedScreenTitle}
          </h1>
          <button
            type="button"
            className="banned-logout-button"
            data-testid="banned-logout-button"
            onClick={handleSignOut}
          >
            {t.authLogoutButton}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`chat-app ${settings.darkMode ? 'chat-dark' : ''}`}
      dir={langMeta.dir}
      data-online={isOnline ? 'true' : 'false'}
    >
      {mapsQuotaExceeded && (
        <div className="maps-quota-banner" data-testid="maps-quota-banner" role="alert">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href={GMP_QUOTA_DOCS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="maps-quota-banner-link"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        />
      )}

      <aside className={`chat-sidebar ${sidebarOpen ? 'sidebar-visible' : ''}`}>
        <div className="sidebar-heading">
          <div className="sidebar-brand">
            <img src="/logo.png?v=6" alt="Plus AI" width="28" height="28" />
            <span>{t.shortBrand}</span>
          </div>
          <button
            type="button"
            className="ui-icon-button sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            ×
          </button>
        </div>

        <button type="button" className="new-chat-button" onClick={handleNewChat}>
          <PlusIcon />
          <span>{t.newChat}</span>
        </button>

        <div className="history-search-wrap">
          <span className="history-search-icon" aria-hidden="true">
            <SearchIcon />
          </span>
          <input
            type="search"
            className="history-search-input"
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchLabel}
          />
          {historyQuery && (
            <button
              type="button"
              className="history-search-clear"
              onClick={() => setHistoryQuery('')}
              aria-label={t.clearSearch}
            >
              ×
            </button>
          )}
        </div>

        <div className="history-label">{t.history}</div>
        <div className="chat-history">
          {chats.length === 0 ? (
            <div className="history-empty">{t.emptyHistory}</div>
          ) : filteredChats.length === 0 ? (
            <div className="history-empty">{t.noSearchResults}</div>
          ) : (
            filteredChats.map((chat) => {
              const isRenaming = renamingChatId === chat.id;
              return (
                <div
                  key={chat.id}
                  className={`history-entry ${chat.id === activeChatId ? 'history-entry-active' : ''} ${isRenaming ? 'history-entry-renaming' : ''}`}
                >
                  {isRenaming ? (
                    <div className="history-rename-box" onClick={(e) => e.stopPropagation()}>
                      <input
                        ref={renameInputRef}
                        type="text"
                        dir="auto"
                        maxLength={80}
                        className="history-rename-input"
                        data-testid="history-rename-input"
                        aria-label={t.renameChatLabel}
                        value={renamingTitle}
                        onChange={(e) => setRenamingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitChatRename(chat.id, renamingTitle);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setRenamingChatId(null);
                            setRenamingTitle('');
                          }
                        }}
                        onBlur={() => commitChatRename(chat.id, renamingTitle)}
                      />
                      <button
                        type="button"
                        className="history-rename-save"
                        data-testid="history-rename-save"
                        aria-label={t.saveRenameLabel}
                        title={t.saveRenameLabel}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => commitChatRename(chat.id, renamingTitle)}
                      >
                        ✓
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="history-select"
                        data-chat-id={chat.id}
                        onClick={() => handleSelectChat(chat.id)}
                      >
                        <span className="history-text" dir="auto">{chat.title}</span>
                        <span className="history-count">{formatLocalizedNumber(chat.messages.length, langMeta.code)}</span>
                      </button>
                      <button
                        type="button"
                        className="history-rename"
                        data-testid={`rename-chat-${chat.id}`}
                        aria-label={`${t.renameChatLabel} ${chat.title}`}
                        title={t.renameChatLabel}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingChatId(chat.id);
                          setRenamingTitle(chat.title || '');
                        }}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="history-delete"
                        onClick={() => handleDeleteChat(chat.id)}
                        aria-label={`Delete ${chat.title}`}
                      >
                        ×
                      </button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="sidebar-account-box" data-testid="sidebar-account-box">
          {currentUser ? (
            <>
              <div className="sidebar-account-row">
                <div className="sidebar-avatar-badge" aria-hidden="true">
                  {sanitizeDisplayName(userProfile?.displayName || currentUser.displayName, currentUser.email).charAt(0)}
                </div>
                <div className="sidebar-account-meta">
                  <div className="sidebar-account-name-row">
                    <span className="sidebar-account-name">
                      {sanitizeDisplayName(userProfile?.displayName || currentUser.displayName, currentUser.email)}
                    </span>
                    <span className={`sidebar-plan-tag plan-${normalizePlan(userProfile?.plan)}`}>
                      {normalizePlan(userProfile?.plan) === 'vip'
                        ? 'VIP'
                        : (normalizePlan(userProfile?.plan) === 'pro' ? t.planPro : t.planFree)}
                    </span>
                  </div>
                  <span className="sidebar-account-email">{currentUser.email}</span>
                </div>
              </div>

              {userIsUnverifiedAdmin && (
                <div className="auth-error sidebar-verify-notice" role="status">
                  <span>{t.adminVerifyEmailNotice}</span>
                  <button
                    type="button"
                    className="sidebar-verify-btn"
                    data-testid="resend-verification-button"
                    disabled={sendingVerification}
                    onClick={handleResendAdminVerification}
                  >
                    {sendingVerification ? t.authSubmitting : t.adminResendVerificationButton}
                  </button>
                  {verificationStatus && (
                    <span className="sidebar-verify-status">{verificationStatus}</span>
                  )}
                </div>
              )}

              <div className="sidebar-account-actions">
                {userIsAdmin && (
                  <button
                    type="button"
                    className="sidebar-admin-button"
                    data-testid="admin-panel-button"
                    onClick={() => {
                      setAdminModalOpen(true);
                      setSidebarOpen(false);
                    }}
                  >
                    <span>🛡️</span>
                    <span>{t.adminPanelButton}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="sidebar-logout-button"
                  data-testid="logout-button"
                  onClick={handleSignOut}
                >
                  {t.authLogoutButton}
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="sidebar-auth-button"
              data-testid="sidebar-auth-button"
              onClick={() => openAuthDialog('login')}
            >
              {t.authLoginOrSignup}
            </button>
          )}
        </div>

        <div className="sidebar-share-wrap">
          <button
            type="button"
            className="sidebar-share-button"
            data-testid="share-app-button"
            onClick={handleShareApp}
          >
            <ShareIcon />
            <span>{t.shareAppButton}</span>
          </button>
          {shareStatus && (
            <div
              className={`sidebar-share-status ${shareStatus.isError ? 'share-status-error' : ''}`}
              data-testid="share-app-status"
              role="status"
              aria-live="polite"
            >
              {shareStatus.message}
            </div>
          )}
        </div>

        <div className="pwa-install-mount">
          <PwaInstall />
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-settings-button"
            onClick={() => {
              setSettingsOpen(true);
              setSidebarOpen(false);
            }}
          >
            <SettingsIcon />
            <span>{t.settings}</span>
          </button>
          <span
            className={`model-status-dot ${isOnline ? '' : 'status-dot-offline'}`}
            title={isOnline ? t.assistantLabel : t.offlineBanner}
          />
        </div>
      </aside>

      <header className="chat-header">
        <button
          type="button"
          className="ui-icon-button header-menu-button"
          onClick={() => setSidebarOpen((open) => !open)}
          aria-label="Open menu"
        >
          <MenuIcon />
        </button>

        <div className="header-brand">
          <img src="/logo.png?v=6" alt="Plus AI" width="34" height="34" />
          <span>{t.brand}</span>
        </div>

        <div className="header-actions">
          {!currentUser && (
            <button
              type="button"
              className="header-auth-button"
              data-testid="header-auth-button"
              onClick={() => openAuthDialog('login')}
            >
              {t.authLoginCta}
            </button>
          )}
          <button
            type="button"
            className="ui-icon-button theme-button"
            onClick={() => updateSetting('darkMode', !settings.darkMode)}
            aria-label={t.darkModeLabel}
          >
            {settings.darkMode ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>

      <main className="chat-main">
        <div className="chat-nebula-bg" aria-hidden="true">
          <span className="nebula-orb nebula-orb-blue" />
          <span className="nebula-orb nebula-orb-pink" />
        </div>

        {voiceCallOpen && (
          <VoiceWaveCanvas
            active={voiceCallOpen}
            callPhase={voiceCallPhase}
            darkMode={settings.darkMode}
            logoRef={callLogoRef}
          />
        )}

        {!isOnline && (
          <div className="offline-banner" role="status">
            <span className="offline-dot" aria-hidden="true" />
            <span>{t.offlineBanner}</span>
          </div>
        )}

        {voiceCallOpen ? (
          <VoiceCallModal
            ref={voiceCallRef}
            open={voiceCallOpen}
            onClose={() => setVoiceCallOpen(false)}
            isOnline={isOnline}
            currentUser={currentUser}
            onRequireAuth={() => openAuthDialog('login', t.authRequiredToSend)}
            onSendVoiceTurn={handleSendVoiceTurn}
            onPhaseChange={setVoiceCallPhase}
            micWarmupPromiseRef={micWarmupPromiseRef}
            langCode={langMeta.code}
            t={t}
            EmblemIcon={PlusAiEmblemIcon}
            logoRef={callLogoRef}
          />
        ) : (
          <div className={`conversation-area ${messages.length === 0 ? 'conversation-empty' : ''}`}>
          {messages.length === 0 ? (
            <div className="welcome-card">
              <div ref={welcomeEmblemRef} className="welcome-emblem-stage" data-testid="welcome-emblem-stage">
                <div className="welcome-emblem-aura" aria-hidden="true" />
                <PlusAiEmblemIcon className="welcome-emblem-svg" />
              </div>
              <h1>{t.welcomeTitle}</h1>
              <p>{t.welcomeSubtitle}</p>
              {!currentUser && (
                <div className="welcome-auth-cta">
                  <div className="welcome-auth-note">{t.authWelcomePrompt}</div>
                  <button
                    type="button"
                    className="welcome-auth-button"
                    data-testid="welcome-auth-button"
                    onClick={() => openAuthDialog('login')}
                  >
                    {t.authLoginOrSignup}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="message-list">
              {messages
                .filter((msg) => msg.type === 'image' || Boolean(msg.content?.trim()) || Boolean(msg.agentTask) || Boolean(msg.videoTask) || Boolean(msg.websiteProject?.files?.length) || Boolean(msg.mapData || msg.mapMeta) || (Array.isArray(msg.attachments) && msg.attachments.length > 0))
                .map((msg) => (
                <div
                  key={msg.id}
                  className={`message-row ${msg.role === 'user' ? 'message-user' : 'message-assistant'}`}
                >
                  {msg.role === 'assistant' && (
                    <img className="message-avatar" src="/logo.png?v=6" alt="Plus AI" width="30" height="30" />
                  )}
                  <div className="message-bubble">
                    <div className="message-author">
                      {msg.role === 'user' ? t.userLabel : t.assistantLabel}
                    </div>
                    {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                      <div className="message-attachments">
                        {msg.attachments.map((file, idx) =>
                          file.mimeType?.startsWith('image/') && file.data ? (
                            <img key={idx} src={file.data} alt={file.name} />
                          ) : (
                            <span key={idx} className="attachment-file-label">
                              {file.mimeType?.startsWith('image/') ? 'IMG' : 'PDF'} · {file.name}
                            </span>
                          )
                        )}
                      </div>
                    )}
                    {msg.type === 'image' ? (
                      <div className="generated-image-card">
                        {msg.imageLoading && (
                          <div className="image-generation-status" data-state="loading" role="status">
                            {t.generatingImage}
                          </div>
                        )}
                        {msg.imageError ? (
                          <div className="image-generation-status" data-state="error" role="status">
                            {msg.imageErrorMessage || t.imageLoadError}
                          </div>
                        ) : msg.imageUrl ? (
                            <img
                              src={msg.imageUrl}
                              alt={msg.prompt || t.imageAlt}
                              className={msg.imageLoading ? 'image-generation-pending' : 'image-generation-ready'}
                              onLoad={() => activeChat?.id && handleImageLoad(activeChat.id, msg.id)}
                              onError={() => activeChat?.id && handleImageError(activeChat.id, msg)}
                            />
                          ) : null}
                        {msg.imageUrl && !msg.imageLoading && !msg.imageError && (
                          <div className="image-card-actions">
                            <button
                              type="button"
                              className="image-download-button image-download-primary"
                              data-testid="image-download-button"
                              onClick={() => handleDownloadImage(msg.imageUrl)}
                            >
                              <DownloadIcon />
                              <span>{t.downloadImage}</span>
                            </button>
                            <button
                              type="button"
                              className="image-download-button"
                              data-testid="image-regenerate-button"
                              onClick={() => activeChat?.id && handleRegenerateImage(activeChat.id, msg)}
                            >
                              <span>{t.regenerateImage}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {msg.role === 'assistant' && msg.agentTask && (
                          <AgentTimelineCard
                            task={msg.agentTask}
                            langCode={langMeta.code}
                            t={t}
                            onStop={msg.agentTask.status === 'running' ? handleStopAgentTask : undefined}
                          />
                        )}
                        {msg.role === 'assistant' && msg.videoTask && (
                          <VideoGenerationCard
                            task={msg.videoTask}
                            langCode={langMeta.code}
                            t={t}
                            onCancel={(msg.videoTask.status === 'submitting' || msg.videoTask.status === 'polling')
                              ? handleCancelVideoWait
                              : undefined}
                          />
                        )}
                        {msg.role === 'assistant' && msg.phoneControlTask && (
                          <PhoneControlCard
                            task={msg.phoneControlTask}
                            langCode={langMeta.code}
                            t={t}
                            onApprove={() => activeChat?.id && handleApprovePhoneControl(activeChat.id, msg.id)}
                            onCancel={() => activeChat?.id && handleCancelPhoneControl(activeChat.id, msg.id)}
                          />
                        )}
                        {Boolean(msg.content?.trim()) && (
                          msg.isError ? (
                            <div className="message-inline-error" data-testid="message-inline-error" role="alert">
                              <p className="message-inline-error-text" dir="auto">{msg.content}</p>
                              {msg.retryPayload && (
                                <button
                                  type="button"
                                  className="message-retry-button"
                                  data-testid="message-retry-button"
                                  disabled={isSending}
                                  onClick={() => activeChat?.id && handleRetryChatError(activeChat.id, msg)}
                                >
                                  {t.retryButton}
                                </button>
                              )}
                            </div>
                          ) : (
                            <MessageContent
                              content={msg.content}
                              copyLabel={t.copyCode}
                              copiedLabel={t.codeCopied}
                            />
                          )
                        )}
                        {msg.role === 'assistant' && msg.websiteProject?.files?.length > 0 && (
                          <WebsiteBuilderCard
                            project={msg.websiteProject}
                            t={t}
                          />
                        )}
                        {msg.role === 'assistant' && (msg.mapData || msg.mapMeta) && mapsApiKey && (
                          <InlineChatMapCard
                            apiKey={mapsApiKey}
                            mapData={msg.mapData || msg.mapMeta}
                            langCode={langMeta.code}
                            t={t}
                          />
                        )}
                        {msg.role === 'assistant' && (() => {
                          const msgSources = sanitizeClientSources(msg.sources);
                          if (msgSources.length === 0) return null;
                          return (
                            <div className="message-sources" data-testid="message-sources">
                              <div className="message-sources-title">{t.sourcesHeading}</div>
                              <div className="message-sources-list">
                                {msgSources.map((src, idx) => {
                                  const platform = classifySourcePlatform(src.uri, src.title);
                                  return (
                                    <a
                                      key={`${src.uri}-${idx}`}
                                      href={src.uri}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="message-source-chip"
                                      data-platform={platform.id}
                                      title={src.title}
                                    >
                                      <em className={`source-platform-tag source-platform-${platform.id}`}>
                                        {platform.label}
                                      </em>
                                      <span>{src.title}</span>
                                      <ExternalLinkIcon />
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                        {msg.role === 'assistant' && !msg.isError && Boolean(msg.content?.trim()) && (
                          <MessageAudioPlayer
                            messageId={msg.id}
                            text={msg.content}
                            langCode={langMeta.code}
                            t={t}
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
              {isSending && !hasRunningAgentMessage && !hasWaitingVideoMessage && (
                <div className="message-row message-assistant">
                  <img className="message-avatar" src="/logo.png?v=6" alt="Plus AI" width="30" height="30" />
                  <div className="message-bubble typing-bubble">
                    <div className="message-author">{t.assistantLabel}</div>
                    <div className="typing-indicator" aria-label="Typing">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        )}

        <div className="composer-area">
          <div className="composer-inner">
          {error && (
            <div
              className={error === t.globalQuotaExhaustedMessage ? 'global-quota-notice' : 'chat-error'}
              role="alert"
            >
              {error}
            </div>
          )}

          {attachments.length > 0 && (
            <div className="pending-attachments">
              {attachments.map((file) => (
                <div key={file.id} className="pending-file">
                  {file.mimeType.startsWith('image/') ? (
                    <img src={file.data} alt={file.name} />
                  ) : (
                    <span className="pdf-badge">PDF</span>
                  )}
                  <span className="pending-file-name">{file.name}</span>
                  <button
                    type="button"
                    className="remove-attachment"
                    onClick={() => removeAttachment(file.id)}
                    aria-label={`Remove ${file.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="composer-tools">
            <div className="model-dropdown-wrap">
              <button
                type="button"
                className={`model-dropdown-trigger ${modelMenuOpen ? 'model-dropdown-open' : ''}`}
                data-testid="models-selector-button"
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                onClick={() => setModelMenuOpen((open) => !open)}
              >
                <ModelsIcon />
                <span className="model-dropdown-caption">{t.modelsButtonLabel}:</span>
                <strong className="model-dropdown-value">{t[activeModelOption.nameKey]}</strong>
                <span className="model-dropdown-chevron" aria-hidden="true">
                  <ChevronDownIcon />
                </span>
              </button>

              {modelMenuOpen && (
                <div
                  className="model-dropdown-menu"
                  data-testid="models-selector-menu"
                  role="listbox"
                  aria-label={t.modelsButtonLabel}
                >
                  {MODEL_SELECTOR_OPTIONS.map((opt) => {
                    const isSelected = activeModelTier === opt.id;
                    const isSuperOption = opt.id !== FAST_MODEL_TIER;
                    const isSuperDepleted = isSuperOption && hasExhaustedDailyHydrogenAttempts({
                      usedCount: activeHydrogenQuota.used,
                      dailyLimit: activeHydrogenQuota.limit
                    });
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-model-option={opt.id}
                        className={`model-option-item ${isSelected ? 'model-option-selected' : ''} ${isSuperDepleted ? 'model-option-depleted' : ''}`}
                        onClick={() => {
                          if (isSuperDepleted) {
                            updateSetting('selectedModel', FAST_MODEL_TIER);
                            setModelMenuOpen(false);
                            return;
                          }
                          updateSetting('selectedModel', opt.id);
                          setModelMenuOpen(false);
                        }}
                      >
                        <div className="model-option-header">
                          <div className="model-option-titles">
                            <strong>{t[opt.nameKey]}</strong>
                          </div>
                          {isSelected && (
                            <span className="model-option-check" aria-hidden="true">
                              <CheckIcon />
                            </span>
                          )}
                        </div>
                        <p className="model-option-desc">{t[opt.descKey]}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

          {isListening && (
            <div className="voice-listening-bar" role="status" aria-live="polite">
              <span className="voice-listening-status">
                <span className="voice-listening-dot" aria-hidden="true" />
                <span>{t.voiceListening}</span>
              </span>
              <button
                type="button"
                className="voice-stop-pill"
                onClick={handleToggleVoiceDictation}
              >
                {t.voiceStop}
              </button>
            </div>
          )}

          {detectedYouTubeLink.hasYouTubeLink && (
            <div className="youtube-summary-bar" data-testid="youtube-summary-bar">
              <div className="youtube-summary-top">
                <button
                  type="button"
                  className="youtube-summarize-button"
                  data-testid="youtube-summarize-button"
                  disabled={isSending}
                  onClick={handleSummarizeYouTubeVideo}
                >
                  <YouTubeVideoIcon />
                  <span>{t.youtubeSummarizeBtn}</span>
                </button>
                {!detectedYouTubeLink.valid && (
                  <span className="youtube-invalid-hint" data-testid="youtube-invalid-hint">
                    {t.youtubeInvalidLinkHint}
                  </span>
                )}
              </div>

              <div className="youtube-mode-list" role="group" aria-label={t.youtubeSummarizeBtn}>
                {YOUTUBE_SUMMARY_MODES.map((modeOption) => {
                  const active = youtubeSummaryMode === modeOption.id;
                  return (
                    <button
                      key={modeOption.id}
                      type="button"
                      data-testid={`youtube-mode-${modeOption.id}`}
                      className={`youtube-mode-chip ${active ? 'youtube-mode-chip-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setYoutubeSummaryMode(modeOption.id)}
                    >
                      {t[modeOption.labelKey]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {imageMode && (
            <div className="image-options-bar" data-testid="image-options-bar">
              <div className="video-controls-row">
                <div className="video-control-group" role="group" aria-label={t.imageStyleLabel}>
                  <span className="video-control-label">{t.imageStyleLabel}:</span>
                  {IMAGE_STYLE_OPTIONS.map((opt) => {
                    const active = imageStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`image-style-${opt.id}`}
                        className={`video-option-chip ${active ? 'video-option-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setImageStyle(opt.id)}
                      >
                        {langMeta.code === 'ar' ? opt.labelAr : opt.labelEn}
                      </button>
                    );
                  })}
                </div>

                <div className="video-control-group" role="group" aria-label={t.imageRatioLabel}>
                  <span className="video-control-label">{t.imageRatioLabel}:</span>
                  {IMAGE_SIZE_OPTIONS.map((opt) => {
                    const active = imageAspectRatio === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`image-ratio-${opt.id.replace(':', '-')}`}
                        className={`video-option-chip ${active ? 'video-option-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setImageAspectRatio(opt.id)}
                      >
                        {langMeta.code === 'ar' ? opt.labelAr : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {videoMode && (
            <div className="video-options-bar" data-testid="video-options-bar">
              <div className="video-paid-notice" data-testid="video-paid-notice" role="note">
                {t.videoPaidNotice}
              </div>

              <div className="video-controls-row">
                <div className="video-control-group" role="group" aria-label={t.videoAspectRatioLabel}>
                  <span className="video-control-label">{t.videoAspectRatioLabel}:</span>
                  {VIDEO_ASPECT_RATIOS.map((ratio) => {
                    const active = videoAspectRatio === ratio;
                    const ratioTestId = ratio === '9:16' ? 'video-ratio-9-16' : 'video-ratio-16-9';
                    return (
                      <button
                        key={ratio}
                        type="button"
                        data-testid={ratioTestId}
                        className={`video-option-chip ${active ? 'video-option-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setVideoAspectRatio(ratio)}
                      >
                        {ratio === '9:16' ? t.videoAspectPortrait : t.videoAspectLandscape}
                      </button>
                    );
                  })}
                </div>

                <div className="video-control-group" role="group" aria-label={t.videoDurationLabel}>
                  <span className="video-control-label">{t.videoDurationLabel}:</span>
                  {VIDEO_DURATION_OPTIONS.map((dur) => {
                    const active = videoDuration === dur;
                    return (
                      <button
                        key={dur}
                        type="button"
                        data-testid={`video-duration-${dur}`}
                        className={`video-option-chip ${active ? 'video-option-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setVideoDuration(dur)}
                      >
                        <span dir="ltr">{dur}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-testid="video-image-upload-btn"
                  className="video-option-chip video-image-btn"
                  onClick={() => imageInputRef.current?.click()}
                >
                  <ImageCreateIcon />
                  <span>{t.videoImageUploadLabel}</span>
                </button>
              </div>

              {hasPendingVideoImage && (
                <div className="video-image-hint" data-testid="video-image-hint">
                  {t.videoImageAttachedHint}
                </div>
              )}
            </div>
          )}

          <form ref={composerRef} className="message-composer" onSubmit={handleSubmit}>
            <div className="attachment-menu-wrap">
              <button
                type="button"
                className="ui-icon-button attach-button"
                onClick={() => setAttachMenuOpen((open) => !open)}
                aria-label={t.attachImage}
              >
                <AttachIcon />
              </button>

              {attachMenuOpen && (
                <div className="attachment-menu">
                  <button type="button" onClick={() => imageInputRef.current?.click()}>
                    <span className="menu-option-icon">🖼</span>
                    <span>{t.attachImage}</span>
                  </button>
                  <button type="button" onClick={() => pdfInputRef.current?.click()}>
                    <span className="menu-option-icon">📄</span>
                    <span>{t.attachPdf}</span>
                  </button>
                </div>
              )}

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden-file-input"
                onChange={handleFileSelect}
              />
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                multiple
                className="hidden-file-input"
                onChange={handleFileSelect}
              />
            </div>

            <textarea
              ref={messageInputRef}
              dir="auto"
              className="message-input"
              rows={1}
              value={input}
              onChange={(e) => {
                const next = e.target.value;
                setInput(next);
                if (!isListening) {
                  voiceBaseTextRef.current = next;
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                !isOnline
                  ? t.offlinePlaceholder
                  : (videoMode
                    ? t.videoModePlaceholder
                    : (imageMode
                      ? t.imagePlaceholder
                      : (settings.phoneControl
                        ? t.phoneControlPlaceholder
                        : (settings.agentMode
                          ? t.agentModePlaceholder
                          : (settings.websiteBuilder
                            ? t.websiteBuilderPlaceholder
                            : (settings.bugFixer
                              ? t.bugFixerPlaceholder
                              : (settings.smartCode ? t.smartCodePlaceholder : t.placeholder)))))))
              }
            />

            <button
              type="button"
              data-testid="voice-call-button"
              className={`ui-icon-button call-button ${voiceCallOpen ? 'call-button-active' : ''}`}
              onClick={handleOpenVoiceCall}
              aria-pressed={voiceCallOpen}
              aria-label={t.voiceCallStart}
              title={t.voiceCallStart}
            >
              <PhoneCallIcon />
            </button>

            <button
              type="submit"
              data-testid={imageMode ? 'generate-image-submit' : 'send-message-submit'}
              className={`send-button ${imageMode ? 'send-button-generate' : ''}`}
              disabled={isSending || (imageMode ? !input.trim() : (!input.trim() && attachments.length === 0))}
              aria-label={imageMode ? t.generateImageBtn : t.send}
            >
              {imageMode ? (
                <>
                  <ImageCreateIcon />
                  <span>{t.generateImageBtn}</span>
                </>
              ) : (
                <SendIcon />
              )}
            </button>
          </form>

          <div
            className={`composer-tools-rail ${toolsRailOverflow.isScrollable ? 'tools-rail-scrollable' : ''}`}
            data-testid="composer-tools-rail"
            data-more-left={toolsRailOverflow.hasMoreLeft ? 'true' : 'false'}
            data-more-right={toolsRailOverflow.hasMoreRight ? 'true' : 'false'}
          >
            {toolsRailOverflow.hasMoreRight && (
              <button
                type="button"
                className="tools-scroll-btn tools-scroll-right"
                data-testid="tools-scroll-right"
                aria-label={t.scrollToolsRight}
                onClick={() => handleScrollToolsRail('right')}
              >
                <RailChevronRightIcon />
              </button>
            )}

            <div
              ref={toolsStripRef}
              className="composer-tools-bottom"
              data-testid="composer-tools-bottom"
              onWheel={handleToolsRailWheel}
            >
              <button
                type="button"
                data-testid="deep-thinking-button"
                className={`deep-thinking-button ${settings.deepThinking ? 'deep-thinking-active' : ''}`}
                aria-pressed={settings.deepThinking}
                onClick={(e) => handleSelectComposerTool('deepThinking', e.currentTarget)}
              >
                <DeepThinkIcon />
                <span>{t.deepThinking}</span>
              </button>

              <button
                type="button"
                data-testid="image-mode-button"
                className={`deep-thinking-button image-mode-button ${imageMode ? 'deep-thinking-active' : ''}`}
                aria-pressed={imageMode}
                onClick={(e) => handleSelectComposerTool('imageMode', e.currentTarget)}
              >
                <ImageCreateIcon />
                <span>{t.imageMode}</span>
              </button>

              <button
                type="button"
                data-testid="smart-code-button"
                className={`deep-thinking-button smart-code-button ${settings.smartCode ? 'deep-thinking-active' : ''}`}
                aria-pressed={Boolean(settings.smartCode)}
                onClick={(e) => handleSelectComposerTool('smartCode', e.currentTarget)}
              >
                <SmartCodeIcon />
                <span>{t.smartCode}</span>
              </button>

              <button
                type="button"
                data-testid="bug-fixer-button"
                className={`bug-fixer-button ${settings.bugFixer ? 'bug-fixer-active' : ''}`}
                aria-pressed={Boolean(settings.bugFixer)}
                onClick={(e) => handleSelectComposerTool('bugFixer', e.currentTarget)}
              >
                <BugFixerIcon />
                <span>{t.bugFixer}</span>
              </button>

              <button
                type="button"
                data-testid="website-builder-button"
                className={`bug-fixer-button website-builder-button ${settings.websiteBuilder ? 'bug-fixer-active' : ''}`}
                aria-pressed={Boolean(settings.websiteBuilder)}
                onClick={(e) => handleSelectComposerTool('websiteBuilder', e.currentTarget)}
              >
                <WebsiteBuilderIcon />
                <span>{t.websiteBuilder}</span>
              </button>

              <button
                type="button"
                data-testid="agent-mode-button"
                className={`bug-fixer-button agent-mode-button ${settings.agentMode ? 'bug-fixer-active' : ''}`}
                aria-pressed={Boolean(settings.agentMode)}
                onClick={(e) => handleSelectComposerTool('agentMode', e.currentTarget)}
              >
                <AgentModeIcon />
                <span>{t.agentMode}</span>
              </button>

              <button
                type="button"
                data-testid="video-mode-button"
                className={`bug-fixer-button video-mode-button ${videoMode ? 'bug-fixer-active' : ''}`}
                aria-pressed={videoMode}
                onClick={(e) => handleSelectComposerTool('videoMode', e.currentTarget)}
              >
                <VideoModeIcon />
                <span>{t.videoMode}</span>
              </button>

              <button
                type="button"
                data-testid="phone-control-button"
                className={`bug-fixer-button phone-control-button ${settings.phoneControl ? 'bug-fixer-active' : ''}`}
                aria-pressed={Boolean(settings.phoneControl)}
                onClick={(e) => handleSelectComposerTool('phoneControl', e.currentTarget)}
              >
                <PhoneControlIcon />
                <span>{t.phoneControlMode}</span>
              </button>
            </div>

            {toolsRailOverflow.hasMoreLeft && (
              <button
                type="button"
                className="tools-scroll-btn tools-scroll-left"
                data-testid="tools-scroll-left"
                aria-label={t.scrollToolsLeft}
                onClick={() => handleScrollToolsRail('left')}
              >
                <RailChevronLeftIcon />
              </button>
            )}
          </div>

          <p className="composer-disclaimer">{t.disclaimer}</p>
          <PwaUpdateBanner langCode={langMeta.code} />
          </div>
        </div>
      </main>

      {settingsOpen && (
        <div
          className="settings-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSettingsOpen(false);
              setSettingsView('main');
            }
          }}
        >
          <div className="settings-dialog">
            {settingsView === 'connectors' ? (
              <ConnectorsSettingsView
                langCode={langMeta.code}
                isRtl={langMeta.dir === 'rtl'}
                connectedIds={connectedConnectorIds}
                query={connectorQuery}
                onQueryChange={setConnectorQuery}
                liveState={liveConnectorsState}
                onUpdateLiveState={handleUpdateLiveConnectorsState}
                onEnsureConnected={(connectorId) => {
                  setConnectedConnectorIds((prev) => (
                    prev.includes(connectorId)
                      ? prev
                      : saveConnectedConnectorIds(toggleConnectorId(prev, connectorId))
                  ));
                }}
                onToggleConnector={(connectorId) => {
                  setConnectedConnectorIds((prev) =>
                    saveConnectedConnectorIds(toggleConnectorId(prev, connectorId))
                  );
                }}
                onBack={() => setSettingsView('main')}
                onClose={() => {
                  setSettingsOpen(false);
                  setSettingsView('main');
                }}
              />
            ) : (
              <>
            <div className="settings-header">
              <h2>{t.settingsTitle}</h2>
              <button
                type="button"
                className="settings-close"
                onClick={() => {
                  setSettingsOpen(false);
                  setSettingsView('main');
                }}
                aria-label="Close settings"
              >
                ×
              </button>
            </div>

            <div className="settings-body">
              {(() => {
                const connectorsCopy = resolveConnectorsCopy(langMeta.code);
                return (
                  <button
                    type="button"
                    className="settings-connectors-entry"
                    data-testid="open-connectors-button"
                    onClick={() => {
                      setConnectorQuery('');
                      setSettingsView('connectors');
                    }}
                  >
                    <span className="settings-connectors-left">
                      <span className="settings-connectors-icon" aria-hidden="true">
                        <ConnectorEntryVectorIcon />
                      </span>
                      <span className="settings-connectors-meta">
                        <strong>{connectorsCopy.entryTitle}</strong>
                        <small>{connectorsCopy.entrySub}</small>
                      </span>
                    </span>
                    <span className="settings-connectors-right">
                      <span
                        className="settings-connectors-badge"
                        data-testid="connectors-active-badge"
                      >
                        {connectorsCopy.activeBadge(connectedConnectorIds.length)}
                      </span>
                      <span className="settings-connectors-chevron" aria-hidden="true">
                        {langMeta.dir === 'rtl' ? '‹' : '›'}
                      </span>
                    </span>
                  </button>
                );
              })()}

              <div className="settings-section">
                <h3>{t.appearanceSection}</h3>
                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">{t.languageLabel}</div>
                    <small>{t.languageDesc}</small>
                  </div>
                  <select
                    value={langMeta.code}
                    aria-label={t.languageLabel}
                    onChange={(e) => updateSetting('lang', e.target.value)}
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">{t.darkModeLabel}</div>
                    <small>{t.darkModeDesc}</small>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.darkMode}
                      onChange={(e) => updateSetting('darkMode', e.target.checked)}
                    />
                    <span className="settings-slider" />
                  </label>
                </div>

                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">{t.voiceSelectLabel}</div>
                    <small>
                      {langMeta.code === 'ar'
                        ? 'يبقى الصوت المختار مثبتاً للاستماع والمكالمات الصوتية'
                        : 'Your selected voice stays pinned for listening and voice calls'}
                    </small>
                  </div>
                  <select
                    data-testid="settings-voice-select"
                    value={settings.ttsVoice}
                    aria-label={t.voiceSelectLabel}
                    onChange={(e) => updateSetting('ttsVoice', e.target.value)}
                  >
                    {TTS_PRESET_VOICES.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {langMeta.code === 'ar' ? voice.labelAr : voice.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="settings-section">
                <h3>{t.zakaAgentSection}</h3>
                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">{t.autoRouteLabel}</div>
                    <small>{t.autoRouteDesc}</small>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={autoRoute}
                      onChange={(e) => toggleZakaPref('zaka-auto-route', setAutoRoute, e.target.checked)}
                    />
                    <span className="settings-slider" />
                  </label>
                </div>
                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">{t.selfReviewLabel}</div>
                    <small>{t.selfReviewDesc}</small>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={selfReviewEnabled}
                      onChange={(e) => toggleZakaPref('zaka-self-review', setSelfReviewEnabled, e.target.checked)}
                    />
                    <span className="settings-slider" />
                  </label>
                </div>
              </div>

              <div className="settings-section">
                <h3>{t.modelSection}</h3>
                <div className="settings-column">
                  <label htmlFor="zaka-system-instruction">{t.systemInstructionLabel}</label>
                  <small>{t.systemInstructionDesc}</small>
                  <textarea
                    id="zaka-system-instruction"
                    value={settings.systemInstruction}
                    onChange={(e) => updateSetting('systemInstruction', e.target.value)}
                    placeholder={t.systemInstructionPlaceholder}
                  />
                </div>
              </div>

              <div className="settings-section">
                <h3>{t.creditsSection}</h3>
                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">
                      {t.creditsSettingsTitle}:{' '}
                      <strong>
                        {formatLocalizedNumber(credits.remaining, langMeta.code)} {credits.remaining === 1 ? t.creditsUnitSingle : t.creditsUnitPlural}
                      </strong>
                    </div>
                    <small>{t.creditsSettingsDesc}</small>
                  </div>
                </div>
              </div>

              <div className="settings-section">
                <h3>{t.dataSection}</h3>
                <div className="settings-row">
                  <div>
                    <div className="settings-item-title">{t.clearHistoryLabel}</div>
                    <small>{t.clearHistoryDesc}</small>
                  </div>
                  <button
                    type="button"
                    className="settings-danger"
                    onClick={handleClearHistory}
                  >
                    {t.clearHistoryButton}
                  </button>
                </div>
                <div className="settings-row">
                  <div className="settings-item-title">
                    {t.privacyPolicyLabel}
                  </div>
                  <a
                    href="/privacy.html"
                    className="settings-link-button"
                    data-testid="privacy-policy-link"
                  >
                    {t.viewPolicyLabel}
                  </a>
                </div>
                <div className="settings-row">
                  <div className="settings-item-title">
                    {t.termsLabel}
                  </div>
                  <a
                    href="/terms.html"
                    className="settings-link-button"
                    data-testid="terms-of-service-link"
                  >
                    {t.viewTermsLabel}
                  </a>
                </div>
                <div className="settings-row">
                  <div className="settings-item-title">{t.versionLabel}</div>
                  <span className="settings-version">Plus AI 1.0</span>
                </div>
              </div>
            </div>
              </>
            )}
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        promptMessage={authPromptMessage}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthPromptMessage('');
        }}
        onSuccess={(signedInUser, meta) => {
          setAuthPromptMessage('');
          setError('');
          if (meta?.preferredDisplayName && signedInUser?.uid) {
            pendingDisplayNameRef.current = {
              uid: signedInUser.uid,
              displayName: meta.preferredDisplayName
            };
            syncUserProfileOnSignIn(signedInUser, {
              preferredDisplayName: meta.preferredDisplayName
            }).catch((syncErr) => {
              console.error('Failed syncing preferred displayName:', syncErr);
            });
          }
        }}
        t={t}
      />

      {userIsAdmin && (
        <AdminPanelModal
          open={adminModalOpen}
          onClose={() => setAdminModalOpen(false)}
          dailyQuota={dailyQuota}
          plusDailyQuota={plusDailyQuota}
          quotaAnalytics={adminQuotaAnalytics}
          onRefreshQuota={syncServerQuota}
          onRefreshDashboard={handleRefreshAdminDashboard}
          usersList={adminUsersList}
          analytics={adminAnalytics}
          onUpdateUserSubscription={adminUpdateUserSubscription}
          onToggleUserBan={adminUpdateUserBanStatus}
          currentUserUid={currentUser?.uid || ''}
          langCode={langMeta.code}
          t={t}
        />
      )}

      {mapsApiKey && (
        <APIProvider
          apiKey={mapsApiKey}
          language={langMeta.code}
          libraries={INCHAT_MAP_LIBRARIES}
        >
          <MapsLibraryBridge onReady={handleMapsLibrariesReady} />
        </APIProvider>
      )}
    </div>
  );
}