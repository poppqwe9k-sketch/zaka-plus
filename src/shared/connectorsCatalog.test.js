import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTORS_CATALOG,
  CONNECTORS_STORAGE_KEY,
  DEFAULT_CONNECTED_CONNECTOR_IDS,
  filterConnectors,
  loadConnectedConnectorIds,
  resolveConnectorsCopy,
  saveConnectedConnectorIds,
  toggleConnectorId
} from './connectorsCatalog.js';

test('exposes 50 unique connectors with verified cdn.simpleicons.org SVG URLs and 3 defaults enabled', () => {
  assert.equal(CONNECTORS_CATALOG.length, 50);
  const uniqueIds = new Set(CONNECTORS_CATALOG.map((item) => item.id));
  assert.equal(uniqueIds.size, 50);
  assert.ok(CONNECTORS_CATALOG.every((item) => (
    typeof item.logo === 'string'
    && item.logo.startsWith('https://cdn.simpleicons.org/')
    && item.logo !== 'https://simpleicons.org'
  )));
  assert.deepEqual(DEFAULT_CONNECTED_CONNECTOR_IDS, ['telegram', 'gmail', 'google-drive']);
  assert.equal(CONNECTORS_CATALOG[0].logo, 'https://cdn.simpleicons.org/telegram/26A5E4');
});

test('filterConnectors matches Arabic descriptions, English descriptions, and connector names', () => {
  assert.equal(filterConnectors('').length, 50);
  const googleMatches = filterConnectors('Google');
  assert.ok(googleMatches.length >= 9);
  assert.ok(googleMatches.some((item) => item.id === 'google-calendar'));
  assert.ok(googleMatches.some((item) => item.id === 'google-drive'));

  const arabicMatches = filterConnectors('البوتات');
  assert.equal(arabicMatches.length, 1);
  assert.equal(arabicMatches[0].id, 'telegram');
});

test('toggleConnectorId activates and deactivates connectors while ignoring unknown ids', () => {
  const afterEnable = toggleConnectorId(['telegram', 'gmail', 'google-drive'], 'cloudflare');
  assert.deepEqual(afterEnable, ['telegram', 'gmail', 'google-drive', 'cloudflare']);

  const afterDisable = toggleConnectorId(afterEnable, 'telegram');
  assert.deepEqual(afterDisable, ['gmail', 'google-drive', 'cloudflare']);

  const afterInvalid = toggleConnectorId(afterDisable, 'does-not-exist');
  assert.deepEqual(afterInvalid, ['gmail', 'google-drive', 'cloudflare']);
});

test('loadConnectedConnectorIds and saveConnectedConnectorIds persist cleanly and recover from invalid JSON', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value))
  };

  assert.deepEqual(loadConnectedConnectorIds(mockStorage), ['telegram', 'gmail', 'google-drive']);

  saveConnectedConnectorIds(['telegram', 'cloudflare', 'unknown-id'], mockStorage);
  assert.equal(store.has(CONNECTORS_STORAGE_KEY), true);
  assert.deepEqual(loadConnectedConnectorIds(mockStorage), ['telegram', 'cloudflare']);

  store.set(CONNECTORS_STORAGE_KEY, '{corrupt');
  assert.deepEqual(loadConnectedConnectorIds(mockStorage), ['telegram', 'gmail', 'google-drive']);
});

test('resolveConnectorsCopy returns localized Arabic and English labels', () => {
  const ar = resolveConnectorsCopy('ar');
  assert.equal(ar.activeBadge(3), '3 مفعّلة');
  assert.equal(ar.installedLabel, 'المثبّتة');

  const en = resolveConnectorsCopy('en');
  assert.equal(en.activeBadge(3), '3 active');
  assert.equal(en.installedLabel, 'Installed');
});
