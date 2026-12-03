export const LIVE_CONNECTOR_IDS = Object.freeze(['telegram', 'github', 'gmail', 'google-drive']);

const TELEGRAM_TOKEN_PATTERN = /^\d{5,16}:[A-Za-z0-9_-]{20,120}$/;
const TELEGRAM_CHAT_ID_PATTERN = /^(?:-?\d{1,20}|@[A-Za-z][A-Za-z0-9_]{3,63})$/;
const GITHUB_TOKEN_PATTERN = /^(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})$/;

export function isLiveApiConnectorId(id) {
  return id === 'telegram' || id === 'github' || id === 'gmail' || id === 'google-drive';
}

export function sanitizeConnectorSecret(text = '', secret = '') {
  let cleaned = typeof text === 'string' ? text : String(text || '');
  if (secret && typeof secret === 'string' && secret.trim().length >= 6) {
    cleaned = cleaned.split(secret.trim()).join('[REDACTED]');
  }
  return cleaned
    .replace(/bot\d{5,16}:[A-Za-z0-9_-]{16,}/g, 'bot[REDACTED]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,})\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED]');
}

export function validateTelegramBotToken(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    return { valid: false, token: '', error: 'يرجى إدخال رمز البوت (Bot Token) من @BotFather أولاً.' };
  }
  if (!TELEGRAM_TOKEN_PATTERN.test(token)) {
    return {
      valid: false,
      token: '',
      error: 'صيغة توكن تليجرام غير صحيحة. يجب أن تكون مثل: 123456789:ABCdef...'
    };
  }
  return { valid: true, token, error: '' };
}

export function validateTelegramSendInput(rawChatId, rawText) {
  const chatId = typeof rawChatId === 'string' ? rawChatId.trim() : String(rawChatId || '').trim();
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!chatId) {
    return { valid: false, chatId: '', text: '', error: 'يرجى إدخال Chat ID أو معرف القناة.' };
  }
  if (!TELEGRAM_CHAT_ID_PATTERN.test(chatId)) {
    return {
      valid: false,
      chatId: '',
      text: '',
      error: 'صيغة Chat ID غير صالحة (أدخل رقماً مثل 123456789 أو @username).'
    };
  }
  if (!text) {
    return { valid: false, chatId, text: '', error: 'يرجى كتابة نص الرسالة المراد إرسالها.' };
  }
  if (text.length > 4000) {
    return { valid: false, chatId, text: '', error: 'نص الرسالة طويل جداً (الحد الأقصى 4000 حرف).' };
  }
  return { valid: true, chatId, text, error: '' };
}

export function validateGitHubToken(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    return { valid: false, token: '', error: 'يرجى إدخال GitHub Personal Access Token أولاً.' };
  }
  if (/\s/.test(token) || token.length < 16 || token.length > 260) {
    return { valid: false, token: '', error: 'صيغة توكن GitHub غير صالحة.' };
  }
  if (!GITHUB_TOKEN_PATTERN.test(token) && token.length < 24) {
    return {
      valid: false,
      token: '',
      error: 'صيغة توكن GitHub غير صحيحة (يبدأ عادةً بـ ghp_ أو github_pat_).'
    };
  }
  return { valid: true, token, error: '' };
}

export function buildTelegramApiUrl(token, method) {
  const cleanToken = encodeURIComponent(String(token || '').trim());
  const cleanMethod = String(method || '').replace(/[^a-zA-Z0-9_]/g, '');
  return `https://api.telegram.org/bot${cleanToken}/${cleanMethod}`;
}

export function parseGmailOverview(profileData, messagesData) {
  const emailAddress = typeof profileData?.emailAddress === 'string'
    ? profileData.emailAddress.trim()
    : '';
  const messagesTotal = Number.isFinite(Number(profileData?.messagesTotal))
    ? Number(profileData.messagesTotal)
    : 0;
  const recentMessageCount = Array.isArray(messagesData?.messages)
    ? messagesData.messages.length
    : 0;
  return {
    emailAddress,
    messagesTotal,
    recentMessageCount
  };
}

export function parseDriveFilesOverview(driveData) {
  const rawFiles = Array.isArray(driveData?.files) ? driveData.files : [];
  const files = rawFiles
    .filter((f) => f && typeof f.name === 'string' && f.name.trim())
    .slice(0, 5)
    .map((f) => ({
      id: typeof f.id === 'string' ? f.id : f.name,
      name: f.name.trim(),
      mimeType: typeof f.mimeType === 'string' ? f.mimeType : ''
    }));
  return {
    files,
    count: files.length
  };
}
