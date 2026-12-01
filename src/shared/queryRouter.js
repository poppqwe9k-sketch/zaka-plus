// Smart router: simple questions go to the fast/cheap model (flash-lite),
// complex ones go to the strong model. Pure heuristics, no extra API call.

import { FAST_MODEL_TIER, SUPER_MODEL_TIER } from './modelTiers.js';

const COMPLEX_PATTERNS = [
  // Code & debugging
  /```|function\s*\(|=>|\bclass\s+\w|\bimport\s+\w|\bconst\s+\w|<\/?[a-z]+[^>]*>/i,
  /\b(code|debug|bug|error|exception|stack ?trace|refactor|algorithm|regex|sql|api|deploy|compile)\b/i,
  /(كود|برمج|برنامج|خوارزمي|دالة|خطأ برمجي|اكتب سكربت|سكريبت|ديبك|استعلام)/,
  // Deep reasoning / analysis / long writing
  /\b(analy[sz]e|compare|explain in detail|step by step|prove|derive|strategy|plan|essay|research|pros and cons|optimi[sz]e)\b/i,
  /(حلل|تحليل|قارن|مقارنة|اشرح بالتفصيل|بالتفصيل|خطوة بخطوة|برهن|اثبت|أثبت|استنتج|استراتيجية|خطة|مقال|بحث|إيجابيات وسلبيات|ايجابيات وسلبيات|لماذا|ليش|شلون أسوي|كيف أبني|صمم|تصميم)/,
  // Math beyond a single operation
  /(\d+\s*[-+*/^×÷]\s*\d+.*[-+*/^×÷=])|\b(integral|derivative|equation|matrix|probability)\b|(تكامل|اشتقاق|مشتقة|معادلة|مصفوفة|احتمال)/i
];

const SIMPLE_PATTERNS = [
  /^(hi|hello|hey|thanks|thank you|ok|okay|good (morning|night))\b/i,
  /^(مرحبا|هلو|هلا|السلام عليكم|شكرا|شكراً|تسلم|اوك|تمام|صباح الخير|مساء الخير|شلونك|كيفك)/
];

export const ROUTER_LONG_TEXT_CHARS = 280;

/**
 * @returns {{ tier: string, complex: boolean, reason: string }}
 */
export function classifyQuery({
  text = '',
  attachmentsCount = 0,
  deepThinking = false,
  specialMode = false
} = {}) {
  const value = typeof text === 'string' ? text.trim() : '';
  const complex = (reason) => ({ tier: SUPER_MODEL_TIER, complex: true, reason });
  const simple = (reason) => ({ tier: FAST_MODEL_TIER, complex: false, reason });

  if (deepThinking) return complex('deep-thinking');
  if (specialMode) return complex('special-mode');
  if (attachmentsCount > 0) return complex('attachments');
  if (!value) return simple('empty');
  if (value.length <= 40 && SIMPLE_PATTERNS.some((re) => re.test(value))) return simple('greeting');
  if (value.length >= ROUTER_LONG_TEXT_CHARS) return complex('long');
  if (value.split('\n').filter((l) => l.trim()).length >= 4) return complex('multi-line');
  if (COMPLEX_PATTERNS.some((re) => re.test(value))) return complex('pattern');
  return simple('short');
}
