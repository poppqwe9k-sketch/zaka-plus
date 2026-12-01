// Cache for repeated questions, stored on the device in IndexedDB.
// A repeated question gets its answer instantly, without calling the API or using credits.

const DB_NAME = 'zaka-plus-cache';
const STORE = 'answers';
const DB_VERSION = 1;
export const ANSWER_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ANSWER_CACHE_MAX_ENTRIES = 300;
const MAX_ANSWER_CHARS = 60000;

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            const store = db.createObjectStore(STORE, { keyPath: 'key' });
            store.createIndex('createdAt', 'createdAt');
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

/** Normalizes a question so small differences (spaces, punctuation, diacritics, case) still match. */
export function normalizeQuestion(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '') // Arabic diacritics + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[؟?!.,،؛;:"'«»()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function sha256Hex(text) {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback (non-crypto) hash
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return `fallback-${h >>> 0}`;
}

/**
 * Key = question + model tier + language + system instruction + last two messages (context),
 * so a follow-up like "explain more" in a different conversation never reuses a wrong answer.
 */
export async function buildAnswerCacheKey({ question, tier = '', lang = '', systemInstruction = '', context = [] }) {
  const ctx = (Array.isArray(context) ? context : [])
    .slice(-2)
    .map((m) => `${m?.role || ''}:${normalizeQuestion(m?.content || '').slice(0, 500)}`);
  const payload = JSON.stringify({
    q: normalizeQuestion(question),
    tier,
    lang,
    sys: String(systemInstruction || '').trim(),
    ctx
  });
  return sha256Hex(payload);
}

export async function getCachedAnswer(key, now = Date.now()) {
  const db = await openDb();
  if (!db || !key) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => {
        const row = req.result;
        if (!row || typeof row.answer !== 'string' || now - row.createdAt > ANSWER_CACHE_TTL_MS) {
          resolve(null);
          return;
        }
        resolve(row);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function pruneCache(db) {
  return new Promise((resolve) => {
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      const countReq = store.count();
      countReq.onsuccess = () => {
        let extra = countReq.result - ANSWER_CACHE_MAX_ENTRIES;
        if (extra <= 0) {
          resolve();
          return;
        }
        const cursorReq = store.index('createdAt').openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor || extra <= 0) {
            resolve();
            return;
          }
          cursor.delete();
          extra -= 1;
          cursor.continue();
        };
        cursorReq.onerror = () => resolve();
      };
      countReq.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function setCachedAnswer(key, { answer, model = '', sources = [] } = {}) {
  const db = await openDb();
  if (!db || !key || typeof answer !== 'string' || !answer.trim() || answer.length > MAX_ANSWER_CHARS) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({
        key,
        answer,
        model,
        sources: Array.isArray(sources) ? sources.slice(0, 8) : [],
        createdAt: Date.now()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  await pruneCache(db);
}

export async function clearAnswerCache() {
  const db = await openDb();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Only plain text questions are cached (no files, images, video, maps, YouTube, website builder or agent). */
// Questions whose answer changes with time (news, prices, weather, "today"...) are never cached.
const TIME_SENSITIVE = /(اليوم|الآن|هسه|حالياً|حاليا|أخبار|اخبار|خبر|سعر|أسعار|اسعار|الطقس|الجو|درجة الحرارة|مباراة|نتيجة|الساعة كم|كم الساعة|تاريخ اليوم|هذا الأسبوع|\btoday\b|\bnow\b|\bcurrent\b|\blatest\b|\bnews\b|\bprice\b|\bweather\b|\bscore\b|\b20\d\d\b)/i;

export function isCacheableTurn({
  text = '',
  attachmentsCount = 0,
  specialMode = false,
  hasUrl = false,
  isMapsQuery = false
} = {}) {
  return attachmentsCount === 0
    && !specialMode
    && !hasUrl
    && !isMapsQuery
    && !TIME_SENSITIVE.test(String(text || ''));
}
