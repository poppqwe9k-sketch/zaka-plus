export const YOUTUBE_SUMMARY_MODES = [
  {
    id: 'short',
    labelKey: 'youtubeModeShort',
    labelAr: 'ملخص قصير',
    labelEn: 'Short summary'
  },
  {
    id: 'key_points',
    labelKey: 'youtubeModeKeyPoints',
    labelAr: 'نقاط رئيسية',
    labelEn: 'Key points'
  },
  {
    id: 'qa',
    labelKey: 'youtubeModeQa',
    labelAr: 'أسئلة وأجوبة',
    labelEn: 'Q&A'
  },
  {
    id: 'timestamps',
    labelKey: 'youtubeModeTimestamps',
    labelAr: 'أهم اللحظات مع الوقت',
    labelEn: 'Key moments with timestamps'
  }
];

export const DEFAULT_YOUTUBE_SUMMARY_MODE = 'short';

const VALID_MODE_SET = new Set(YOUTUBE_SUMMARY_MODES.map((m) => m.id));
const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_DOMAIN_REGEX = /(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)[^\s<>"'`\])]*/gi;

export const YOUTUBE_ERROR_MESSAGES_AR = {
  INVALID_YOUTUBE_URL:
    'رابط يوتيوب غير صحيح أو غير مكتمل. تأكد من لصق رابط فيديو يوتيوب صالح (مثل youtube.com/watch?v=... أو youtu.be/...).',
  VIDEO_PRIVATE_OR_UNAVAILABLE:
    'تعذر الوصول إلى الفيديو لأنه خاص أو محذوف أو مقيد المشاهدة. تأكد من أن الفيديو عام على يوتيوب وأعد المحاولة.',
  VIDEO_TOO_LONG:
    'الفيديو طويل جداً ويتجاوز الحد المسموح لتحليله دفعة واحدة. جرّب مقطعاً أقصر أو اطلب التركيز على جزء محدد.',
  VIDEO_TIMEOUT:
    'استغرق تحليل الفيديو وقتاً أطول من المعتاد. أعد المحاولة بعد لحظات.',
  VIDEO_GENERIC_ERROR:
    'تعذر تحليل فيديو يوتيوب حالياً. تأكد من أن الرابط لفيديو عام وصالح ثم أعد المحاولة.'
};

export function normalizeYouTubeSummaryMode(mode) {
  return VALID_MODE_SET.has(mode) ? mode : DEFAULT_YOUTUBE_SUMMARY_MODE;
}

export function isYouTubeHostname(hostname = '') {
  const host = String(hostname || '').trim().toLowerCase().replace(/^www\./, '');
  return (
    host === 'youtu.be'
    || host === 'youtube.com'
    || host.endsWith('.youtube.com')
    || host === 'youtube-nocookie.com'
    || host.endsWith('.youtube-nocookie.com')
  );
}

export function validateAndNormalizeYouTubeUrl(rawUrl = '') {
  const input = typeof rawUrl === 'string' ? rawUrl.trim().replace(/[.,;:!?؟،)\]]+$/g, '') : '';
  if (!input) {
    return {
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: input,
      errorCode: 'INVALID_YOUTUBE_URL',
      errorMessage: YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL
    };
  }

  const withProtocol = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return {
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: input,
      errorCode: 'INVALID_YOUTUBE_URL',
      errorMessage: YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL
    };
  }

  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isYouTubeHostname(parsed.hostname)) {
    return {
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: input,
      errorCode: 'INVALID_YOUTUBE_URL',
      errorMessage: YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);
  let videoId = '';
  let isShorts = false;

  if (host === 'youtu.be') {
    videoId = segments[0] || '';
  } else if (parsed.pathname === '/watch' || parsed.pathname === '/watch/') {
    videoId = parsed.searchParams.get('v') || '';
  } else if (segments[0] === 'shorts' || segments[0] === 'live' || segments[0] === 'embed' || segments[0] === 'v') {
    videoId = segments[1] || '';
    isShorts = segments[0] === 'shorts';
  }

  if (!YOUTUBE_VIDEO_ID_PATTERN.test(videoId)) {
    return {
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: input,
      errorCode: 'INVALID_YOUTUBE_URL',
      errorMessage: YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL
    };
  }

  return {
    valid: true,
    videoId,
    isShorts,
    rawUrl: input,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    errorCode: null,
    errorMessage: ''
  };
}

export function detectYouTubeLinkInText(text = '') {
  if (typeof text !== 'string' || !text.trim()) {
    return {
      hasYouTubeLink: false,
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: '',
      remainingText: '',
      errorCode: null,
      errorMessage: ''
    };
  }

  const matches = text.match(YOUTUBE_DOMAIN_REGEX);
  if (!matches || matches.length === 0) {
    return {
      hasYouTubeLink: false,
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: '',
      remainingText: text.trim(),
      errorCode: null,
      errorMessage: ''
    };
  }

  let firstInvalid = null;
  for (const candidate of matches) {
    const validated = validateAndNormalizeYouTubeUrl(candidate);
    if (validated.valid) {
      const remainingText = text.replace(candidate, ' ').replace(/\s+/g, ' ').trim();
      return {
        hasYouTubeLink: true,
        ...validated,
        remainingText
      };
    }
    if (!firstInvalid) {
      firstInvalid = validated;
    }
  }

  return {
    hasYouTubeLink: true,
    ...(firstInvalid || {
      valid: false,
      videoId: '',
      canonicalUrl: '',
      rawUrl: matches[0],
      errorCode: 'INVALID_YOUTUBE_URL',
      errorMessage: YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL
    }),
    remainingText: text.replace(matches[0], ' ').replace(/\s+/g, ' ').trim()
  };
}

export function findActiveYouTubeUrlInMessages(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object') continue;
    if (typeof msg.content === 'string') {
      const detected = detectYouTubeLinkInText(msg.content);
      if (detected.valid && detected.canonicalUrl) {
        return detected.canonicalUrl;
      }
    }
    if (Array.isArray(msg.sources)) {
      for (const src of msg.sources) {
        const validated = validateAndNormalizeYouTubeUrl(src?.uri || '');
        if (validated.valid && validated.canonicalUrl) {
          return validated.canonicalUrl;
        }
      }
    }
  }
  return '';
}

export function buildYouTubeSummaryPrompt({
  mode = DEFAULT_YOUTUBE_SUMMARY_MODE,
  canonicalUrl = '',
  customText = '',
  langCode = 'ar'
} = {}) {
  const normalizedMode = normalizeYouTubeSummaryMode(mode);
  const isArabic = !langCode || langCode === 'ar';
  const cleanCustom = typeof customText === 'string' ? customText.trim() : '';

  const modePromptMap = isArabic
    ? {
        short: 'قدّم ملخصاً قصيراً وواضحاً لهذا الفيديو يغطي الفكرة الرئيسية والخلاصة.',
        key_points: 'لخّص هذا الفيديو على شكل نقاط رئيسية مرتبة وواضحة.',
        qa: 'استخرج أهم الأسئلة والأجوبة من محتوى هذا الفيديو بشكل منظم.',
        timestamps: 'اذكر أهم اللحظات والمحاور في هذا الفيديو مع الطوابع الزمنية [MM:SS] لكل لحظة.'
      }
    : {
        short: 'Provide a concise short summary covering the video’s main idea and takeaway.',
        key_points: 'Summarize this video as clear, well-organized key bullet points.',
        qa: 'Extract the most important Questions & Answers based on this video.',
        timestamps: 'List the key moments in this video with [MM:SS] timestamps for each moment.'
      };

  const baseInstruction = modePromptMap[normalizedMode];
  const parts = [baseInstruction];
  if (cleanCustom) {
    parts.push(isArabic ? `ملاحظة المستخدم: ${cleanCustom}` : `User note: ${cleanCustom}`);
  }
  if (canonicalUrl) {
    parts.push(canonicalUrl);
  }
  return parts.join('\n');
}

export function buildYouTubeSystemDirective(mode = DEFAULT_YOUTUBE_SUMMARY_MODE, isFollowUp = false) {
  const normalizedMode = normalizeYouTubeSummaryMode(mode);
  if (isFollowUp) {
    return `[سياق متابعة فيديو يوتيوب]:
- يجري المستخدم الآن محادثة متابعة حول فيديو يوتيوب المرفق عبر fileData.
- أجب بدقة استناداً إلى محتوى الفيديو الفعلي (الصوت، الشرح، المشاهد، والأوقات الزمنية)، وإذا لم يُذكر شيء في الفيديو فوضّح ذلك بصراحة دون تخمين.`;
  }

  const modeGuidance = {
    short: 'قدّم ملخصاً قصيراً ومكثفاً في فقرة أو فقرتين تغطي الفكرة الجوهرية والخلاصة العملية.',
    key_points: 'نظّم الإجابة على هيئة نقاط رئيسية مرقمة أو نقطية مركزة وشاملة لأهم الأفكار.',
    qa: 'اعرض أهم الأسئلة المتوقعة حول محتوى الفيديو مع إجابات دقيقة ومباشرة مستندة إلى الفيديو.',
    timestamps: 'اعرض أهم اللحظات والمحاور زمنياً مع وضع الطابع الزمني الدقيق مثل [00:00] أو [02:45] بجانب كل محور.'
  };

  return `[وضع تلخيص فيديو يوتيوب المرفق عبر fileData]:
- اعتمد كلياً على الفيديو المرفق في هذا الطلب.
- الخيار المطلوب: ${modeGuidance[normalizedMode]}
- لا تخترع أوقاتاً أو تفاصيل غير موجودة في الفيديو، وأجب بنفس لغة المستخدم (العربية افتراضياً).`;
}

export function classifyYouTubeVideoError(error) {
  const status = Number(error?.status || error?.statusCode || error?.error?.code || 0);
  const rawMessage = [
    error instanceof Error
      ? error.message
      : (typeof error?.message === 'string' ? error.message : String(error || '')),
    typeof error?.error?.message === 'string' ? error.error.message : '',
    typeof error?.error?.status === 'string' ? error.error.status : ''
  ].filter(Boolean).join(' ');
  const msg = rawMessage.toLowerCase();

  // Never confuse API key authentication failures with video access errors
  if (
    msg.includes('api key')
    || msg.includes('api_key')
    || msg.includes('access_token_type_unsupported')
  ) {
    return null;
  }

  if (
    msg.includes('too long')
    || msg.includes('exceeds')
    || msg.includes('max_tokens')
    || msg.includes('token limit')
    || msg.includes('token count')
    || msg.includes('context length')
    || msg.includes('duration')
    || msg.includes('too large')
    || status === 413
  ) {
    return {
      code: 'VIDEO_TOO_LONG',
      status: 413,
      message: YOUTUBE_ERROR_MESSAGES_AR.VIDEO_TOO_LONG
    };
  }

  if (
    msg.includes('private')
    || msg.includes('unavailable')
    || msg.includes('members-only')
    || msg.includes('age-restricted')
    || msg.includes('copyright')
    || msg.includes('unable to access')
    || msg.includes('cannot access')
    || msg.includes('permission_denied')
    || msg.includes('video not found')
    || msg.includes('does not exist')
    || status === 403
    || (status === 404 && (msg.includes('video') || msg.includes('youtube') || msg.includes('file')))
  ) {
    return {
      code: 'VIDEO_PRIVATE_OR_UNAVAILABLE',
      status: status === 403 ? 403 : 422,
      message: YOUTUBE_ERROR_MESSAGES_AR.VIDEO_PRIVATE_OR_UNAVAILABLE
    };
  }

  if (
    msg.includes('invalid youtube')
    || msg.includes('invalid fileuri')
    || msg.includes('invalid file_uri')
    || msg.includes('invalid uri')
    || msg.includes('unsupported url')
    || (status === 400 && (msg.includes('fileuri') || msg.includes('file_uri') || msg.includes('youtube') || msg.includes('video')))
  ) {
    return {
      code: 'INVALID_YOUTUBE_URL',
      status: 400,
      message: YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL
    };
  }

  if (status === 504 || msg.includes('انتهت مهلة') || msg.includes('timeout')) {
    return {
      code: 'VIDEO_TIMEOUT',
      status: 504,
      message: YOUTUBE_ERROR_MESSAGES_AR.VIDEO_TIMEOUT
    };
  }

  return null;
}
