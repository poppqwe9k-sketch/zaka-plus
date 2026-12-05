import { ThinkingLevel, Type } from '@google/genai';
import {
  GEMINI_BACKUP_LITE_MODEL_ID,
  GEMINI_FALLBACK_LITE_MODEL_ID,
  GEMINI_HYDROGEN_MODEL_ID
} from '../../src/shared/modelTiers.js';
import {
  createGeminiClient,
  getErrorStatus,
  getGeminiApiKeys,
  isUsingUserGeminiKey,
  rotateGeminiKeys,
  markGeminiKeyCooldown,
  rememberSuccessfulGeminiKey,
  USER_KEY_INVALID_ERROR_MESSAGE,
  withUserGeminiKey
} from '../lib/geminiKeys.js';
import {
  OFFICIAL_PLUS_AI_SYSTEM_INSTRUCTION,
  SELF_HEALING_BUSY_ERROR_MESSAGE,
  buildMultilingualQualityDirective,
  sanitizeResponse
} from './chat.js';
import {
  CHAT_CAPS,
  buildBotCheckErrorMessage,
  buildRateLimitErrorMessage,
  enforceIpRateLimit,
  isTurnstileRequired,
  resolveClientIp,
  verifyTurnstile
} from '../lib/rateLimit.js';
import { buildAndroidIntentCommand } from '../../src/shared/phoneControl.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key',
  'Access-Control-Expose-Headers': 'Retry-After',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

export const PHONE_CONTROL_FUNCTION_DECLARATIONS = [
  {
    name: 'open_app',
    description: 'Open an installed Android application on the phone by app name or package hint.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app_name: {
          type: Type.STRING,
          description: 'Human-readable application name (e.g., WhatsApp, Camera, YouTube, Settings, واتساب).'
        },
        package_hint: {
          type: Type.STRING,
          description: 'Optional Android package identifier such as com.whatsapp or com.android.settings.'
        },
        action_reason: {
          type: Type.STRING,
          description: 'Short human-readable explanation of the requested action in the user language.'
        }
      },
      required: ['app_name', 'action_reason']
    }
  },
  {
    name: 'send_message',
    description: 'Prepare an outgoing SMS, WhatsApp, or Telegram message to a recipient on the phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipient: {
          type: Type.STRING,
          description: 'Recipient contact name or phone number.'
        },
        platform: {
          type: Type.STRING,
          description: 'Messaging app to use: sms, whatsapp, or telegram.'
        },
        message_text: {
          type: Type.STRING,
          description: 'Exact text body of the message to send.'
        },
        action_reason: {
          type: Type.STRING,
          description: 'Short explanation of the outgoing message for user confirmation.'
        }
      },
      required: ['recipient', 'platform', 'message_text', 'action_reason']
    }
  },
  {
    name: 'set_alarm',
    description: 'Create an alarm on the Android Clock app at a specified hour and minute.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        hour: {
          type: Type.INTEGER,
          description: '24-hour value from 0 to 23.'
        },
        minute: {
          type: Type.INTEGER,
          description: 'Minute value from 0 to 59.'
        },
        label: {
          type: Type.STRING,
          description: 'Optional alarm label or title.'
        },
        repeat_days: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional weekday names to repeat (e.g., Monday, Tuesday).'
        },
        action_reason: {
          type: Type.STRING,
          description: 'Short explanation of the alarm to display before user approval.'
        }
      },
      required: ['hour', 'minute', 'action_reason']
    }
  },
  {
    name: 'change_device_setting',
    description: 'Change or open a device hardware/system setting on the Android phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        setting_key: {
          type: Type.STRING,
          description: 'Setting key: wifi, bluetooth, dnd, brightness, volume, airplane_mode, flashlight, or location.'
        },
        value: {
          type: Type.STRING,
          description: 'Target state or level such as on, off, toggle, 50%, or high.'
        },
        action_reason: {
          type: Type.STRING,
          description: 'Short explanation of the setting change for user confirmation.'
        }
      },
      required: ['setting_key', 'value', 'action_reason']
    }
  },
  {
    name: 'place_call',
    description: 'Open the Android phone dialer for a contact name or phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phone_or_contact: {
          type: Type.STRING,
          description: 'Contact name or telephone number to dial.'
        },
        action_reason: {
          type: Type.STRING,
          description: 'Short explanation of the call request for user approval.'
        }
      },
      required: ['phone_or_contact', 'action_reason']
    }
  }
];

function json(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders }
  });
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

function extractResponseText(response) {
  if (typeof response?.text === 'string' && response.text.trim()) {
    return response.text.trim();
  }
  const parts = response?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts
      .filter((p) => p && typeof p.text === 'string' && p.thought !== true)
      .map((p) => p.text)
      .join('')
      .trim();
  }
  return '';
}

function buildPhoneControlSystemInstruction(langCode = 'ar') {
  const multilingual = buildMultilingualQualityDirective(langCode);
  return [
    OFFICIAL_PLUS_AI_SYSTEM_INSTRUCTION,
    multilingual,
    [
      'أنت الآن تعمل كوكيل «التحكم الذكي بالهاتف» (Phone Control Agent).',
      'مهمتك الأساسية تحويل طلب المستخدم إلى استدعاء دالة (Function Call) واحدة أو أكثر من الأدوات المتاحة (open_app, send_message, set_alarm, change_device_setting, place_call).',
      '- استدعِ الأداة المناسبة بدقة بمجرد أن يطلب المستخدم فتح تطبيق، إرسال رسالة، ضبط منبه، تغيير إعداد جهاز، أو إجراء اتصال.',
      '- لا تدّعِ أن الأمر نُفّذ فعلياً؛ جميع الأوامر تمر أولاً ببطاقة تأكيد وموافقة المستخدم ووضع المحاكاة الآمن.',
      '- إذا كان الطلب غير واضح (مثلاً لم يذكر وقت المنبه أو اسم التطبيق)، اسأل سؤالاً قصيراً لتوضيح المعلومة الناقصة بدلاً من استدعاء أداة ناقصة.'
    ].join('\n')
  ].filter(Boolean).join('\n\n');
}

export async function handlePhoneControl(request, rawEnv, generateFn = null, fetchFn = fetch, options = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return json({ ok: false, error: 'Method Not Allowed' }, 405);
  }

  const env = withUserGeminiKey(request, rawEnv);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'تعذر قراءة الطلب؛ يجب أن يكون JSON صالحاً.' }, 400);
  }

  const langCode = typeof body?.langCode === 'string' && body.langCode.trim()
    ? body.langCode.trim().toLowerCase().split('-')[0]
    : 'ar';
  const promptText = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, CHAT_CAPS.maxInputChars) : '';
  if (!promptText) {
    return json({ ok: false, error: 'يرجى كتابة أمر التحكم بالهاتف أولاً.' }, 400);
  }

  const clientIp = resolveClientIp(request);
  if (isTurnstileRequired(env, options)) {
    const human = await verifyTurnstile(env, body?.turnstileToken, clientIp, fetchFn);
    if (!human) {
      return json({
        ok: false,
        errorCode: 'BOT_CHECK_FAILED',
        error: buildBotCheckErrorMessage(langCode)
      }, 403);
    }
  }

  const rateLimitCheck = await enforceIpRateLimit(request, env, 'chat', {
    ip: clientIp,
    ...(typeof options?.nowMs === 'number' ? { nowMs: options.nowMs } : {})
  });
  if (!rateLimitCheck.ok) {
    return json({
      ok: false,
      errorCode: 'RATE_LIMITED',
      window: rateLimitCheck.window,
      retryAfter: rateLimitCheck.retryAfter,
      error: buildRateLimitErrorMessage(rateLimitCheck.window, rateLimitCheck.retryAfter, langCode)
    }, 429, { 'Retry-After': String(rateLimitCheck.retryAfter) });
  }

  const systemInstruction = buildPhoneControlSystemInstruction(langCode);
  const rawHistory = Array.isArray(body?.messages) ? body.messages.slice(-6) : [];
  const contents = rawHistory
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.trim().slice(0, 2000) }]
    }));

  if (contents.length === 0 || contents[contents.length - 1]?.role !== 'user') {
    contents.push({ role: 'user', parts: [{ text: promptText }] });
  }

  const isCustomGenerateFn = typeof generateFn === 'function';
  const configuredKeys = getGeminiApiKeys(env);
  if (!isCustomGenerateFn && configuredKeys.length === 0) {
    return json({ ok: false, error: SELF_HEALING_BUSY_ERROR_MESSAGE }, 503);
  }

  const modelsToTry = body?.useFallbackOnly
    ? [GEMINI_FALLBACK_LITE_MODEL_ID, GEMINI_BACKUP_LITE_MODEL_ID]
    : [GEMINI_HYDROGEN_MODEL_ID, GEMINI_FALLBACK_LITE_MODEL_ID, GEMINI_BACKUP_LITE_MODEL_ID];

  let lastError = null;
  let allAuthInvalid = configuredKeys.length > 0;

  for (const model of modelsToTry) {
    const keys = isCustomGenerateFn ? ['custom-fn-key'] : rotateGeminiKeys(env, model);
    for (const apiKey of keys) {
      const config = {
        systemInstruction,
        tools: [{ functionDeclarations: PHONE_CONTROL_FUNCTION_DECLARATIONS }],
        ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {})
      };

      try {
        const response = isCustomGenerateFn
          ? await generateFn({ model, contents, config, apiKey })
          : await createGeminiClient(apiKey).models.generateContent({
              model,
              contents,
              config
            });

        if (!isCustomGenerateFn) {
          rememberSuccessfulGeminiKey(apiKey, model);
        }

        const calls = extractFunctionCalls(response);
        const commands = calls
          .slice(0, 4)
          .map((call) => buildAndroidIntentCommand(call.name, call.args || {}, langCode));

        const rawReply = extractResponseText(response);
        const defaultReply = commands.length > 0
          ? (langCode === 'ar'
              ? 'تم تجهيز أمر التحكم بالهاتف. راجع تفاصيل الإجراء أدناه واضغط «موافقة» للمحاكاة أو «إلغاء».'
              : 'Prepared your phone control command. Review the details below and click Approve to simulate or Cancel.')
          : (langCode === 'ar'
              ? 'يرجى تحديد اسم التطبيق أو رقم المنبه أو الإعداد المطلوب تعديله بوضوح.'
              : 'Please specify the app name, alarm time, or setting you want to control.');

        const safeReply = sanitizeResponse(rawReply || defaultReply, langCode);
        return json({
          ok: true,
          mode: 'phone_control',
          usedModel: model,
          commands,
          reply: safeReply
        }, 200);
      } catch (err) {
        lastError = err;
        const status = getErrorStatus(err);
        if (status !== 401 && status !== 403 && status !== 400) {
          allAuthInvalid = false;
        }
        if (!isCustomGenerateFn && apiKey) {
          markGeminiKeyCooldown(apiKey, err, model);
        }
      }
    }
  }

  if (isUsingUserGeminiKey(env) && allAuthInvalid) {
    return json({ ok: false, error: USER_KEY_INVALID_ERROR_MESSAGE }, 401);
  }
  const errStatus = getErrorStatus(lastError);
  return json({
    ok: false,
    error: SELF_HEALING_BUSY_ERROR_MESSAGE
  }, errStatus === 429 ? 503 : (errStatus >= 500 ? errStatus : 503));
}

export async function onRequestPost({ request, env = {} }) {
  return handlePhoneControl(request, env);
}
