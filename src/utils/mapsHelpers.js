export const DEFAULT_MAP_CENTER = { lat: 33.3152, lng: 44.3661 };
export const DEFAULT_MAP_ZOOM = 12;
export const GMP_QUOTA_DOCS_URL =
  'https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors';
export const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

/**
 * Safely extracts a `{ lat, lng }` literal from either a Google Maps LatLng
 * instance (`.lat()`, `.lng()`) or a plain object (`{ lat, lng }`).
 */
export function toLatLngLiteral(location) {
  if (!location || typeof location !== 'object') return null;
  const rawLat = typeof location.lat === 'function' ? location.lat() : location.lat;
  const rawLng = typeof location.lng === 'function' ? location.lng() : location.lng;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/**
 * Normalizes a Places API (New) `Place` object into a safe UI-ready structure
 * without mutating or fabricating place fields.
 */
export function normalizeGooglePlace(place) {
  if (!place || typeof place !== 'object') return null;
  const position = toLatLngLiteral(place.location);
  if (!position) return null;

  const displayName =
    typeof place.displayName === 'string'
      ? place.displayName.trim()
      : (typeof place.displayName?.text === 'string' ? place.displayName.text.trim() : '');

  const formattedAddress =
    typeof place.formattedAddress === 'string' ? place.formattedAddress.trim() : '';

  const rating = Number.isFinite(Number(place.rating)) && Number(place.rating) > 0
    ? Number(Number(place.rating).toFixed(1))
    : null;

  const userRatingCount = Number.isFinite(Number(place.userRatingCount)) && Number(place.userRatingCount) >= 0
    ? Math.trunc(Number(place.userRatingCount))
    : null;

  const googleMapsUri = sanitizeExternalMapsUrl(place.googleMapsURI || place.googleMapsUri || '');

  return {
    id: typeof place.id === 'string' && place.id.trim()
      ? place.id.trim()
      : `${position.lat.toFixed(6)},${position.lng.toFixed(6)}`,
    name: displayName || formattedAddress || `${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`,
    address: formattedAddress,
    position,
    viewport: place.viewport || null,
    rating,
    userRatingCount,
    googleMapsUri
  };
}

export function sanitizeExternalMapsUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Detects genuine Google Maps Platform quota/auth failures without false
 * positives on empty search results or unrelated network errors.
 */
export function isMapsQuotaError(errOrPayload) {
  if (!errOrPayload) return false;

  if (typeof errOrPayload === 'object') {
    const status = Number(errOrPayload.status ?? errOrPayload.code);
    if (status === 429) return true;
    const errorStatus = errOrPayload.error?.status || errOrPayload.statusText || errOrPayload.status;
    if (errorStatus === 'RESOURCE_EXHAUSTED' || errorStatus === 'OVER_QUERY_LIMIT') {
      return true;
    }
  }

  const text = typeof errOrPayload === 'string'
    ? errOrPayload
    : [
        errOrPayload.name,
        errOrPayload.code,
        errOrPayload.status,
        errOrPayload.message,
        errOrPayload.error?.status,
        errOrPayload.error?.message
      ]
        .filter(Boolean)
        .join(' ');

  return /OverQuotaMapError|QuotaExceededError|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|\b429\b/i.test(text);
}

/**
 * Formats route distance and duration returned by Routes API `Route.computeRoutes`.
 */
export function formatRouteMetrics(distanceMeters, durationMillis, langCode = 'ar') {
  const isArabic = langCode === 'ar';
  const meters = Number(distanceMeters);
  const millis = Number(durationMillis);

  let distanceText = '';
  if (Number.isFinite(meters) && meters >= 0) {
    if (meters >= 1000) {
      const km = (meters / 1000).toFixed(1);
      distanceText = isArabic ? `${km} كم` : `${km} km`;
    } else {
      const m = Math.round(meters);
      distanceText = isArabic ? `${m} م` : `${m} m`;
    }
  }

  let durationText = '';
  if (Number.isFinite(millis) && millis >= 0) {
    const totalMinutes = Math.max(1, Math.round(millis / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0) {
      durationText = isArabic
        ? (minutes > 0 ? `${hours} س ${minutes} د` : `${hours} س`)
        : (minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`);
    } else {
      durationText = isArabic ? `${totalMinutes} دقيقة` : `${totalMinutes} min`;
    }
  }

  return { distanceText, durationText };
}

function cleanMapsQueryFragment(rawText = '') {
  return String(rawText || '')
    .replace(/[؟?!.,،؛:"'()]/g, ' ')
    .replace(/\b(?:من فضلك|لو سمحت|please|can you|could you|tell me|show me|find me|find)\b/gi, ' ')
    .replace(/(?:على الخريطة|في الخرائط|على خرائط جوجل|في جوجل ماب|on google maps|on the map|on map)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects whether a user's chat prompt is asking for their current location,
 * nearby places, an address/place lookup, or directions, so Google Maps runs
 * automatically inside chat without needing a manual toolbar button.
 */
export function detectLocationOrPlaceIntent(text = '') {
  const raw = typeof text === 'string' ? text.trim() : '';
  const empty = {
    isMapsQuery: false,
    intentType: null,
    searchQuery: '',
    needsGeolocation: false,
    wantsDirections: false
  };
  if (!raw || raw.length < 3) return empty;

  const isWebsiteContext = /(?:موقع\s*(?:إلكتروني|الكتروني|ويب)|موقعي\s*(?:الإلكتروني|الالكتروني)|\bwebsite\b|\bweb\s*app\b|\bhtml\b|\bcss\b|\burl\b|\bdomain\b)/i.test(raw);
  const isMediaOnlyContext = /(?:فيديو|يوتيوب|مقطع|تيك\s*توك|تويتر|إنستغرام|انستغرام|\byoutube\b|\bvideo\b|\btiktok\b)/i.test(raw);
  const hasExplicitMapTerms = /(?:خريطة|خرائط|أقرب|اقرب|الاتجاهات|عنوان|احداثيات|إحداثيات|\bnear\s*me\b|\bnearest\b|\bdirections\b|\bgoogle\s*maps\b)/i.test(raw);
  if ((isWebsiteContext || isMediaOnlyContext) && !hasExplicitMapTerms) {
    return empty;
  }

  // 1. Directions / routing queries
  const directionsMatchAr = raw.match(/(?:الاتجاهات\s*(?:إلى|الى|لـ|ل)|الطريق\s*(?:إلى|الى|لـ|ل)|كيف\s*(?:أصل|اصل|أروح|اروح)\s*(?:إلى|الى|لـ|ل)|المسار\s*(?:إلى|الى|لـ|ل))\s+(.+)/i);
  const directionsMatchEn = raw.match(/(?:directions\s+to|route\s+to|how\s+to\s+get\s+to|navigate\s+to)\s+(.+)/i);
  if (directionsMatchAr || directionsMatchEn) {
    const dest = cleanMapsQueryFragment((directionsMatchAr || directionsMatchEn)[1]);
    if (dest) {
      return {
        isMapsQuery: true,
        intentType: 'directions',
        searchQuery: dest,
        needsGeolocation: true,
        wantsDirections: true
      };
    }
  }

  // 2. Nearby place queries ("أقرب مطعم", "صيدلية قريبة", "restaurants near me", "nearest hospital")
  const arabicPlaceCategories = /(?:مطعم|مطاعم|مقهى|مقاهي|كافيه|كافيهات|فندق|فنادق|مستشفى|مستشفيات|عيادة|صيدلية|صيدليات|محطة\s*(?:وقود|بنزين)|بنك|مصرف|صراف|مول|متجر|سوق|حديقة|مطار|مسجد|جامع|مكان|أماكن)/i;
  const hasArabicNearby = /(?:أقرب|اقرب|بالقرب\s+مني|قريب\s+مني|حولي|بجانبي)/i.test(raw)
    || (/(?:^|\s)(?:قريب|قريبة|قريبه|قريبين)(?=\s|$|[؟?!.,،])/.test(raw) && arabicPlaceCategories.test(raw));
  const hasEnglishNearby = /(?:\bnear\s+me\b|\bnearby\b|\bclosest\b|\bnearest\b|\baround\s+me\b)/i.test(raw);
  if (hasArabicNearby || hasEnglishNearby) {
    const stripped = cleanMapsQueryFragment(
      raw
        .replace(/(?:^|\s)(?:ما\s*هو|ما\s*هي|وين|أين|اين|ابحث\s*عن|دور\s*لي|دلني\s*على|أعطني|اعطني|اعرض)(?=\s|$|[؟?!.,،])/gi, ' ')
        .replace(/(?:أقرب|اقرب|بالقرب\s+مني|قريب\s+مني|حولي|بجانبي|من\s+موقعي|مفتوح(?:ة)?\s*الآن)/gi, ' ')
        .replace(/(?:^|\s)(?:قريب(?:ة|ه|ين)?|مني|إلي|الي|لي|لنا|حالي|الحالي)(?=\s|$|[؟?!.,،])/gi, ' ')
        .replace(/(?:\bwhat\s+is\b|\bwhere\s+is\b|\bnearest\b|\bclosest\b|\bnearby\b|\bnear\s+me\b|\baround\s+me\b|\bto\s+me\b|\bfind\b|\bopen\s+now\b)/gi, ' ')
    );
    return {
      isMapsQuery: true,
      intentType: 'nearby',
      searchQuery: stripped || (hasArabicNearby ? 'مطعم' : 'restaurant'),
      needsGeolocation: true,
      wantsDirections: false
    };
  }

  // 3. Explicit "where am I / my current location"
  const asksCurrentLocation = /(?:ما\s*(?:هو\s*)?موقعي|أين\s*أنا|اين\s*انا|وين\s*أنا|وين\s*انا|مكاني\s*(?:الحالي|الآن|الان)|حدد\s*موقعي|موقعي\s*الحالي|احداثياتي|إحداثياتي|\bwhere\s+am\s+i\b|\bwhat\s+is\s+my\s+location\b|\bmy\s+current\s+location\b|\bfind\s+my\s+location\b|\bmy\s+location\b)/i.test(raw);
  if (asksCurrentLocation) {
    return {
      isMapsQuery: true,
      intentType: 'current_location',
      searchQuery: '',
      needsGeolocation: true,
      wantsDirections: false
    };
  }

  // 4. Explicit place / address / map / city-place lookup
  const placeMatchAr = raw.match(/(?:أين\s+يقع|اين\s+يقع|وين\s+يقع|وين\s+مكان|موقع\s+ومكان|عنوان|خريطة|خرائط|ابحث\s+في\s+الخرائط\s+عن|تقييمات\s+(?:مطعم|مقهى|كافيه|فندق|مول|مستشفى|صيدلية|حديقة))\s+(.+)/i);
  const placeMatchEn = raw.match(/(?:where\s+is\s+|address\s+of\s+|map\s+of\s+|location\s+of\s+|find\s+place\s+)(.+)/i);
  const cityPlaceMatchAr = raw.match(/(?:(?:أفضل|افضل|أشهر|اشهر|أحسن|احسن|وين\s+(?:أحصل|احصل|ألقى|القى))\s+)?((?:مطعم|مطاعم|مقهى|مقاهي|كافيه|كافيهات|فندق|فنادق|مستشفى|مستشفيات|صيدلية|صيدليات|مول|مولات|مطار|حديقة|أماكن\s+سياحية|معالم\s+سياحية)\s+(?:في|بـ)\s+.+)/i);
  const cityPlaceMatchEn = raw.match(/(?:(?:best|top|good)\s+)?((?:restaurants?|cafes?|coffee\s+shops?|hotels?|hospitals?|pharmac(?:y|ies)|malls?|attractions?|places\s+to\s+visit)\s+(?:in|at|around)\s+.+)/i);

  const matchedPlace = placeMatchAr || placeMatchEn || cityPlaceMatchAr || cityPlaceMatchEn;
  if (matchedPlace) {
    const query = cleanMapsQueryFragment(matchedPlace[1]);
    if (query && !/^(?:website|app|file|code|script)$/i.test(query)) {
      return {
        isMapsQuery: true,
        intentType: 'place_search',
        searchQuery: query,
        needsGeolocation: false,
        wantsDirections: false
      };
    }
  }

  return empty;
}

export function sanitizeMapMetaForStorage(rawMapMeta) {
  if (!rawMapMeta || typeof rawMapMeta !== 'object') return null;
  const center = toLatLngLiteral(rawMapMeta.center);
  const userLocation = toLatLngLiteral(rawMapMeta.userLocation);
  const query = typeof rawMapMeta.query === 'string' ? rawMapMeta.query.trim().slice(0, 200) : '';
  const intentType = typeof rawMapMeta.intentType === 'string' ? rawMapMeta.intentType.slice(0, 40) : '';
  if (!center && !userLocation && !query) return null;
  return {
    ...(query ? { query } : {}),
    ...(intentType ? { intentType } : {}),
    ...(center ? { center } : {}),
    ...(userLocation ? { userLocation } : {})
  };
}

export function buildMapsGroundingPromptContext({
  intent,
  userLocation = null,
  places = [],
  routeMetrics = null,
  locationDenied = false,
  langCode = 'ar'
} = {}) {
  if (!intent?.isMapsQuery) return '';
  const isArabic = langCode === 'ar';
  const lines = [];

  if (isArabic) {
    lines.push('[بيانات خرائط Google الحية لهذه المحادثة — اعتمد عليها بدقة واذكر فقط الأماكن أو الإحداثيات الحقيقية الواردة هنا]:');
    if (userLocation) {
      lines.push(`- موقع المستخدم الحالي: خط العرض ${userLocation.lat.toFixed(5)}، خط الطول ${userLocation.lng.toFixed(5)}`);
    } else if (locationDenied) {
      lines.push('- ملاحظة: لم يمنح المتصفح إذن الموقع الجغرافي للمستخدم.');
    }
    if (Array.isArray(places) && places.length > 0) {
      lines.push('- الأماكن التي تم العثور عليها عبر خرائط Google:');
      places.slice(0, 5).forEach((p, idx) => {
        const ratingPart = p.rating !== null ? ` (التقييم: ${p.rating}★${p.userRatingCount ? ` من ${p.userRatingCount}` : ''})` : '';
        const addrPart = p.address ? ` — ${p.address}` : '';
        lines.push(`  ${idx + 1}. ${p.name}${addrPart}${ratingPart}`);
      });
    } else if (intent.searchQuery) {
      lines.push(`- لم ترجع خرائط Google نتائج مطابقة لـ "${intent.searchQuery}".`);
    }
    if (routeMetrics && (routeMetrics.distanceText || routeMetrics.durationText)) {
      lines.push(`- المسار بالسيارة: ${[routeMetrics.distanceText, routeMetrics.durationText].filter(Boolean).join(' · ')}`);
    }
    lines.push('- لا تخترع أي أسماء أو عناوين غير موجودة، وأشر إلى أن الخريطة التفاعلية مرفقة أدناه ضمن الرد.');
  } else {
    lines.push('[Live Google Maps context for this turn — cite only the real places or coordinates provided below]:');
    if (userLocation) {
      lines.push(`- User current coordinates: ${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)}`);
    } else if (locationDenied) {
      lines.push('- Note: Browser geolocation permission was not granted.');
    }
    if (Array.isArray(places) && places.length > 0) {
      lines.push('- Places returned by Google Maps:');
      places.slice(0, 5).forEach((p, idx) => {
        const ratingPart = p.rating !== null ? ` (Rating: ${p.rating}★${p.userRatingCount ? ` / ${p.userRatingCount}` : ''})` : '';
        const addrPart = p.address ? ` — ${p.address}` : '';
        lines.push(`  ${idx + 1}. ${p.name}${addrPart}${ratingPart}`);
      });
    } else if (intent.searchQuery) {
      lines.push(`- Google Maps returned no matching places for "${intent.searchQuery}".`);
    }
    if (routeMetrics && (routeMetrics.distanceText || routeMetrics.durationText)) {
      lines.push(`- Driving route: ${[routeMetrics.distanceText, routeMetrics.durationText].filter(Boolean).join(' · ')}`);
    }
    lines.push('- Do not fabricate addresses or places, and note that the interactive map is shown right below.');
  }

  return lines.join('\n');
}
