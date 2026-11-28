import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary
} from '@vis.gl/react-google-maps';
import {
  DEFAULT_MAP_CENTER,
  GMP_ATTRIBUTION_ID,
  formatRouteMetrics,
  isMapsQuotaError,
  normalizeGooglePlace
} from '../utils/mapsHelpers.js';

const MAP_LIBRARIES = ['places', 'marker', 'routes'];

function InlineMarkerWithInfo({ place, isSelected, onSelect }) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.position}
        title={place.name}
        onClick={() => onSelect(place)}
      >
        <Pin
          background={isSelected ? '#e11d48' : '#2563eb'}
          borderColor={isSelected ? '#9f1239' : '#1e40af'}
          glyphColor="#ffffff"
          scale={isSelected ? 1.18 : 1}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={240}
          onCloseClick={() => onSelect(null)}
        >
          <div className="maps-infowindow">
            <strong className="maps-infowindow-title">{place.name}</strong>
            {place.address && <p className="maps-infowindow-address">{place.address}</p>}
            {place.rating !== null && (
              <p className="maps-infowindow-rating">
                ★ {place.rating}
                {place.userRatingCount !== null ? ` (${place.userRatingCount})` : ''}
              </p>
            )}
            {place.googleMapsUri && (
              <a
                href={place.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="maps-infowindow-link"
              >
                Google Maps ↗
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function InlineChatMapInner({
  mapData,
  langCode,
  t
}) {
  const map = useMap();
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const initialPlaces = Array.isArray(mapData?.places) ? mapData.places : [];
  const [places, setPlaces] = useState(initialPlaces);
  const [selectedPlace, setSelectedPlace] = useState(initialPlaces[0] || null);
  const [userLocation, setUserLocation] = useState(mapData?.userLocation || null);
  const [routeMetrics, setRouteMetrics] = useState(mapData?.routeMetrics || null);
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState('');

  const polylinesRef = useRef([]);
  const rehydratedRef = useRef(false);

  const clearPolylines = useCallback(() => {
    for (const line of polylinesRef.current) {
      try {
        line.setMap(null);
      } catch {
        // Ignore cleanup errors.
      }
    }
    polylinesRef.current = [];
  }, []);

  useEffect(() => () => clearPolylines(), [clearPolylines]);

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [loadingStatus]);

  // If restored from Firestore without cached place fields, run a fresh live lookup.
  useEffect(() => {
    if (rehydratedRef.current || places.length > 0 || !mapData?.query || !placesLib?.Place?.searchByText) {
      return;
    }
    rehydratedRef.current = true;
    const req = {
      textQuery: mapData.query,
      fields: [
        'id',
        'displayName',
        'formattedAddress',
        'location',
        'viewport',
        'rating',
        'userRatingCount',
        'googleMapsURI'
      ],
      maxResultCount: 5,
      language: langCode || 'ar'
    };
    if (userLocation) {
      req.locationBias = { center: userLocation, radius: 15000 };
    }
    placesLib.Place.searchByText(req)
      .then((res) => {
        const list = (Array.isArray(res?.places) ? res.places : [])
          .map(normalizeGooglePlace)
          .filter(Boolean);
        if (list.length > 0) {
          setPlaces(list);
          setSelectedPlace(list[0]);
        }
      })
      .catch((err) => {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });
  }, [places.length, mapData?.query, placesLib, langCode, userLocation]);

  useEffect(() => {
    if (!map) return;
    if (selectedPlace?.viewport) {
      map.fitBounds(selectedPlace.viewport);
    } else if (selectedPlace?.position) {
      map.panTo(selectedPlace.position);
    } else if (userLocation) {
      map.panTo(userLocation);
    }
  }, [map, selectedPlace, userLocation]);

  const handleComputeDirections = useCallback(async () => {
    if (!selectedPlace?.position || !routesLib?.Route?.computeRoutes || !map) return;
    setRouting(true);
    setRouteError('');
    clearPolylines();
    try {
      let origin = userLocation;
      if (!origin && typeof navigator !== 'undefined' && navigator.geolocation) {
        origin = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            (geoErr) => reject(geoErr),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
          );
        });
        setUserLocation(origin);
      }
      if (!origin) {
        setRouteError(t.mapsLocationError);
        return;
      }

      const routeRes = await routesLib.Route.computeRoutes({
        origin,
        destination: selectedPlace.position,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport']
      });
      const primary = routeRes?.routes?.[0];
      if (!primary) {
        setRouteError(t.mapsNoRouteFound);
        return;
      }
      if (typeof primary.createPolylines === 'function') {
        const lines = primary.createPolylines();
        for (const line of lines) {
          line.setOptions({ strokeColor: '#2563eb', strokeWeight: 5 });
          line.setMap(map);
        }
        polylinesRef.current = lines;
      }
      if (primary.viewport) {
        map.fitBounds(primary.viewport);
      }
      setRouteMetrics(formatRouteMetrics(primary.distanceMeters, primary.durationMillis, langCode));
    } catch (err) {
      if (isMapsQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setRouteError(t.mapsQuotaError);
      } else {
        setRouteError(t.mapsRouteError);
      }
    } finally {
      setRouting(false);
    }
  }, [selectedPlace, routesLib, map, userLocation, clearPolylines, langCode, t]);

  const initialCenter = selectedPlace?.position || userLocation || mapData?.center || DEFAULT_MAP_CENTER;
  const initialZoom = selectedPlace?.position || userLocation ? 14 : 12;

  return (
    <div className="inline-chat-map-card" data-testid="inline-chat-map-card">
      {loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
        <div className="maps-canvas-fallback" role="alert">
          {t.mapsLoadFailed}
        </div>
      ) : (
        <div className="inline-chat-map-stage">
          {!isLoaded && (
            <div className="maps-canvas-loading" role="status">
              {t.mapsLoadingNotice}
            </div>
          )}
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={initialCenter}
            defaultZoom={initialZoom}
            gestureHandling="greedy"
            internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
            style={{ width: '100%', height: '100%' }}
          >
            {userLocation && (
              <AdvancedMarker position={userLocation} title={t.mapsMyLocation}>
                <Pin background="#16a34a" borderColor="#166534" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}

            {places.map((place) => (
              <InlineMarkerWithInfo
                key={place.id}
                place={place}
                isSelected={selectedPlace?.id === place.id}
                onSelect={(clicked) => {
                  setSelectedPlace(clicked);
                  clearPolylines();
                }}
              />
            ))}
          </GoogleMap>
        </div>
      )}

      {routeError && (
        <div className="maps-feedback maps-feedback-error" role="alert">
          {routeError}
        </div>
      )}

      {selectedPlace && (
        <div className="inline-chat-map-place-summary">
          <div className="maps-selected-info">
            <div className="maps-selected-title-row">
              <strong>{selectedPlace.name}</strong>
              {selectedPlace.rating !== null && (
                <span className="maps-selected-rating">★ {selectedPlace.rating}</span>
              )}
            </div>
            {selectedPlace.address && (
              <p className="maps-selected-address">{selectedPlace.address}</p>
            )}
            {routeMetrics && (routeMetrics.distanceText || routeMetrics.durationText) && (
              <p className="maps-route-summary">
                {t.mapsRouteSummaryLabel}:{' '}
                {[routeMetrics.distanceText, routeMetrics.durationText].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>

          <div className="maps-selected-actions">
            <button
              type="button"
              className="maps-secondary-btn inline-map-action-btn"
              onClick={handleComputeDirections}
              disabled={routing}
            >
              {routing ? t.mapsCalculatingRoute : t.mapsDirectionsButton}
            </button>

            {selectedPlace.googleMapsUri && (
              <a
                href={selectedPlace.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="maps-secondary-btn maps-link-btn inline-map-action-btn"
              >
                {t.mapsOpenInGoogleMaps}
              </a>
            )}
          </div>
        </div>
      )}

      {!selectedPlace && userLocation && (
        <div className="inline-chat-map-place-summary">
          <div className="maps-selected-info">
            <div className="maps-selected-title-row">
              <strong>{t.mapsMyLocation}</strong>
            </div>
            <p className="maps-selected-address" dir="ltr">
              {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}
            </p>
          </div>
          <div className="maps-selected-actions">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${userLocation.lat},${userLocation.lng}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="maps-secondary-btn maps-link-btn inline-map-action-btn"
            >
              {t.mapsOpenInGoogleMaps}
            </a>
          </div>
        </div>
      )}

      {places.length > 1 && (
        <div className="maps-results-strip" role="list">
          {places.map((place) => (
            <button
              key={place.id}
              type="button"
              role="listitem"
              className={`maps-result-chip ${selectedPlace?.id === place.id ? 'maps-result-chip-active' : ''}`}
              onClick={() => {
                setSelectedPlace(place);
                clearPolylines();
              }}
            >
              <span>{place.name}</span>
              {place.rating !== null && <small>★ {place.rating}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function InlineChatMapCard({
  apiKey,
  mapData,
  langCode = 'ar',
  t = {}
}) {
  if (!mapData || !apiKey) return null;

  return (
    <APIProvider
      apiKey={apiKey}
      language={langCode || 'ar'}
      libraries={MAP_LIBRARIES}
    >
      <InlineChatMapInner
        mapData={mapData}
        langCode={langCode}
        t={t}
      />
    </APIProvider>
  );
}
