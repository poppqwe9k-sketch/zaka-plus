import test from 'node:test';
import assert from 'node:assert/strict';
import { handleConnectorsRequest } from './connectors.js';

function makePost(payload) {
  return new Request('https://thaka.local/api/connectors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

test('telegram_verify calls api.telegram.org getMe and returns sanitized bot profile', async () => {
  const token = '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ1234';
  let requestedUrl = '';

  const res = await handleConnectorsRequest({
    request: makePost({ action: 'telegram_verify', token }),
    fetchImpl: async (url) => {
      requestedUrl = url;
      return new Response(
        JSON.stringify({ ok: true, result: { id: 99, username: 'thaka_plus_bot', first_name: 'Thaka Bot' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });

  assert.equal(res.status, 200);
  assert.ok(requestedUrl.startsWith('https://api.telegram.org/bot'));
  assert.ok(requestedUrl.endsWith('/getMe'));
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.bot.username, 'thaka_plus_bot');
});

test('telegram_send validates input and forwards sendMessage to Telegram Bot API', async () => {
  const token = '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ1234';
  let sentBody = null;

  const badRes = await handleConnectorsRequest({
    request: makePost({ action: 'telegram_send', token, chatId: '', text: 'hi' }),
    fetchImpl: async () => {
      throw new Error('Should not call fetch on invalid input');
    }
  });
  assert.equal(badRes.status, 400);

  const okRes = await handleConnectorsRequest({
    request: makePost({ action: 'telegram_send', token, chatId: '100200300', text: 'مرحباً من ذكاء بلس' }),
    fetchImpl: async (url, init) => {
      assert.ok(url.startsWith('https://api.telegram.org/bot'));
      assert.ok(url.endsWith('/sendMessage'));
      sentBody = JSON.parse(init.body);
      return new Response(
        JSON.stringify({ ok: true, result: { message_id: 77 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });

  assert.equal(okRes.status, 200);
  assert.deepEqual(sentBody, { chat_id: '100200300', text: 'مرحباً من ذكاء بلس' });
  const data = await okRes.json();
  assert.equal(data.ok, true);
  assert.equal(data.messageId, 77);
});

test('github_verify calls api.github.com/user with Bearer header and redacts secrets on errors', async () => {
  const token = 'ghp_1234567890abcdefghij1234567890abcd';
  let authHeader = '';

  const okRes = await handleConnectorsRequest({
    request: makePost({ action: 'github_verify', token }),
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.github.com/user');
      authHeader = init.headers.Authorization;
      return new Response(
        JSON.stringify({ login: 'thaka-dev', name: 'Thaka Developer', public_repos: 12 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });

  assert.equal(okRes.status, 200);
  assert.equal(authHeader, `Bearer ${token}`);
  const okData = await okRes.json();
  assert.equal(okData.account.login, 'thaka-dev');
  assert.equal(okData.account.publicRepos, 12);

  const errRes = await handleConnectorsRequest({
    request: makePost({ action: 'github_verify', token }),
    fetchImpl: async () => new Response(
      JSON.stringify({ message: `Bad credentials for ${token}` }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    )
  });

  assert.equal(errRes.status, 401);
  const errData = await errRes.json();
  assert.equal(errData.ok, false);
  assert.equal(errData.error.includes(token), false);
});
