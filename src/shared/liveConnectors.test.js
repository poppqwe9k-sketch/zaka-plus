import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTORS_CATALOG } from './connectorsCatalog.js';
import {
  buildConnectedPlatformsDirective,
  buildTelegramApiUrl,
  formatConnectedPlatformsSummary,
  getConnectorPlatformSpec,
  isGoogleOAuthConnectorId,
  isLiveApiConnectorId,
  loadSavedPlatformAccounts,
  normalizeStrictPlatformHost,
  parseDriveFilesOverview,
  parseGmailOverview,
  sanitizeConnectorSecret,
  saveSavedPlatformAccounts,
  validateGitHubToken,
  validatePlatformConnectInput,
  validateTelegramBotToken,
  validateTelegramSendInput
} from './liveConnectors.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
}

test('validates Telegram Bot tokens and builds proper api.telegram.org URLs', () => {
  assert.equal(validateTelegramBotToken('').valid, false);
  assert.equal(validateTelegramBotToken('invalid-token').valid, false);

  const valid = validateTelegramBotToken('123456789:ABCdefGHIjklMNOpqrSTUvwxYZ1234');
  assert.equal(valid.valid, true);
  assert.equal(
    buildTelegramApiUrl(valid.token, 'getMe'),
    'https://api.telegram.org/bot123456789%3AABCdefGHIjklMNOpqrSTUvwxYZ1234/getMe'
  );
  assert.equal(
    buildTelegramApiUrl(valid.token, 'sendMessage'),
    'https://api.telegram.org/bot123456789%3AABCdefGHIjklMNOpqrSTUvwxYZ1234/sendMessage'
  );
});

test('validates Telegram Chat ID and message text inputs cleanly', () => {
  assert.equal(validateTelegramSendInput('', 'hello').valid, false);
  assert.equal(validateTelegramSendInput('bad chat!', 'hello').valid, false);
  assert.equal(validateTelegramSendInput('123456789', '   ').valid, false);
  assert.equal(validateTelegramSendInput('-1001234567890', 'مرحباً من ذكاء بلس').valid, true);
  assert.equal(validateTelegramSendInput('@thaka_channel', 'Test message').valid, true);
});

test('validates GitHub tokens and sanitizes accidental secret leaks', () => {
  assert.equal(validateGitHubToken('').valid, false);
  assert.equal(validateGitHubToken('ghp_short').valid, false);
  const token = 'ghp_1234567890abcdefghij1234567890abcd';
  assert.equal(validateGitHubToken(token).valid, true);

  const botToken = '987654321:XYZabcDEFghiJKLmnoPQRstuVWX1234';
  const redacted = sanitizeConnectorSecret(
    `Failed calling https://api.telegram.org/bot${botToken}/getMe with ${token}`,
    botToken
  );
  assert.equal(redacted.includes(botToken), false);
  assert.equal(redacted.includes(token), false);
});

test('parses Gmail profile and Drive file list payloads cleanly', () => {
  const gmail = parseGmailOverview(
    { emailAddress: 'user@example.com', messagesTotal: 42 },
    { messages: [{ id: 'm1' }, { id: 'm2' }] }
  );
  assert.deepEqual(gmail, {
    emailAddress: 'user@example.com',
    messagesTotal: 42,
    recentMessageCount: 2
  });

  const drive = parseDriveFilesOverview({
    files: [
      { id: 'f1', name: 'Project Plan.docx', mimeType: 'application/vnd.google-apps.document' },
      { id: 'f2', name: 'Budget.xlsx', mimeType: 'application/vnd.google-apps.spreadsheet' },
      { id: 'f3', name: '   ' }
    ]
  });
  assert.equal(drive.count, 2);
  assert.equal(drive.files[0].name, 'Project Plan.docx');
});

test('covers all 50 connectors in CONNECTORS_CATALOG with valid platform specs', () => {
  assert.equal(CONNECTORS_CATALOG.length, 50);
  for (const item of CONNECTORS_CATALOG) {
    assert.equal(isLiveApiConnectorId(item.id), true, `Expected ${item.id} to be live-connectable`);
    const spec = getConnectorPlatformSpec(item.id);
    assert.ok(spec && typeof spec.mode === 'string', `Missing platform spec for ${item.id}`);
  }
  assert.equal(isLiveApiConnectorId('spotify'), true);
  assert.equal(isLiveApiConnectorId('unknown-connector'), false);
  assert.equal(isGoogleOAuthConnectorId('google-calendar'), true);
  assert.equal(isGoogleOAuthConnectorId('google-sheets'), true);
  assert.equal(isGoogleOAuthConnectorId('spotify'), false);
});

test('validates strict hosts and platform connection inputs against SSRF', () => {
  assert.equal(normalizeStrictPlatformHost('https://myshop.myshopify.com/admin', '.myshopify.com'), 'myshop.myshopify.com');
  assert.equal(normalizeStrictPlatformHost('http://127.0.0.1:8080/evil', '.myshopify.com'), '');
  assert.equal(normalizeStrictPlatformHost('evil.example.com', '.atlassian.net'), '');

  assert.equal(validatePlatformConnectInput('shopify', { secondary: 'evil.com', token: 'shpat_1234567890' }).valid, false);
  assert.equal(validatePlatformConnectInput('shopify', { secondary: 'myshop.myshopify.com', token: 'shpat_1234567890' }).valid, true);
  assert.equal(validatePlatformConnectInput('jira', { secondary: 'team.atlassian.net', token: 'me@a.com:tok123' }).valid, true);
  assert.equal(validatePlatformConnectInput('supabase', { secondary: 'https://abcxyz.supabase.co', token: 'eyJ0123456789' }).valid, true);
  assert.equal(validatePlatformConnectInput('firebase', { token: 'Bad Project!' }).valid, false);
  assert.equal(validatePlatformConnectInput('firebase', { token: 'plus-ai-prod' }).valid, true);
  assert.equal(validatePlatformConnectInput('stack-overflow', { token: 'abc' }).valid, false);
  assert.equal(validatePlatformConnectInput('stack-overflow', { token: '22656' }).valid, true);
  assert.equal(validatePlatformConnectInput('wikipedia', {}).valid, true);
  assert.equal(validatePlatformConnectInput('not-real', { token: '123456789012' }).valid, false);
});

test('persists non-secret platform account summaries and formats chat context safely', () => {
  const storage = createMemoryStorage();
  saveSavedPlatformAccounts({
    notion: { label: 'Plus Workspace', detail: 'bot', verifiedAt: 1000 },
    'invalid-id': { label: 'Should skip', detail: '' }
  }, storage);

  const loaded = loadSavedPlatformAccounts(storage);
  assert.equal(loaded.notion.label, 'Plus Workspace');
  assert.equal(loaded['invalid-id'], undefined);

  const summary = formatConnectedPlatformsSummary(
    ['telegram', 'github', 'google-calendar', 'notion', 'spotify'],
    {
      telegram: { token: 'SECRET_BOT_TOKEN', bot: { username: 'plus_bot' } },
      github: { account: { login: 'devuser' } },
      workspace: { email: 'user@example.com' },
      accounts: loaded
    }
  );
  assert.deepEqual(summary, [
    { id: 'telegram', name: 'Telegram', accountLabel: '@plus_bot' },
    { id: 'github', name: 'GitHub', accountLabel: '@devuser' },
    { id: 'google-calendar', name: 'Google Calendar', accountLabel: 'user@example.com' },
    { id: 'notion', name: 'Notion', accountLabel: 'Plus Workspace' },
    { id: 'spotify', name: 'Spotify' }
  ]);

  const directive = buildConnectedPlatformsDirective(summary);
  assert.ok(directive.includes('Telegram (@plus_bot)'));
  assert.ok(directive.includes('Notion (Plus Workspace)'));
  assert.equal(directive.includes('SECRET_BOT_TOKEN'), false);
});
