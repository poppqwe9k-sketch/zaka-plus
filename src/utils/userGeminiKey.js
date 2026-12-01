// "My own Gemini key": stored only on this device, sent to our own server with each chat/agent request,
// used instead of the app's shared keys, and never stored on the server.

const STORAGE_KEY = 'zaka-plus-user-gemini-key';
export const USER_GEMINI_KEY_HEADER = 'X-User-Gemini-Key';
const KEY_PATTERN = /^AIza[0-9A-Za-z_-]{30,}$/;

export function isValidGeminiKeyFormat(value) {
  return KEY_PATTERN.test(String(value || '').trim());
}

export function loadUserGeminiKey() {
  try {
    const value = localStorage.getItem(STORAGE_KEY) || '';
    return isValidGeminiKeyFormat(value) ? value : '';
  } catch {
    return '';
  }
}

export function saveUserGeminiKey(value) {
  const trimmed = String(value || '').trim();
  if (!isValidGeminiKeyFormat(trimmed)) return false;
  try {
    localStorage.setItem(STORAGE_KEY, trimmed);
    return true;
  } catch {
    return false;
  }
}

export function clearUserGeminiKey() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function maskGeminiKey(value) {
  const v = String(value || '');
  return v.length > 10 ? `${v.slice(0, 6)}••••${v.slice(-4)}` : '';
}

export function buildUserKeyHeaders(key) {
  return key ? { [USER_GEMINI_KEY_HEADER]: key } : {};
}
