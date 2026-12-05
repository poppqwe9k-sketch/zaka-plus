import {
  USER_KEY_INVALID_ERROR_MESSAGE,
  createGeminiClient,
  getErrorStatus,
  isAuthKeyError,
  isQuotaExhaustedError,
  isUsingUserGeminiKey,
  runWithRotatedGeminiKeys,
  withUserGeminiKey
} from '../lib/geminiKeys.js';
import { prepareTextForSpeech } from '../../src/utils/voiceCall.js';
import {
  DEFAULT_SECOND_TTS_VOICE,
  DEFAULT_TTS_SAMPLE_RATE,
  DEFAULT_TTS_VOICE,
  TTS_PRESET_VOICES,
  buildFallbackDialogueTurns,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  isWavBuffer,
  parseDialogueScriptLines,
  parseSampleRateFromMimeType,
  pickDistinctSecondVoice,
  stripWavHeader
} from '../../src/utils/audioWav.js';

export const TTS_SINGLE_MODEL_ID = 'gemini-3.8-flash-lite-tts';
export const TTS_DIALOGUE_MODEL_ID = 'gemini-3.8-flash-tts';
export const TTS_FALLBACK_MODEL_ID = 'gemini-2.5-flash-preview-tts';
export const TTS_QUOTA_ERROR_MESSAGE = 'خدمة الصوت تواجه ضغطًا مؤقتًا، أعد المحاولة بعد قليل.';
export const TTS_BUSY_ERROR_MESSAGE = 'نواجه ضغطًا بسيطًا، تعذر توليد الصوت الآن.';
const TTS_QUOTA_ERROR_EN = 'Voice service is temporarily busy. Please try again shortly.';
const TTS_BUSY_ERROR_EN = 'Could not generate voice audio right now. Please try again.';
const DIALOGUE_WRITER_MODEL_ID = 'gemini-3.5-flash-lite';
const TTS_TIMEOUT_MS = 14000;
const ALLOWED_VOICES = new Set(TTS_PRESET_VOICES.map((voice) => voice.id));
const MELOTTS_LANG_CODES = new Set(['en', 'es', 'fr', 'zh', 'ja', 'ko']);
const OPENAI_VOICE_MAP = {
  Kore: 'alloy',
  Puck: 'nova',
  Charon: 'onyx',
  Fenrir: 'echo',
  Zephyr: 'shimmer'
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key',
  'Cache-Control': 'no-store'
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function concatUint8Arrays(chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function withTtsTimeout(promiseFactory, timeoutMs = TTS_TIMEOUT_MS) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error('TTS request timed out');
      err.status = 504;
      err.isTimeout = true;
      reject(err);
    }, timeoutMs);
  });
  return Promise.race([Promise.resolve().then(promiseFactory), timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

function extractInlineAudioParts(chunkOrResponse) {
  const parts = chunkOrResponse?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return [];
  return parts
    .map((part) => part?.inlineData)
    .filter((inlineData) => inlineData && typeof inlineData.data === 'string' && inlineData.data.length > 0);
}

function buildPartsForModel(requestParts, modelId) {
  if (modelId === TTS_FALLBACK_MODEL_ID) {
    return requestParts.map((part) => ({ text: part.text }));
  }
  return requestParts;
}

async function generateTwoSpeakerScript({
  spokenText,
  langCode = 'ar',
  env,
  dialogueScriptFn = null
}) {
  const promptText = [
    'حوّل النص التالي إلى حوار طبيعي قصير ومفيد بين متحدثين اثنين فقط لشرح نفس المحتوى بوضوح صوتي.',
    `لغة النص والرد: ${langCode || 'ar'}.`,
    'التزم حرفياً بالصيغة التالية في كل سطر دون أي مقدمات أو تنسيق Markdown:',
    'Speaker1: <جملة المتحدث الأول>',
    'Speaker2: <جملة المتحدث الثاني>',
    'اجعل الحوار من 4 إلى 8 أدوار متناوبة ومركزة تغطي أهم النقاط بدون حشو.',
    `النص الأصلي:\n${spokenText.slice(0, 2600)}`
  ].join('\n');

  try {
    const rawScript = typeof dialogueScriptFn === 'function'
      ? await dialogueScriptFn({ spokenText, langCode, promptText })
      : await runWithRotatedGeminiKeys(
          env,
          async ({ apiKey }) => withTtsTimeout(async () => {
            const ai = createGeminiClient(apiKey);
            const res = await ai.models.generateContent({
              model: DIALOGUE_WRITER_MODEL_ID,
              contents: [{ role: 'user', parts: [{ text: promptText }] }]
            });
            return res?.text || res?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          }, 8000),
          { model: DIALOGUE_WRITER_MODEL_ID }
        );

    const parsed = parseDialogueScriptLines(typeof rawScript === 'string' ? rawScript : '');
    if (parsed.length >= 2) {
      return parsed;
    }
  } catch {
    // Fall back deterministically if dialogue writer fails or hits quota.
  }

  return buildFallbackDialogueTurns(spokenText);
}

async function tryOptionalNeuralTtsFallback({
  env,
  spokenText,
  voiceName,
  langCode,
  dialogueMode,
  wantsRawPcm,
  fetchFn = fetch
}) {
  const openAiKey = typeof env?.OPENAI_API_KEY === 'string' && env.OPENAI_API_KEY.trim()
    ? env.OPENAI_API_KEY.trim()
    : '';
  if (openAiKey && !dialogueMode) {
    const mappedVoice = OPENAI_VOICE_MAP[voiceName] || 'alloy';
    const responseFormat = wantsRawPcm ? 'pcm' : 'wav';
    for (const model of ['gpt-4o-mini-tts', 'tts-1']) {
      try {
        const res = await withTtsTimeout(() => fetchFn('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${openAiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model,
            input: spokenText.slice(0, 4000),
            voice: mappedVoice,
            response_format: responseFormat
          })
        }), TTS_TIMEOUT_MS);
        if (res.ok) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.length > 0) {
            const sampleRate = DEFAULT_TTS_SAMPLE_RATE;
            const cleanPcm = wantsRawPcm && isWavBuffer(bytes) ? stripWavHeader(bytes) : bytes;
            return {
              audioBase64: encodeBytesToBase64(cleanPcm),
              mimeType: wantsRawPcm ? `audio/L16;codec=pcm;rate=${sampleRate}` : 'audio/wav',
              sampleRate,
              usedModel: model
            };
          }
        }
      } catch {
        // Continue to next optional fallback.
      }
    }
  }

  const baseLang = String(langCode || '').toLowerCase().split('-')[0];
  if (env?.AI && typeof env.AI.run === 'function' && !dialogueMode) {
    if (MELOTTS_LANG_CODES.has(baseLang)) {
      try {
        const cfAudio = await withTtsTimeout(() => env.AI.run('@cf/myshell-ai/melotts', {
          prompt: spokenText.slice(0, 2000),
          lang: baseLang
        }), TTS_TIMEOUT_MS);
        const rawBase64 = typeof cfAudio?.audio === 'string' ? cfAudio.audio.trim() : '';
        if (rawBase64) {
          return {
            audioBase64: rawBase64,
            mimeType: 'audio/mp3',
            sampleRate: DEFAULT_TTS_SAMPLE_RATE,
            usedModel: 'cf-melotts'
          };
        }
      } catch {
        // Ignore Workers AI MeloTTS failure and try Deepgram fallback if applicable.
      }
    }
    if (baseLang === 'en' || baseLang === 'es') {
      const cfModel = baseLang === 'es' ? '@cf/deepgram/aura-2-es' : '@cf/deepgram/aura-1';
      try {
        const cfStream = await withTtsTimeout(() => env.AI.run(cfModel, {
          text: spokenText.slice(0, 2000)
        }), TTS_TIMEOUT_MS);
        if (cfStream) {
          const buf = cfStream instanceof ArrayBuffer
            ? new Uint8Array(cfStream)
            : (cfStream instanceof Uint8Array
                ? cfStream
                : (typeof cfStream?.arrayBuffer === 'function'
                    ? new Uint8Array(await cfStream.arrayBuffer())
                    : (typeof cfStream === 'object' && typeof cfStream.getReader === 'function'
                        ? new Uint8Array(await new Response(cfStream).arrayBuffer())
                        : null)));
          if (buf && buf.length > 0) {
            return {
              audioBase64: encodeBytesToBase64(buf),
              mimeType: 'audio/mp3',
              sampleRate: DEFAULT_TTS_SAMPLE_RATE,
              usedModel: cfModel
            };
          }
        }
      } catch {
        // Ignore Workers AI Deepgram fallback failure.
      }
    }
  }

  return null;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({
  request,
  env: rawEnv = (typeof process !== 'undefined' && process.env ? process.env : {}),
  generateFn = null,
  generateStreamFn = null,
  dialogueScriptFn = null,
  fetchFn = fetch
}) {
  let isArabicLang = true;
  try {
    if (request.method === 'OPTIONS') {
      return onRequestOptions();
    }
    const env = withUserGeminiKey(request, rawEnv);
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405);
    }

    const body = await request.json().catch(() => null);
    const langCode = typeof body?.langCode === 'string' && body.langCode.trim()
      ? body.langCode.trim().slice(0, 12)
      : 'ar';
    isArabicLang = langCode.toLowerCase().startsWith('ar');

    const spokenText = prepareTextForSpeech(body?.text || '');
    if (!spokenText) {
      return json({
        error: isArabicLang ? 'النص المطلوب تحويله إلى صوت فارغ.' : 'Text to synthesize is empty.'
      }, 400);
    }

    const dialogueMode = Boolean(body?.dialogueMode);
    const wantsRawPcm = body?.outputFormat === 'pcm';
    const voiceName = ALLOWED_VOICES.has(body?.voiceName) ? body.voiceName : DEFAULT_TTS_VOICE;
    const requestedSecondVoice = ALLOWED_VOICES.has(body?.secondVoiceName)
      ? body.secondVoiceName
      : DEFAULT_SECOND_TTS_VOICE;
    const secondVoiceName = requestedSecondVoice === voiceName
      ? pickDistinctSecondVoice(voiceName)
      : requestedSecondVoice;

    const candidateModels = dialogueMode
      ? [TTS_DIALOGUE_MODEL_ID, TTS_FALLBACK_MODEL_ID]
      : [TTS_SINGLE_MODEL_ID, TTS_DIALOGUE_MODEL_ID, TTS_FALLBACK_MODEL_ID];

    let dialogueTurns = null;
    let requestParts = [{ text: spokenText }];
    let speechConfig = {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName }
      }
    };

    if (dialogueMode) {
      dialogueTurns = await generateTwoSpeakerScript({
        spokenText,
        langCode,
        env,
        dialogueScriptFn
      });
      requestParts = dialogueTurns.map((turn, idx) => ({
        text: `${turn.speaker}: ${turn.text}`,
        speechMetadata: {
          speaker: turn.speaker,
          style: idx % 2 === 0 ? 'clear, warm, informative host' : 'curious, engaging co-host'
        }
      }));
      speechConfig = {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            {
              speaker: 'Speaker1',
              voiceConfig: { prebuiltVoiceConfig: { voiceName } }
            },
            {
              speaker: 'Speaker2',
              voiceConfig: { prebuiltVoiceConfig: { voiceName: secondVoiceName } }
            }
          ]
        }
      };
    }

    let result = null;
    let usedModel = candidateModels[0];
    let lastError = null;

    for (let modelIndex = 0; modelIndex < candidateModels.length; modelIndex += 1) {
      const currentModelId = candidateModels[modelIndex];
      const ttsParams = {
        model: currentModelId,
        contents: [
          {
            role: 'user',
            parts: buildPartsForModel(requestParts, currentModelId)
          }
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig
        }
      };

      try {
        result = await runWithRotatedGeminiKeys(
          env,
          async ({ apiKey }) => {
            if (wantsRawPcm) {
              const invokeStream = typeof generateStreamFn === 'function'
                ? () => generateStreamFn({ ...ttsParams, apiKey })
                : (typeof generateFn === 'function'
                    ? null
                    : () => createGeminiClient(apiKey, { apiVersion: 'v1beta' }).models.generateContentStream(ttsParams));

              if (invokeStream) {
                try {
                  return await withTtsTimeout(async () => {
                    const stream = await invokeStream();
                    const pcmChunks = [];
                    let detectedSampleRate = DEFAULT_TTS_SAMPLE_RATE;

                    for await (const chunk of stream) {
                      const inlineParts = extractInlineAudioParts(chunk);
                      for (const inlineData of inlineParts) {
                        detectedSampleRate = parseSampleRateFromMimeType(
                          inlineData.mimeType || '',
                          detectedSampleRate
                        );
                        const bytes = decodeBase64ToBytes(inlineData.data);
                        if (bytes.length > 0) {
                          pcmChunks.push(isWavBuffer(bytes) ? stripWavHeader(bytes) : bytes);
                        }
                      }
                    }

                    if (pcmChunks.length > 0) {
                      const mergedPcm = concatUint8Arrays(pcmChunks);
                      return {
                        audioBase64: encodeBytesToBase64(mergedPcm),
                        mimeType: `audio/L16;codec=pcm;rate=${detectedSampleRate}`,
                        sampleRate: detectedSampleRate
                      };
                    }
                    throw new Error('EMPTY_STREAM_AUDIO');
                  }, TTS_TIMEOUT_MS);
                } catch (streamErr) {
                  if (
                    streamErr?.userKeyInvalid
                    || isAuthKeyError(streamErr)
                    || isQuotaExhaustedError(streamErr)
                  ) {
                    throw streamErr;
                  }
                  if (typeof generateStreamFn === 'function' && typeof generateFn !== 'function') {
                    throw streamErr;
                  }
                  // Otherwise fall through cleanly to unary generateContent on the same key.
                }
              }
            }

            const response = await withTtsTimeout(() => (
              typeof generateFn === 'function'
                ? generateFn({ ...ttsParams, apiKey })
                : createGeminiClient(apiKey, { apiVersion: 'v1beta' }).models.generateContent(ttsParams)
            ), TTS_TIMEOUT_MS);

            const inlineParts = extractInlineAudioParts(response);
            const inlineData = inlineParts[0];
            if (!inlineData) {
              throw new Error('لم يُرجع نموذج الصوت بيانات صوتية صالحة.');
            }

            if (wantsRawPcm) {
              const detectedSampleRate = parseSampleRateFromMimeType(
                inlineData.mimeType || '',
                DEFAULT_TTS_SAMPLE_RATE
              );
              const rawBytes = decodeBase64ToBytes(inlineData.data);
              const pcmBytes = isWavBuffer(rawBytes) ? stripWavHeader(rawBytes) : rawBytes;
              return {
                audioBase64: encodeBytesToBase64(pcmBytes),
                mimeType: `audio/L16;codec=pcm;rate=${detectedSampleRate}`,
                sampleRate: detectedSampleRate
              };
            }

            return {
              audioBase64: inlineData.data,
              mimeType: inlineData.mimeType || 'audio/wav',
              sampleRate: parseSampleRateFromMimeType(inlineData.mimeType || '', DEFAULT_TTS_SAMPLE_RATE)
            };
          },
          { model: currentModelId }
        );
        usedModel = currentModelId;
        break;
      } catch (err) {
        lastError = err;
        if (err?.userKeyInvalid) {
          throw err;
        }
        if (modelIndex < candidateModels.length - 1) {
          continue;
        }
        if (!isUsingUserGeminiKey(env) && typeof generateFn !== 'function' && typeof generateStreamFn !== 'function') {
          const fallbackResult = await tryOptionalNeuralTtsFallback({
            env,
            spokenText,
            voiceName,
            langCode,
            dialogueMode,
            wantsRawPcm,
            fetchFn
          });
          if (fallbackResult) {
            result = fallbackResult;
            usedModel = fallbackResult.usedModel;
            break;
          }
        }
        throw err;
      }
    }

    if (!result) {
      throw lastError || new Error(TTS_BUSY_ERROR_MESSAGE);
    }

    return json({
      ok: true,
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      sampleRate: result.sampleRate,
      model: usedModel,
      voiceName,
      secondVoiceName: dialogueMode ? secondVoiceName : null,
      dialogueMode,
      ...(dialogueTurns ? { dialogueTurns } : {})
    });
  } catch (error) {
    if (error?.userKeyInvalid) {
      return json({
        ok: false,
        errorCode: 'USER_KEY_INVALID',
        error: USER_KEY_INVALID_ERROR_MESSAGE
      }, 400);
    }
    const rawStatus = getErrorStatus(error);
    const isQuota = rawStatus === 429 || isQuotaExhaustedError(error);
    const status = isQuota ? 429 : (rawStatus === 400 ? 400 : 503);
    return json({
      ok: false,
      errorCode: isQuota ? 'TTS_QUOTA_EXHAUSTED' : 'TTS_UNAVAILABLE',
      error: isQuota
        ? (isArabicLang ? TTS_QUOTA_ERROR_MESSAGE : TTS_QUOTA_ERROR_EN)
        : (isArabicLang ? TTS_BUSY_ERROR_MESSAGE : TTS_BUSY_ERROR_EN)
    }, status);
  }
}
