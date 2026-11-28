import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GMP_ATTRIBUTION_ID,
  GMP_QUOTA_DOCS_URL,
  buildMapsGroundingPromptContext,
  detectLocationOrPlaceIntent,
  formatRouteMetrics,
  isMapsQuotaError,
  normalizeGooglePlace,
  sanitizeExternalMapsUrl,
  sanitizeMapMetaForStorage,
  toLatLngLiteral
} from './mapsHelpers.js';

test('exposes mandatory AI Studio attribution ID and docs link with utm_campaign', () => {
  assert.equal(GMP_ATTRIBUTION_ID, 'gmp_mcp_codeassist_v1_aistudio');
  assert.ok(GMP_QUOTA_DOCS_URL.includes('utm_campaign=gmp_mcp_codeassist_v1_aistudio'));
});

test('toLatLngLiteral normalizes both POJO literals and Google Maps LatLng methods', () => {
  assert.deepEqual(toLatLngLiteral({ lat: 33.3152, lng: 44.3661 }), { lat: 33.3152, lng: 44.3661 });
  assert.deepEqual(
    toLatLngLiteral({ lat: () => 25.2048, lng: () => 55.2708 }),
    { lat: 25.2048, lng: 55.2708 }
  );
  assert.equal(toLatLngLiteral({ lat: 999, lng: 10 }), null);
  assert.equal(toLatLngLiteral(null), null);
});

test('normalizeGooglePlace transforms live Places API (New) results cleanly', () => {
  const normalized = normalizeGooglePlace({
    id: 'ChIJ123',
    displayName: 'Baghdad Mall',
    formattedAddress: 'Al-Harthiya, Baghdad, Iraq',
    location: { lat: () => 33.3095, lng: () => 44.3612 },
    rating: 4.56,
    userRatingCount: 1200,
    googleMapsURI: 'https://maps.google.com/?cid=123'
  });

  assert.deepEqual(normalized, {
    id: 'ChIJ123',
    name: 'Baghdad Mall',
    address: 'Al-Harthiya, Baghdad, Iraq',
    position: { lat: 33.3095, lng: 44.3612 },
    viewport: null,
    rating: 4.6,
    userRatingCount: 1200,
    googleMapsUri: 'https://maps.google.com/?cid=123'
  });
  assert.equal(normalizeGooglePlace({ displayName: 'Missing location' }), null);
});

test('sanitizeExternalMapsUrl allows only http(s) URLs', () => {
  assert.equal(sanitizeExternalMapsUrl('https://maps.google.com/?q=baghdad'), 'https://maps.google.com/?q=baghdad');
  assert.equal(sanitizeExternalMapsUrl('javascript:alert(1)'), '');
});

test('isMapsQuotaError flags genuine quota errors without false positives on empty results', () => {
  assert.equal(isMapsQuotaError({ status: 429 }), true);
  assert.equal(isMapsQuotaError({ error: { status: 'RESOURCE_EXHAUSTED' } }), true);
  assert.equal(isMapsQuotaError({ status: 'OVER_QUERY_LIMIT' }), true);
  assert.equal(isMapsQuotaError(new Error('OverQuotaMapError: daily quota exceeded')), true);
  assert.equal(isMapsQuotaError('QuotaExceededError'), true);

  assert.equal(isMapsQuotaError({ status: 'ZERO_RESULTS' }), false);
  assert.equal(isMapsQuotaError(new Error('No places found for query')), false);
  assert.equal(isMapsQuotaError({ status: 404 }), false);
  assert.equal(isMapsQuotaError(null), false);
});

test('formatRouteMetrics formats meters/km and minutes/hours in Arabic and English', () => {
  assert.deepEqual(formatRouteMetrics(850, 180000, 'ar'), {
    distanceText: '850 م',
    durationText: '3 دقيقة'
  });
  assert.deepEqual(formatRouteMetrics(15400, 4500000, 'en'), {
    distanceText: '15.4 km',
    durationText: '1h 15m'
  });
});

test('detectLocationOrPlaceIntent detects current location, nearby places, addresses, and directions without website false positives', () => {
  assert.deepEqual(detectLocationOrPlaceIntent('ما هو موقعي الحالي؟'), {
    isMapsQuery: true,
    intentType: 'current_location',
    searchQuery: '',
    needsGeolocation: true,
    wantsDirections: false
  });

  const nearbyAr = detectLocationOrPlaceIntent('أين أقرب مطعم من موقعي؟');
  assert.equal(nearbyAr.isMapsQuery, true);
  assert.equal(nearbyAr.intentType, 'nearby');
  assert.equal(nearbyAr.needsGeolocation, true);
  assert.equal(nearbyAr.searchQuery, 'مطعم');

  const nearbyEn = detectLocationOrPlaceIntent('Find nearest pharmacy near me');
  assert.equal(nearbyEn.isMapsQuery, true);
  assert.equal(nearbyEn.intentType, 'nearby');
  assert.equal(nearbyEn.needsGeolocation, true);
  assert.equal(nearbyEn.searchQuery, 'pharmacy');

  const placeAr = detectLocationOrPlaceIntent('أين يقع مول المنصور؟');
  assert.equal(placeAr.isMapsQuery, true);
  assert.equal(placeAr.intentType, 'place_search');
  assert.equal(placeAr.needsGeolocation, false);
  assert.equal(placeAr.searchQuery, 'مول المنصور');

  const dirEn = detectLocationOrPlaceIntent('Directions to Baghdad International Airport');
  assert.equal(dirEn.isMapsQuery, true);
  assert.equal(dirEn.intentType, 'directions');
  assert.equal(dirEn.needsGeolocation, true);
  assert.equal(dirEn.wantsDirections, true);
  assert.equal(dirEn.searchQuery, 'Baghdad International Airport');

  const nearbyCategoryAr = detectLocationOrPlaceIntent('صيدلية قريبة');
  assert.equal(nearbyCategoryAr.isMapsQuery, true);
  assert.equal(nearbyCategoryAr.intentType, 'nearby');
  assert.equal(nearbyCategoryAr.needsGeolocation, true);
  assert.equal(nearbyCategoryAr.searchQuery, 'صيدلية');

  const cityPlaceAr = detectLocationOrPlaceIntent('أفضل مطاعم في بغداد');
  assert.equal(cityPlaceAr.isMapsQuery, true);
  assert.equal(cityPlaceAr.intentType, 'place_search');
  assert.equal(cityPlaceAr.needsGeolocation, false);
  assert.equal(cityPlaceAr.searchQuery, 'مطاعم في بغداد');

  const cityPlaceEn = detectLocationOrPlaceIntent('Best coffee shops in Dubai');
  assert.equal(cityPlaceEn.isMapsQuery, true);
  assert.equal(cityPlaceEn.intentType, 'place_search');
  assert.equal(cityPlaceEn.needsGeolocation, false);
  assert.equal(cityPlaceEn.searchQuery, 'coffee shops in Dubai');

  // Negative cases: coding/websites/media/normal chat
  assert.equal(detectLocationOrPlaceIntent('كيف أنشئ موقع إلكتروني بلغة React؟').isMapsQuery, false);
  assert.equal(detectLocationOrPlaceIntent('فيديو يوتيوب عن مطاعم بغداد').isMapsQuery, false);
  assert.equal(detectLocationOrPlaceIntent('ما هي عاصمة اليابان؟').isMapsQuery, false);
});

test('sanitizeMapMetaForStorage keeps only compact query/coordinates without caching raw place lists', () => {
  const sanitized = sanitizeMapMetaForStorage({
    query: 'مول المنصور',
    intentType: 'place_search',
    center: { lat: 33.3152, lng: 44.3661 },
    places: [{ id: 'ChIJ1', name: 'Ignored' }]
  });
  assert.deepEqual(sanitized, {
    query: 'مول المنصور',
    intentType: 'place_search',
    center: { lat: 33.3152, lng: 44.3661 }
  });
  assert.equal(sanitizeMapMetaForStorage(null), null);
});

test('buildMapsGroundingPromptContext summarizes live coordinates and places truthfully', () => {
  const ctx = buildMapsGroundingPromptContext({
    intent: { isMapsQuery: true, intentType: 'nearby', searchQuery: 'مطعم' },
    userLocation: { lat: 33.3152, lng: 44.3661 },
    places: [{ name: 'مطعم الصمد', address: 'المنصور، بغداد', rating: 4.5, userRatingCount: 320 }],
    langCode: 'ar'
  });
  assert.ok(ctx.includes('مطعم الصمد'));
  assert.ok(ctx.includes('33.31520'));
});
