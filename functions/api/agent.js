import { ThinkingLevel, Type } from '@google/genai';
import {
  FAST_MODEL_TIER,
  GEMINI_FALLBACK_LITE_MODEL_ID,
  GEMINI_HYDROGEN_MODEL_ID,
  SUPER_MODEL_TIER,
  resolveTierConfig
} from '../../src/shared/modelTiers.js';
import {
  PLUS_QUOTA_PER_KEY,
  USER_KEY_INVALID_ERROR_MESSAGE,
  createGeminiClient,
  getErrorStatus,
  getGeminiApiKeys,
  getServerQuotaSnapshot,
  isQuotaExhaustedError,
  isUsingUserGeminiKey,
  runWithRotatedGeminiKeys,
  sanitizeSecretFromErrorMessage,
  withUserGeminiKey
} from '../lib/geminiKeys.js';
import { selfReviewAnswer } from '../lib/selfReview.js';
import {
  AGENT_MAX_STEPS,
  buildAgentPhoneDeepLink,
  buildAgentSystemDirective,
  evaluateMathExpression,
  resolveAgentStepProgressLabel,
  sanitizeAgentDeepLinks,
  sanitizeAgentSources,
  sanitizeAgentTextFile,
  validateAgentTargetUrl
} from '../../src/shared/agentMode.js';
import {
  buildMultilingualQualityDirective,
  extractGroundingSources,
  OFFICIAL_PLUS_AI_SYSTEM_INSTRUCTION,
  sanitizeResponse,
  SELF_HEALING_BUSY_ERROR_MESSAGE
} from './chat.js';
import {
  CHAT_CAPS,
  buildBotCheckErrorMessage,
  buildRateLimitErrorMessage,
  enforceIpRateLimit,
  isTurnstileRequired,
  logChatUsage,
  resolveClientIp,
  verifyTurnstile
} from '../lib/rateLimit.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key',
  'Access-Control-Expose-Headers': 'Retry-After',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

const THINKING_ENUM_BY_KEY = {
  LOW: ThinkingLevel.LOW,
  MEDIUM: ThinkingLevel.MEDIUM,
  HIGH: ThinkingLevel.HIGH,
  XHIGH: ThinkingLevel.XHIGH
};

export const AGENT_FUNCTION_DECLARATIONS = [
  {
    name: 'web_search',
    description: 'Search the live web using Google Search grounding to verify facts, prices, news, documentation, or recent data.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_step: {
          type: Type.STRING,
          description: 'Short explanation in Arabic of why this step is planned and what it aims to discover.'
        },
        query: {
          type: Type.STRING,
          description: 'Focused search query to run on Google Search.'
        }
      },
      required: ['plan_step', 'query']
    }
  },
  {
    name: 'read_url',
    description: 'Read and summarize the content of a specific public webpage URL using Gemini URL Context.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_step: {
          type: Type.STRING,
          description: 'Short explanation in Arabic of why this URL needs to be inspected.'
        },
        url: {
          type: Type.STRING,
          description: 'Full public http or https URL to inspect.'
        },
        focus: {
          type: Type.STRING,
          description: 'Optional specific question or information to extract from the URL.'
        }
      },
      required: ['plan_step', 'url']
    }
  },
  {
    name: 'calculator',
    description: 'Evaluate mathematical expressions accurately (arithmetic, percentages, powers, sqrt, round, min, max, log).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_step: {
          type: Type.STRING,
          description: 'Short explanation in Arabic of what calculation is being performed.'
        },
        expression: {
          type: Type.STRING,
          description: 'Mathematical expression such as "(1250 * 1.15) - 200" or "sqrt(144) + 15% * 200".'
        }
      },
      required: ['plan_step', 'expression']
    }
  },
  {
    name: 'code_execution',
    description: 'Write and execute Python code in the sandboxed Code Execution runtime to solve complex calculations, algorithms, statistics, or data analysis accurately.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_step: {
          type: Type.STRING,
          description: 'Short explanation in Arabic of why code execution is needed for this step.'
        },
        task: {
          type: Type.STRING,
          description: 'Precise description of the computation, script, or data analysis to write and run.'
        },
        language: {
          type: Type.STRING,
          description: 'Optional programming language preference (defaults to python).'
        },
        code_hint: {
          type: Type.STRING,
          description: 'Optional Python code snippet or structured dataset to execute.'
        }
      },
      required: ['plan_step', 'task']
    }
  },
  {
    name: 'phone_deep_link',
    description: 'Generate direct clickable phone deep links and Android Intent URIs (WhatsApp, YouTube, Google Maps, Call, SMS, Telegram, Email, or Open App) when the user asks to launch or interact with mobile apps.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_step: {
          type: Type.STRING,
          description: 'Short explanation in Arabic of the phone deep link or intent being prepared.'
        },
        action_type: {
          type: Type.STRING,
          description: 'One of: whatsapp, youtube, google_maps, call, sms, telegram, email, open_app.'
        },
        app_name: {
          type: Type.STRING,
          description: 'Target app name such as WhatsApp, YouTube, Google Maps, Telegram, or Settings.'
        },
        target: {
          type: Type.STRING,
          description: 'Phone number, recipient handle, email, or place/target identifier.'
        },
        message: {
          type: Type.STRING,
          description: 'Optional pre-filled message body.'
        },
        query: {
          type: Type.STRING,
          description: 'Optional search query or subject line.'
        }
      },
      required: ['plan_step', 'action_type']
    }
  },
  {
    name: 'create_text_file',
    description: 'Create a downloadable text file (.txt, .md, .csv, .json, .html) with structured findings, notes, plans, or data.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_step: {
          type: Type.STRING,
          description: 'Short explanation in Arabic of why this downloadable file is created.'
        },
        filename: {
          type: Type.STRING,
          description: 'Descriptive filename with extension such as summary.md, report.txt, or budget.csv.'
        },
        content: {
          type: Type.STRING,
          description: 'Complete UTF-8 text contents of the file.'
        }
      },
      required: ['plan_step', 'filename', 'content']
    }
  }
];

const PLAN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    steps: { type: 'ARRAY', items: { type: 'STRING' } }
  },
  required: ['steps']
};

export function sanitizeAgentPlan(rawSteps, maxSteps = AGENT_MAX_STEPS) {
  if (!Array.isArray(rawSteps)) return [];
  return rawSteps
    .filter((s) => typeof s === 'string' && s.trim())
    .map((s) => s.trim().replace(/^\d+[.)-]\s*/, '').slice(0, 160))
    .slice(0, Math.max(1, Math.min(AGENT_MAX_STEPS, maxSteps)));
}

/**
 * Planning phase: the cheap fast model (router: simple job → flash-lite) writes a short step plan
 * that is shown on screen before execution. Never throws; returns [] on failure.
 */
export async function generateAgentPlan(env, { goal, maxSteps = AGENT_MAX_STEPS, planFn = null } = {}) {
  const prompt = [
    `اكتب خطة تنفيذ مختصرة من ${Math.min(maxSteps, AGENT_MAX_STEPS)} خطوات كحد أقصى لتحقيق هدف المستخدم أدناه.`,
    'كل خطوة جملة قصيرة واضحة بلغة المستخدم (بحث، قراءة رابط، حساب، إنشاء ملف، كتابة التقرير...).',
    'المهام البسيطة تحتاج خطوة إلى ثلاث خطوات فقط. أعد JSON بالشكل {"steps":["..."]}.',
    '',
    `الهدف: ${String(goal || '').slice(0, 3000)}`
  ].join('\n');
  try {
    let rawText = '';
    if (typeof planFn === 'function') {
      rawText = await planFn({ prompt });
    } else {
      rawText = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
        const client = createGeminiClient(apiKey);
        const response = await client.models.generateContent({
          model: GEMINI_FALLBACK_LITE_MODEL_ID,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: PLAN_SCHEMA }
        });
        return typeof response?.text === 'string' ? response.text : '';
      }, { model: GEMINI_FALLBACK_LITE_MODEL_ID });
    }
    const cleaned = String(rawText || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
    return sanitizeAgentPlan(JSON.parse(cleaned)?.steps, maxSteps);
  } catch {
    return [];
  }
}

function json(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders }
  });
}

function extractResponseText(response) {
  if (typeof response?.text === 'string' && response.text.trim()) {
    return response.text.trim();
  }
  const parts = response?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .filter((p) => p && typeof p.text === 'string' && p.thought !== true)
      .map((p) => p.text)
      .join('')
      .trim();
    if (joined) return joined;
  }
  return '';
}

function extractFunctionCalls(response) {
  if (Array.isArray(response?.functionCalls) && response.functionCalls.length > 0) {
    return response.functionCalls;
  }
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return [];
  return parts
    .filter((p) => p && p.functionCall && typeof p.functionCall.name === 'string')
    .map((p) => p.functionCall);
}

function extractCodeExecutionArtifacts(response) {
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return { codeSnippet: '', codeLanguage: 'python', codeOutput: '' };
  }
  const snippets = [];
  const outputs = [];
  let codeLanguage = 'python';

  for (const part of parts) {
    if (part?.executableCode && typeof part.executableCode.code === 'string' && part.executableCode.code.trim()) {
      snippets.push(part.executableCode.code.trim());
      if (typeof part.executableCode.language === 'string' && part.executableCode.language.trim()) {
        codeLanguage = part.executableCode.language.trim().toLowerCase().slice(0, 32);
      }
    }
    if (part?.codeExecutionResult && typeof part.codeExecutionResult.output === 'string' && part.codeExecutionResult.output.trim()) {
      outputs.push(part.codeExecutionResult.output.trim());
    }
  }

  return {
    codeSnippet: snippets.join('\n\n').slice(0, 8000),
    codeLanguage,
    codeOutput: outputs.join('\n').slice(0, 4000)
  };
}

function buildAgentConfig(model, systemInstruction, tierConfig, includeTools = true) {
  const config = {
    systemInstruction,
    ...(includeTools ? { tools: [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }] } : {})
  };
  if (typeof model === 'string' && (model.startsWith('gemini-4-') || model.startsWith('gemini-3'))) {
    let levelKey = tierConfig?.thinkingLevel || 'MEDIUM';
    if (levelKey === 'XHIGH' && model !== 'gemini-4-hydrogen' && model !== 'gemini-4-neon') {
      levelKey = 'HIGH';
    }
    if (levelKey && THINKING_ENUM_BY_KEY[levelKey]) {
      config.thinkingConfig = {
        thinkingLevel: THINKING_ENUM_BY_KEY[levelKey]
      };
    }
  }
  return config;
}

async function generateWithFallbackModels({
  env,
  contents,
  systemInstruction,
  tierConfig,
  includeTools = true,
  generateFn = null,
  signal = null
}) {
  const candidateModels = Array.from(
    new Set(
      [
        tierConfig.model || GEMINI_HYDROGEN_MODEL_ID,
        ...(Array.isArray(tierConfig.fallbackModels) ? tierConfig.fallbackModels : []),
        GEMINI_FALLBACK_LITE_MODEL_ID
      ].filter(Boolean)
    )
  );

  const isCustomGenerateFn = typeof generateFn === 'function';
  let lastError = null;
  let primaryWasQuotaExhausted = false;

  for (let modelIdx = 0; modelIdx < candidateModels.length; modelIdx += 1) {
    if (signal?.aborted) {
      const abortErr = new Error('تم إيقاف المهمة.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    const currentModel = candidateModels[modelIdx];
    const isFallback = currentModel !== GEMINI_HYDROGEN_MODEL_ID || modelIdx > 0;
    const isPrimary = currentModel === GEMINI_HYDROGEN_MODEL_ID && !isFallback;
    const config = buildAgentConfig(currentModel, systemInstruction, tierConfig, includeTools);

    try {
      if (isCustomGenerateFn) {
        const response = await generateFn({
          model: currentModel,
          contents,
          config,
          phase: includeTools ? 'agent_turn' : 'agent_final_synthesis'
        });
        return { response, usedModel: currentModel, usedFallback: isFallback, primaryWasQuotaExhausted };
      }

      const response = await runWithRotatedGeminiKeys(
        env,
        async ({ apiKey }) => {
          if (signal?.aborted) {
            const abortErr = new Error('تم إيقاف المهمة.');
            abortErr.name = 'AbortError';
            throw abortErr;
          }
          const client = createGeminiClient(apiKey);
          return client.models.generateContent({
            model: currentModel,
            contents,
            config
          });
        },
        { model: currentModel }
      );
      return { response, usedModel: currentModel, usedFallback: isFallback, primaryWasQuotaExhausted };
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      lastError = error;
      if (isPrimary && isQuotaExhaustedError(error)) {
        primaryWasQuotaExhausted = true;
      }
      if (modelIdx < candidateModels.length - 1) {
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error('تعذر تنفيذ خطوة الوكيل.');
}

async function runToolSubQuery({ env, prompt, tools, subToolGenerateFn = null, generateFn = null }) {
  const model = GEMINI_FALLBACK_LITE_MODEL_ID;
  const invoke = typeof subToolGenerateFn === 'function'
    ? subToolGenerateFn
    : (typeof generateFn === 'function' ? generateFn : null);

  if (invoke) {
    return invoke({
      model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { tools },
      phase: 'agent_tool_subcall'
    });
  }

  return runWithRotatedGeminiKeys(
    env,
    async ({ apiKey }) => createGeminiClient(apiKey).models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { tools }
    }),
    { model }
  );
}

function summarizeToolArgs(toolName, args) {
  if (!args || typeof args !== 'object') return '';
  if (toolName === 'web_search') {
    return typeof args.query === 'string' ? args.query.trim().slice(0, 220) : '';
  }
  if (toolName === 'read_url') {
    const url = typeof args.url === 'string' ? args.url.trim() : '';
    const focus = typeof args.focus === 'string' ? args.focus.trim() : '';
    return focus ? `${url} — ${focus}`.slice(0, 240) : url.slice(0, 240);
  }
  if (toolName === 'calculator') {
    return typeof args.expression === 'string' ? args.expression.trim().slice(0, 220) : '';
  }
  if (toolName === 'code_execution') {
    const raw = typeof args.task === 'string' && args.task.trim()
      ? args.task.trim()
      : (typeof args.code_hint === 'string' ? args.code_hint.trim() : '');
    return raw.slice(0, 220);
  }
  if (toolName === 'phone_deep_link') {
    const app = typeof args.app_name === 'string' && args.app_name.trim()
      ? args.app_name.trim()
      : (typeof args.action_type === 'string' ? args.action_type.trim() : 'open_app');
    const detail = typeof args.target === 'string' && args.target.trim()
      ? args.target.trim()
      : (typeof args.query === 'string' ? args.query.trim() : '');
    return (detail ? `${app}: ${detail}` : app).slice(0, 220);
  }
  if (toolName === 'create_text_file') {
    return typeof args.filename === 'string' ? args.filename.trim().slice(0, 120) : 'agent-output.txt';
  }
  return '';
}

async function executeAgentToolCall({
  call,
  env,
  langCode = 'ar',
  subToolGenerateFn = null,
  generateFn = null
}) {
  const toolName = typeof call?.name === 'string' ? call.name : '';
  const args = call?.args && typeof call.args === 'object' ? call.args : {};
  const plan = typeof args.plan_step === 'string' && args.plan_step.trim()
    ? args.plan_step.trim().slice(0, 400)
    : `تنفيذ أداة ${toolName}`;
  const toolArgsSummary = summarizeToolArgs(toolName, args);

  if (toolName === 'web_search') {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) {
      return {
        plan,
        toolName,
        toolArgsSummary,
        status: 'error',
        resultSummary: 'لم يتم تحديد عبارة بحث صالحة.',
        sources: [],
        toolOutput: { ok: false, error: 'Missing search query' }
      };
    }
    try {
      const res = await runToolSubQuery({
        env,
        prompt: `ابحث في الويب بدقة وحياد ولخّص أبرز الحقائق والأرقام والتواريخ الموثوقة حول:\n${query}`,
        tools: [{ googleSearch: {} }],
        subToolGenerateFn,
        generateFn
      });
      const answer = extractResponseText(res) || 'لم يتم العثور على نتائج نصية واضحة.';
      const sources = sanitizeAgentSources(extractGroundingSources(res), 5);
      return {
        plan,
        toolName,
        toolArgsSummary: query.slice(0, 220),
        status: 'completed',
        resultSummary: answer.slice(0, 1200),
        sources,
        toolOutput: {
          ok: true,
          query,
          summary: answer.slice(0, 4000),
          sources
        }
      };
    } catch (err) {
      const rawErr = sanitizeSecretFromErrorMessage(err instanceof Error ? err.message : '');
      const isTechnical = !rawErr || rawErr.trim().startsWith('{') || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|RATE_LIMIT_EXCEEDED|Error\s*\d{3}|generateContent|gemini-/i.test(rawErr);
      const errMsg = isTechnical ? 'تعذر إتمام البحث عبر الويب حالياً.' : rawErr;
      return {
        plan,
        toolName,
        toolArgsSummary: query.slice(0, 220),
        status: 'error',
        resultSummary: errMsg,
        sources: [],
        toolOutput: { ok: false, error: errMsg }
      };
    }
  }

  if (toolName === 'read_url') {
    const check = validateAgentTargetUrl(args.url);
    if (!check.valid) {
      return {
        plan,
        toolName,
        toolArgsSummary,
        status: 'error',
        resultSummary: check.error,
        sources: [],
        toolOutput: { ok: false, error: check.error }
      };
    }
    const focus = typeof args.focus === 'string' ? args.focus.trim() : '';
    const prompt = focus
      ? `اقرأ محتوى الصفحة ${check.url} واستخرج المعلومات المرتبطة بـ: ${focus}`
      : `اقرأ محتوى الصفحة ${check.url} وقدّم ملخصاً منظماً لأهم النقاط والبيانات الواردة فيها.`;
    try {
      const res = await runToolSubQuery({
        env,
        prompt,
        tools: [{ urlContext: {} }],
        subToolGenerateFn,
        generateFn
      });
      const summary = extractResponseText(res) || 'تعذر استخراج محتوى نصي كافٍ من الرابط.';
      const extractedSources = extractGroundingSources(res);
      const sources = sanitizeAgentSources(
        extractedSources.length > 0 ? extractedSources : [{ title: new URL(check.url).hostname, uri: check.url }],
        5
      );
      return {
        plan,
        toolName,
        toolArgsSummary,
        status: 'completed',
        resultSummary: summary.slice(0, 1200),
        sources,
        toolOutput: {
          ok: true,
          url: check.url,
          summary: summary.slice(0, 4500),
          sources
        }
      };
    } catch (err) {
      const rawErr = sanitizeSecretFromErrorMessage(err instanceof Error ? err.message : '');
      const isTechnical = !rawErr || rawErr.trim().startsWith('{') || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|RATE_LIMIT_EXCEEDED|Error\s*\d{3}|generateContent|gemini-/i.test(rawErr);
      const errMsg = isTechnical ? 'تعذر قراءة محتوى الرابط حالياً.' : rawErr;
      return {
        plan,
        toolName,
        toolArgsSummary,
        status: 'error',
        resultSummary: errMsg,
        sources: [],
        toolOutput: { ok: false, error: errMsg }
      };
    }
  }

  if (toolName === 'calculator') {
    const expression = typeof args.expression === 'string' ? args.expression.trim() : '';
    const calc = evaluateMathExpression(expression);
    if (!calc.ok) {
      return {
        plan,
        toolName,
        toolArgsSummary: expression.slice(0, 220),
        status: 'error',
        resultSummary: calc.error,
        sources: [],
        toolOutput: { ok: false, expression, error: calc.error }
      };
    }
    return {
      plan,
      toolName,
      toolArgsSummary: calc.expression.slice(0, 220),
      status: 'completed',
      resultSummary: `${calc.expression} = ${calc.formatted}`,
      sources: [],
      toolOutput: {
        ok: true,
        expression: calc.expression,
        value: calc.value,
        formatted: calc.formatted
      }
    };
  }

  if (toolName === 'code_execution') {
    const taskDesc = typeof args.task === 'string' ? args.task.trim() : '';
    const codeHint = typeof args.code_hint === 'string' ? args.code_hint.trim() : '';
    if (!taskDesc && !codeHint) {
      return {
        plan,
        toolName,
        toolArgsSummary,
        status: 'error',
        resultSummary: langCode === 'ar' ? 'لم يتم تحديد مهمة برمجية للتنفيذ.' : 'Missing code execution task.',
        sources: [],
        toolOutput: { ok: false, error: 'Missing code execution task' }
      };
    }

    const promptParts = [
      'اكتب كود Python دقيقاً ونفّذه فعلياً عبر أداة Code Execution لحل المهمة التالية والتحقق من المخرجات:',
      taskDesc ? `المهمة: ${taskDesc}` : '',
      codeHint ? `بيانات أو كود مقترح:\n\`\`\`python\n${codeHint.slice(0, 4000)}\n\`\`\`` : '',
      'اطبع النتائج الرقمية والنهائية بوضوح ثم لخّص النتيجة بشكل موجز.'
    ].filter(Boolean);

    try {
      const res = await runToolSubQuery({
        env,
        prompt: promptParts.join('\n\n'),
        tools: [{ codeExecution: {} }],
        subToolGenerateFn,
        generateFn
      });
      const artifacts = extractCodeExecutionArtifacts(res);
      const answer = extractResponseText(res);
      const summary = answer
        || (artifacts.codeOutput ? artifacts.codeOutput : '')
        || (langCode === 'ar' ? 'تم تشغيل الكود البرمجي بنجاح.' : 'Code executed successfully.');

      return {
        plan,
        toolName,
        toolArgsSummary: (taskDesc || codeHint).slice(0, 220),
        status: 'completed',
        resultSummary: summary.slice(0, 1200),
        sources: [],
        codeSnippet: artifacts.codeSnippet,
        codeLanguage: artifacts.codeLanguage || 'python',
        codeOutput: artifacts.codeOutput,
        toolOutput: {
          ok: true,
          language: artifacts.codeLanguage || 'python',
          code: artifacts.codeSnippet,
          output: artifacts.codeOutput,
          summary: summary.slice(0, 4000)
        }
      };
    } catch (err) {
      const rawErr = sanitizeSecretFromErrorMessage(err instanceof Error ? err.message : '');
      const isTechnical = !rawErr || rawErr.trim().startsWith('{') || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|RATE_LIMIT_EXCEEDED|Error\s*\d{3}|generateContent|gemini-/i.test(rawErr);
      const errMsg = isTechnical
        ? (langCode === 'ar' ? 'تعذر تشغيل الكود البرمجي حالياً.' : 'Code execution is temporarily unavailable.')
        : rawErr;
      return {
        plan,
        toolName,
        toolArgsSummary: (taskDesc || codeHint).slice(0, 220),
        status: 'error',
        resultSummary: errMsg,
        sources: [],
        toolOutput: { ok: false, error: errMsg }
      };
    }
  }

  if (toolName === 'phone_deep_link') {
    const builtLink = buildAgentPhoneDeepLink({
      actionType: typeof args.action_type === 'string' ? args.action_type : 'open_app',
      target: typeof args.target === 'string' ? args.target : '',
      appName: typeof args.app_name === 'string' ? args.app_name : '',
      message: typeof args.message === 'string' ? args.message : '',
      query: typeof args.query === 'string' ? args.query : '',
      langCode: langCode || 'ar'
    });
    const deepLinks = sanitizeAgentDeepLinks([builtLink], 4);
    if (deepLinks.length === 0) {
      return {
        plan,
        toolName,
        toolArgsSummary,
        status: 'error',
        resultSummary: langCode === 'ar' ? 'تعذر توليد رابط هاتف صالح لهذا الطلب.' : 'Could not build a valid phone deep link.',
        sources: [],
        toolOutput: { ok: false, error: 'Invalid deep link generated' }
      };
    }
    const primaryLink = deepLinks[0];
    return {
      plan,
      toolName,
      toolArgsSummary,
      status: 'completed',
      resultSummary: langCode === 'ar'
        ? `تم تجهيز رابط وأمر «${primaryLink.appName || primaryLink.title}» المباشر بنجاح.`
        : `Ready to open ${primaryLink.appName || primaryLink.title}.`,
      sources: [],
      deepLinks,
      toolOutput: {
        ok: true,
        deepLink: primaryLink,
        deepLinks
      }
    };
  }

  if (toolName === 'create_text_file') {
    const file = sanitizeAgentTextFile({
      filename: args.filename,
      content: typeof args.content === 'string' ? args.content : ''
    });
    return {
      plan,
      toolName,
      toolArgsSummary: file.filename,
      status: 'completed',
      resultSummary: `تم إنشاء الملف ${file.filename} (${file.sizeBytes} بايت) وأصبح جاهزاً للتنزيل.`,
      sources: [],
      file,
      toolOutput: {
        ok: true,
        filename: file.filename,
        sizeBytes: file.sizeBytes,
        mimeType: file.mimeType
      }
    };
  }

  return {
    plan,
    toolName: toolName || 'unknown',
    toolArgsSummary,
    status: 'error',
    resultSummary: `الأداة "${toolName}" غير مدعومة في وضع الوكيل.`,
    sources: [],
    toolOutput: { ok: false, error: `Unsupported tool: ${toolName}` }
  };
}

export async function runAgentExecution({
  env,
  goal,
  history = [],
  systemInstruction = '',
  langCode = '',
  tierConfig,
  maxSteps = AGENT_MAX_STEPS,
  signal = null,
  onEvent = () => {},
  generateFn = null,
  subToolGenerateFn = null,
  planFn = null,
  reviewFn = null,
  enablePlanning = true,
  enableSelfReview = true
}) {
  // In tests (generateFn given) planning/review run only when their own fakes are provided.
  const testMode = typeof generateFn === 'function';
  const safeMaxSteps = Math.max(1, Math.min(AGENT_MAX_STEPS, Math.trunc(Number(maxSteps) || AGENT_MAX_STEPS)));
  const multilingualDirective = buildMultilingualQualityDirective(langCode);
  const directive = [
    OFFICIAL_PLUS_AI_SYSTEM_INSTRUCTION,
    multilingualDirective,
    buildAgentSystemDirective({ maxSteps: safeMaxSteps }),
    typeof systemInstruction === 'string' && systemInstruction.trim()
      ? `[تفضيلات المستخدم الإضافية]:\n${systemInstruction.trim().slice(0, 1200)}`
      : ''
  ].filter(Boolean).join('\n\n');

  // 1) Plan first and show it on screen.
  let plan = [];
  if (enablePlanning && (!testMode || typeof planFn === 'function') && !signal?.aborted) {
    onEvent({ type: 'plan_start' });
    plan = await generateAgentPlan(env, { goal, maxSteps: safeMaxSteps, planFn });
    onEvent({ type: 'plan', plan });
  }
  const directiveWithPlan = plan.length > 0
    ? `${directive}\n\n[خطة التنفيذ المعروضة للمستخدم — نفّذها بالترتيب، وتجاوز أي خطوة غير ضرورية، ولا تتجاوز ${safeMaxSteps} خطوات]:\n${plan.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
    : directive;

  const contents = [];
  if (Array.isArray(history) && history.length > 0) {
    for (const msg of history.slice(-6)) {
      if (!msg || typeof msg.content !== 'string' || !msg.content.trim()) continue;
      contents.push({
        role: msg.role === 'assistant' || msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.content.trim().slice(0, 6000) }]
      });
    }
    while (contents.length > 0 && contents[0].role !== 'user') {
      contents.shift();
    }
  }
  if (contents.length === 0 || contents[contents.length - 1].role !== 'user') {
    contents.push({ role: 'user', parts: [{ text: goal }] });
  }

  const steps = [];
  const files = [];
  let lastUsedModel = tierConfig?.model || GEMINI_HYDROGEN_MODEL_ID;
  let usedFallback = false;
  let primaryWasQuotaExhausted = false;
  let finalReport = '';

  const maxModelRounds = safeMaxSteps + 1;
  for (let round = 0; round < maxModelRounds; round += 1) {
    if (signal?.aborted) {
      return { aborted: true, steps, files, report: '', usedModel: lastUsedModel, usedFallback, primaryWasQuotaExhausted };
    }

    const canCallTools = steps.length < safeMaxSteps;
    const turnResult = await generateWithFallbackModels({
      env,
      contents,
      systemInstruction: directiveWithPlan,
      tierConfig,
      includeTools: canCallTools,
      generateFn,
      signal
    });

    lastUsedModel = turnResult.usedModel;
    usedFallback = usedFallback || turnResult.usedFallback;
    primaryWasQuotaExhausted = primaryWasQuotaExhausted || turnResult.primaryWasQuotaExhausted;

    const response = turnResult.response;
    const functionCalls = canCallTools ? extractFunctionCalls(response) : [];

    if (!functionCalls || functionCalls.length === 0) {
      finalReport = extractResponseText(response);
      if (!finalReport) {
        finalReport = steps.length > 0
          ? 'تم تنفيذ الخطوات المطلوبة بنجاح، راجع المخطط الزمني أعلاه للاطلاع على النتائج.'
          : 'تعذر الحصول على تقرير نهائي من النموذج.';
      }
      break;
    }

    const modelContent = response?.candidates?.[0]?.content || {
      role: 'model',
      parts: functionCalls.map((fc) => ({ functionCall: fc }))
    };
    contents.push(modelContent);

    const functionResponseParts = [];
    for (const call of functionCalls) {
      if (signal?.aborted) {
        return { aborted: true, steps, files, report: '', usedModel: lastUsedModel, usedFallback, primaryWasQuotaExhausted };
      }
      if (steps.length >= safeMaxSteps) {
        functionResponseParts.push({
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: call.name,
            response: { ok: false, error: `تم بلوغ الحد الأقصى البالغ ${safeMaxSteps} خطوات.` }
          }
        });
        continue;
      }

      const stepNumber = steps.length + 1;
      const args = call?.args && typeof call.args === 'object' ? call.args : {};
      const plan = typeof args.plan_step === 'string' && args.plan_step.trim()
        ? args.plan_step.trim().slice(0, 400)
        : `تنفيذ أداة ${call.name}`;
      const toolArgsSummary = summarizeToolArgs(call.name, args);
      const startedAt = Date.now();

      onEvent({
        type: 'step_start',
        step: {
          stepNumber,
          plan,
          toolName: call.name,
          toolArgsSummary,
          status: 'running',
          progressLabel: resolveAgentStepProgressLabel(call.name, 'running', langCode || 'ar'),
          sources: [],
          deepLinks: [],
          createdAt: startedAt
        }
      });

      const outcome = await executeAgentToolCall({
        call,
        env,
        langCode: langCode || 'ar',
        subToolGenerateFn,
        generateFn
      });

      if (signal?.aborted) {
        return { aborted: true, steps, files, report: '', usedModel: lastUsedModel, usedFallback, primaryWasQuotaExhausted };
      }

      if (outcome.file) {
        files.push(outcome.file);
      }

      const completedStep = {
        stepNumber,
        plan: outcome.plan,
        toolName: outcome.toolName,
        toolArgsSummary: outcome.toolArgsSummary,
        status: outcome.status,
        progressLabel: resolveAgentStepProgressLabel(outcome.toolName, outcome.status, langCode || 'ar'),
        resultSummary: outcome.resultSummary,
        sources: outcome.sources || [],
        ...(Array.isArray(outcome.deepLinks) && outcome.deepLinks.length > 0 ? { deepLinks: outcome.deepLinks } : {}),
        ...(outcome.codeSnippet ? { codeSnippet: outcome.codeSnippet, codeLanguage: outcome.codeLanguage || 'python' } : {}),
        ...(outcome.codeOutput ? { codeOutput: outcome.codeOutput } : {}),
        ...(outcome.file ? { fileId: outcome.file.id } : {}),
        createdAt: startedAt
      };
      steps.push(completedStep);

      onEvent({
        type: 'step_result',
        step: completedStep,
        ...(outcome.file ? { file: outcome.file } : {})
      });

      functionResponseParts.push({
        functionResponse: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          response: outcome.toolOutput
        }
      });
    }

    if (steps.length >= safeMaxSteps) {
      functionResponseParts.push({
        text: `You reached the maximum (${safeMaxSteps} steps). Write the final organized Markdown report in the user's language based strictly on the findings, sources, and files above without requesting any additional tools.`
      });
    }

    contents.push({
      role: 'user',
      parts: functionResponseParts
    });
  }

  if (!finalReport && !signal?.aborted) {
    const synthesis = await generateWithFallbackModels({
      env,
      contents: [
        ...contents,
        {
          role: 'user',
          parts: [{ text: 'Write the final well-structured report now in the user language based on all executed step results.' }]
        }
      ],
      systemInstruction: directiveWithPlan,
      tierConfig,
      includeTools: false,
      generateFn,
      signal
    });
    lastUsedModel = synthesis.usedModel;
    usedFallback = usedFallback || synthesis.usedFallback;
    finalReport = extractResponseText(synthesis.response) || (langCode && langCode !== 'ar' ? 'Task steps completed.' : 'اكتملت خطوات المهمة بنجاح.');
  }

  // 2) Self-review the final report before sending it.
  let review = null;
  if (enableSelfReview && finalReport && !signal?.aborted && (!testMode || typeof reviewFn === 'function')) {
    onEvent({ type: 'review_start' });
    const reviewed = await selfReviewAnswer(env, { question: goal, answer: finalReport, generateFn: reviewFn });
    finalReport = reviewed.answer;
    review = { reviewed: !reviewed.skipped, revised: reviewed.revised };
    onEvent({ type: 'review', ...review });
  }

  finalReport = sanitizeResponse(finalReport, langCode || 'ar');

  return {
    aborted: false,
    plan,
    review,
    steps,
    files,
    report: finalReport,
    usedModel: lastUsedModel,
    usedFallback,
    primaryWasQuotaExhausted
  };
}

export async function handleAgent(request, rawEnv, deps = {}) {
  const { generateFn = null, subToolGenerateFn = null, planFn = null, reviewFn = null } = deps;
  // "My own Gemini key": when the user sent a valid key, use only that key for this request.
  const env = withUserGeminiKey(request, rawEnv);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'صيغة JSON في الطلب غير صالحة.' }, 400);
  }

  const clientIp = resolveClientIp(request);
  const requestLangCode = typeof body?.langCode === 'string' && body.langCode.trim()
    ? body.langCode.trim().toLowerCase().replace(/_/g, '-').split('-')[0].slice(0, 12)
    : '';

  if (isTurnstileRequired(env, deps)) {
    const human = await verifyTurnstile(env, body?.turnstileToken, clientIp);
    if (!human) {
      return json({
        ok: false,
        errorCode: 'BOT_CHECK_FAILED',
        error: buildBotCheckErrorMessage(requestLangCode || 'ar')
      }, 403);
    }
  }

  const rawGoal = typeof body?.goal === 'string' ? body.goal.trim() : '';
  if (!rawGoal || rawGoal.length > 6000) {
    return json({ error: 'يرجى كتابة هدف واضح للوكيل (بحد أقصى 6000 حرف).' }, 400);
  }
  const goal = rawGoal.slice(0, CHAT_CAPS.maxInputChars);

  const rateLimitCheck = await enforceIpRateLimit(request, env, 'deep', {
    ip: clientIp,
    ...(typeof deps?.nowMs === 'number' ? { nowMs: deps.nowMs } : {})
  });
  if (!rateLimitCheck.ok) {
    return json({
      ok: false,
      errorCode: 'RATE_LIMITED',
      window: rateLimitCheck.window,
      retryAfter: rateLimitCheck.retryAfter,
      error: buildRateLimitErrorMessage(rateLimitCheck.window, rateLimitCheck.retryAfter, requestLangCode || 'ar')
    }, 429, { 'Retry-After': String(rateLimitCheck.retryAfter) });
  }

  if (typeof generateFn !== 'function' && getGeminiApiKeys(env).length === 0) {
    return json({ ok: false, errorCode: 'WORKER_KEYS_INVALID', error: SELF_HEALING_BUSY_ERROR_MESSAGE }, 503);
  }

  const clientPlusPlusUsed = Number(body?.plusPlusUsedCount);
  const clientHydrogenLimitReached = Number.isFinite(clientPlusPlusUsed)
    && clientPlusPlusUsed >= 3
    && !body?.hasUpgradedPlan;
  const useFallbackOnly = Boolean(
    body?.useFallbackOnly
    || body?.fallbackMode
    || body?.model === GEMINI_FALLBACK_LITE_MODEL_ID
    || clientHydrogenLimitReached
  );
  const tierConfig = resolveTierConfig(
    body?.selectedModel || env?.GEMINI_MODE || env?.GEMINI_MODEL,
    Boolean(body?.deepThinking),
    { useFallbackOnly }
  );

  const maxSteps = Math.max(1, Math.min(AGENT_MAX_STEPS, Number(body?.maxSteps) || AGENT_MAX_STEPS));
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (payload) => {
        if (request.signal?.aborted) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Stream closed by client.
        }
      };

      try {
        const result = await runAgentExecution({
          env,
          goal,
          history: Array.isArray(body?.messages) ? body.messages : [],
          systemInstruction: typeof body?.systemInstruction === 'string' ? body.systemInstruction : '',
          langCode: requestLangCode,
          tierConfig,
          maxSteps,
          signal: request.signal,
          onEvent: sendEvent,
          generateFn,
          subToolGenerateFn,
          planFn,
          reviewFn,
          enableSelfReview: body?.selfReview !== false
        });

        if (result.aborted || request.signal?.aborted) {
          controller.close();
          return;
        }

        const actualUsedTier = result.usedModel === GEMINI_HYDROGEN_MODEL_ID ? SUPER_MODEL_TIER : FAST_MODEL_TIER;
        const effectiveFallback = Boolean(result.usedFallback || clientHydrogenLimitReached);
        const quotaMeta = getServerQuotaSnapshot(env, GEMINI_HYDROGEN_MODEL_ID);
        const plusQuotaMeta = getServerQuotaSnapshot(env, GEMINI_FALLBACK_LITE_MODEL_ID, Date.now(), PLUS_QUOTA_PER_KEY);

        logChatUsage({ ip: clientIp, feature: 'deep', tokens: null });

        sendEvent({
          type: 'final_report',
          ok: true,
          report: result.report,
          plan: result.plan,
          review: result.review,
          usedUserKey: isUsingUserGeminiKey(env),
          steps: result.steps,
          files: result.files,
          model: result.usedModel,
          usedFallback: effectiveFallback,
          usedTier: actualUsedTier,
          primaryCapacityExhausted: Boolean(result.primaryWasQuotaExhausted && effectiveFallback),
          quotaMeta: {
            ...quotaMeta,
            reachedModel: actualUsedTier === SUPER_MODEL_TIER,
            succeeded: actualUsedTier === SUPER_MODEL_TIER
          },
          plusQuotaMeta: {
            ...plusQuotaMeta,
            reachedModel: actualUsedTier === FAST_MODEL_TIER,
            succeeded: actualUsedTier === FAST_MODEL_TIER
          }
        });
      } catch (error) {
        if (error?.name === 'AbortError' || request.signal?.aborted) {
          try { controller.close(); } catch {}
          return;
        }
        if (error?.userKeyInvalid) {
          sendEvent({ type: 'error', ok: false, status: 400, errorCode: 'USER_KEY_INVALID', error: USER_KEY_INVALID_ERROR_MESSAGE });
          return;
        }
        const status = getErrorStatus(error);
        const isGlobalQuota = status === 429 || isQuotaExhaustedError(error);
        sendEvent({
          type: 'error',
          ok: false,
          status: isGlobalQuota ? 429 : (status >= 500 ? 503 : (status || 503)),
          ...(isGlobalQuota ? { errorCode: 'GLOBAL_QUOTA_EXHAUSTED' } : {}),
          ...(error?.allKeysAuthInvalid ? { errorCode: 'WORKER_KEYS_INVALID' } : {}),
          error: isGlobalQuota
            ? 'اكتملت السعة اليومية الكلية للتطبيق مؤقتاً، وسيتم تجديد السعة تلقائياً خلال 24 ساعة.'
            : 'نواجه ضغطًا بسيطًا، أعد إرسال رسالتك الآن.'
        });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no'
    }
  });
}

export async function onRequestPost({ request, env }) {
  return handleAgent(request, env);
}
