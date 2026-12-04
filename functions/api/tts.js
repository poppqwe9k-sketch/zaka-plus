import {
  USER_KEY_INVALID_ERROR_MESSAGE,
  createGeminiClient,
  getErrorStatus,
  isQuotaExhaustedError,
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
export const TTS_QUOTA_ERROR_MESSAGE = 'خدمة الصوت تواجه ضغطًا مؤقتًا، أعد المحاولة بعد قليل.';
export const TTS_BUSY_ERROR_MESSAGE = 'نواجه ضغطًا بسيطًا، تعذر توليد الصوت الآن.';
const DIALOGUE_WRITER_MODEL_ID = 'gemini-3.5-flash-lite';
const ALLOWED_VOICES = new Set(TTS_PRESET_VOICES.map((voice) => voice.id));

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
          async ({ apiKey }) => {
            const ai = createGeminiClient(apiKey);
            const res = await ai.models.generateContent({
              model: DIALOGUE_WRITER_MODEL_ID,
              contents: [{ role: 'user', parts: [{ text: promptText }] }]
            });
            return res?.text || res?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          },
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

function extractInlineAudioParts(chunkOrResponse) {
  const parts = chunkOrResponse?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return [];
  return parts
    .map((part) => part?.inlineData)
    .filter((inlineData) => inlineData && typeof inlineData.data === 'string' && inlineData.data.length > 0);
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({
  request,
  env: rawEnv = (typeof process !== 'undefined' && process.env ? process.env : {}),
  generateFn = null,
  generateStreamFn = null,
  dialogueScriptFn = null
}) {
  try {
    if (request.method === 'OPTIONS') {
      return onRequestOptions();
    }
    const env = withUserGeminiKey(request, rawEnv);
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405);
    }

    const body = await request.json().catch(() => null);
    const spokenText = prepareTextForSpeech(body?.text || '');
    if (!spokenText) {
      return json({ error: 'النص المطلوب تحويله إلى صوت فارغ.' }, 400);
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
    const langCode = typeof body?.langCode === 'string' && body.langCode.trim()
      ? body.langCode.trim().slice(0, 12)
      : 'ar';

    const candidateModels = dialogueMode
      ? [TTS_DIALOGUE_MODEL_ID]
      : [TTS_SINGLE_MODEL_ID, TTS_DIALOGUE_MODEL_ID];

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
            parts: requestParts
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
              }
            }

            const response = typeof generateFn === 'function'
              ? await generateFn({ ...ttsParams, apiKey })
              : await createGeminiClient(apiKey, { apiVersion: 'v1beta' }).models.generateContent(ttsParams);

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
      error: isQuota ? TTS_QUOTA_ERROR_MESSAGE : TTS_BUSY_ERROR_MESSAGE
    }, status);
  }
}
