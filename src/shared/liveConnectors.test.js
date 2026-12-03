import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTelegramApiUrl,
  isLiveApiConnectorId,
  parseDriveFilesOverview,
  parseGmailOverview,
  sanitizeConnectorSecret,
  validateGitHubToken,
  validateTelegramBotToken,
  validateTelegramSendInput
} from './liveConnectors.js';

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
  assert.equal(isLiveApiConnectorId('telegram'), true);
  assert.equal(isLiveApiConnectorId('github'), true);
  assert.equal(isLiveApiConnectorId('gmail'), true);
  assert.equal(isLiveApiConnectorId('google-drive'), true);
  assert.equal(isLiveApiConnectorId('spotify'), false);
});
