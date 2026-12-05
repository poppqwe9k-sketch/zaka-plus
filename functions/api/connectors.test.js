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

test('platform_verify supports API token platforms (Cloudflare, Notion, Discord) and redacts secrets', async () => {
  const cfToken = 'cf_token_secret_1234567890';
  const cfRes = await handleConnectorsRequest({
    request: makePost({ action: 'platform_verify', connectorId: 'cloudflare', token: cfToken }),
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.cloudflare.com/client/v4/user/tokens/verify');
      assert.equal(init.headers.Authorization, `Bearer ${cfToken}`);
      return new Response(
        JSON.stringify({ success: true, result: { status: 'active' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });
  assert.equal(cfRes.status, 200);
  const cfData = await cfRes.json();
  assert.equal(cfData.account.label, 'Cloudflare Active');

  const notionToken = 'ntn_secret_1234567890';
  const notionRes = await handleConnectorsRequest({
    request: makePost({ action: 'platform_verify', connectorId: 'notion', token: notionToken }),
    fetchImpl: async () => {
      throw new Error(`Network failed with ${notionToken}`);
    }
  });
  assert.equal(notionRes.status, 502);
  const notionErr = await notionRes.json();
  assert.equal(notionErr.ok, false);
  assert.equal(notionErr.error.includes(notionToken), false);

  const webhookUrl = 'https://discord.com/api/webhooks/123456789012345678/abcDEF_12345';
  const discordRes = await handleConnectorsRequest({
    request: makePost({ action: 'platform_verify', connectorId: 'discord', token: webhookUrl }),
    fetchImpl: async (url) => {
      assert.equal(url, webhookUrl);
      return new Response(
        JSON.stringify({ id: '123', name: 'Plus Alerts', channel_id: '456' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });
  assert.equal(discordRes.status, 200);
  const discordData = await discordRes.json();
  assert.equal(discordData.account.label, 'Plus Alerts');
});

test('platform_verify validates dual-field hosts (Shopify/Jira) against SSRF and verifies public/service platforms', async () => {
  const ssrfRes = await handleConnectorsRequest({
    request: makePost({
      action: 'platform_verify',
      connectorId: 'shopify',
      secondary: '169.254.169.254',
      token: 'shpat_123456789012'
    }),
    fetchImpl: async () => {
      throw new Error('Should reject disallowed Shopify host before fetch');
    }
  });
  assert.equal(ssrfRes.status, 400);

  const shopRes = await handleConnectorsRequest({
    request: makePost({
      action: 'platform_verify',
      connectorId: 'shopify',
      secondary: 'https://plus-demo.myshopify.com/admin',
      token: 'shpat_123456789012'
    }),
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://plus-demo.myshopify.com/admin/api/2024-01/shop.json');
      assert.equal(init.headers['X-Shopify-Access-Token'], 'shpat_123456789012');
      return new Response(
        JSON.stringify({ shop: { name: 'Plus Demo Store' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });
  assert.equal(shopRes.status, 200);
  const shopData = await shopRes.json();
  assert.equal(shopData.account.label, 'Plus Demo Store');

  const redditRes = await handleConnectorsRequest({
    request: makePost({ action: 'platform_verify', connectorId: 'reddit', token: 'u/spez' }),
    fetchImpl: async (url) => {
      assert.equal(url, 'https://www.reddit.com/user/spez/about.json');
      return new Response(
        JSON.stringify({ data: { name: 'spez', total_karma: 999 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  });
  assert.equal(redditRes.status, 200);
  const redditData = await redditRes.json();
  assert.equal(redditData.account.label, 'u/spez');

  const mapsRes = await handleConnectorsRequest({
    request: makePost({ action: 'platform_verify', connectorId: 'google-maps' }),
    env: { GOOGLE_MAPS_API_KEY: 'test-maps-key' },
    fetchImpl: async () => {
      throw new Error('google-maps verify should not hit external fetch');
    }
  });
  assert.equal(mapsRes.status, 200);
  const mapsData = await mapsRes.json();
  assert.equal(mapsData.account.label, 'Google Maps Ready');
  assert.equal(mapsData.account.detail, 'Places & Routes Active');
});
