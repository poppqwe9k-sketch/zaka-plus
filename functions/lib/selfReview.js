// Self-review: before the answer is sent, a cheap fast model checks it for mistakes,
// missing parts or a wrong language, and returns a corrected version only when needed.
import { GEMINI_FALLBACK_LITE_MODEL_ID } from '../../src/shared/modelTiers.js';
import { createGeminiClient, runWithRotatedGeminiKeys } from './geminiKeys.js';

export const SELF_REVIEW_MODEL_ID = GEMINI_FALLBACK_LITE_MODEL_ID;
const REVIEW_TIMEOUT_MS = 20000;
const MAX_REVIEW_INPUT_CHARS = 24000;

const REVIEW_SCHEMA = {
  type: 'OBJECT',
  properties: {
    verdict: { type: 'STRING', enum: ['ok', 'revise'] },
    issues: { type: 'ARRAY', items: { type: 'STRING' } },
    answer: { type: 'STRING' }
  },
  required: ['verdict']
};

function buildReviewPrompt(question, answer) {
  return [
    'أنت مراجع جودة صارم. راجع إجابة المساعد على سؤال المستخدم قبل إرسالها.',
    'افحص: الأخطاء الواقعية أو الحسابية الواضحة، الأجزاء الناقصة من السؤال، أخطاء الكود الواضحة، وأن لغة الإجابة نفس لغة السؤال.',
    'إذا كانت الإجابة جيدة أعد {"verdict":"ok"} فقط.',
    'إذا احتاجت تصحيحاً أعد {"verdict":"revise","issues":[...],"answer":"<الإجابة الكاملة المصححة بنفس الأسلوب والتنسيق>"}.',
    'لا تختصر الإجابة ولا تضف مقدمات عن المراجعة. لا تغيّر إجابة صحيحة لمجرد تحسين الأسلوب.',
    '',
    '### سؤال المستخدم',
    String(question || '').slice(0, 6000),
    '',
    '### إجابة المساعد',
    String(answer || '').slice(0, MAX_REVIEW_INPUT_CHARS)
  ].join('\n');
}

export function parseReviewResult(rawText, originalAnswer) {
  const original = String(originalAnswer || '');
  try {
    const cleaned = String(rawText || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
    const parsed = JSON.parse(cleaned);
    if (parsed?.verdict !== 'revise') return { answer: original, revised: false, issues: [] };
    const candidate = typeof parsed.answer === 'string' ? parsed.answer.trim() : '';
    // Safety: never accept an empty or drastically shortened answer.
    if (!candidate || candidate.length < Math.min(original.length * 0.5, 400)) {
      return { answer: original, revised: false, issues: [] };
    }
    const issues = Array.isArray(parsed.issues)
      ? parsed.issues.filter((i) => typeof i === 'string').map((i) => i.slice(0, 200)).slice(0, 5)
      : [];
    return { answer: candidate, revised: true, issues };
  } catch {
    return { answer: original, revised: false, issues: [] };
  }
}

/**
 * Never throws: on any failure or timeout the original answer is returned.
 * generateFn (optional, for tests): async ({ prompt }) => text
 */
export async function selfReviewAnswer(env, { question, answer, generateFn = null } = {}) {
  const original = String(answer || '');
  if (!original.trim() || !String(question || '').trim()) {
    return { answer: original, revised: false, issues: [], skipped: true };
  }
  const prompt = buildReviewPrompt(question, original);
  const run = async () => {
    if (typeof generateFn === 'function') return generateFn({ prompt });
    return runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
      const client = createGeminiClient(apiKey);
      const response = await client.models.generateContent({
        model: SELF_REVIEW_MODEL_ID,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: REVIEW_SCHEMA
        }
      });
      return typeof response?.text === 'string' ? response.text : '';
    }, { model: SELF_REVIEW_MODEL_ID });
  };
  try {
    const rawText = await Promise.race([
      run(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('review-timeout')), REVIEW_TIMEOUT_MS))
    ]);
    return parseReviewResult(rawText, original);
  } catch {
    return { answer: original, revised: false, issues: [], skipped: true };
  }
}
