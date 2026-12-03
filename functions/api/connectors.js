import {
  buildTelegramApiUrl,
  sanitizeConnectorSecret,
  validateGitHubToken,
  validateTelegramBotToken,
  validateTelegramSendInput
} from '../../src/shared/liveConnectors.js';

const GITHUB_USER_URL = 'https://api.github.com/user';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store'
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

export async function handleConnectorsRequest({ request, fetchImpl = fetch }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return json({ ok: false, error: 'Method Not Allowed' }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'تعذر قراءة الطلب؛ يجب أن يكون JSON صالحاً.' }, 400);
  }

  const action = typeof body?.action === 'string' ? body.action.trim() : '';

  if (action === 'telegram_verify') {
    const tokenCheck = validateTelegramBotToken(body?.token);
    if (!tokenCheck.valid) {
      return json({ ok: false, error: tokenCheck.error }, 400);
    }

    try {
      const upstream = await fetchImpl(buildTelegramApiUrl(tokenCheck.token, 'getMe'), {
        method: 'GET',
        headers: { Accept: 'application/json' }
      });
      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data?.ok || !data?.result) {
        const desc = sanitizeConnectorSecret(data?.description || '', tokenCheck.token);
        return json({
          ok: false,
          error: desc ? `فشل التحقق من بوت تليجرام: ${desc}` : 'توكن تليجرام غير صالح أو تم إلغاؤه.'
        }, upstream.status === 401 || upstream.status === 404 ? 401 : 400);
      }

      return json({
        ok: true,
        bot: {
          id: data.result.id,
          username: data.result.username || '',
          firstName: data.result.first_name || 'Telegram Bot'
        }
      }, 200);
    } catch (error) {
      return json({
        ok: false,
        error: sanitizeConnectorSecret(
          error instanceof Error ? error.message : 'تعذر الاتصال بخادم Telegram API حالياً.',
          tokenCheck.token
        ) || 'تعذر الاتصال بخادم Telegram API حالياً.'
      }, 502);
    }
  }

  if (action === 'telegram_send') {
    const tokenCheck = validateTelegramBotToken(body?.token);
    if (!tokenCheck.valid) {
      return json({ ok: false, error: tokenCheck.error }, 400);
    }
    const msgCheck = validateTelegramSendInput(body?.chatId, body?.text);
    if (!msgCheck.valid) {
      return json({ ok: false, error: msgCheck.error }, 400);
    }

    try {
      const upstream = await fetchImpl(buildTelegramApiUrl(tokenCheck.token, 'sendMessage'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          chat_id: msgCheck.chatId,
          text: msgCheck.text
        })
      });
      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data?.ok) {
        const desc = sanitizeConnectorSecret(data?.description || '', tokenCheck.token);
        return json({
          ok: false,
          error: desc
            ? `تعذر إرسال الرسالة عبر تليجرام: ${desc}`
            : 'تعذر إرسال الرسالة. تأكد من Chat ID وأن البوت يملك صلاحية مراسلة هذا الحساب.'
        }, upstream.status >= 400 && upstream.status < 500 ? 400 : 502);
      }

      return json({
        ok: true,
        messageId: data.result?.message_id ?? null,
        chatId: msgCheck.chatId
      }, 200);
    } catch (error) {
      return json({
        ok: false,
        error: sanitizeConnectorSecret(
          error instanceof Error ? error.message : 'تعذر الاتصال بخادم Telegram API أثناء الإرسال.',
          tokenCheck.token
        ) || 'تعذر الاتصال بخادم Telegram API أثناء الإرسال.'
      }, 502);
    }
  }

  if (action === 'github_verify') {
    const tokenCheck = validateGitHubToken(body?.token);
    if (!tokenCheck.valid) {
      return json({ ok: false, error: tokenCheck.error }, 400);
    }

    try {
      const upstream = await fetchImpl(GITHUB_USER_URL, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${tokenCheck.token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'ThakaPlus-Connectors'
        }
      });
      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data?.login) {
        const msg = sanitizeConnectorSecret(data?.message || '', tokenCheck.token);
        return json({
          ok: false,
          error: msg
            ? `توكن GitHub غير صالح: ${msg}`
            : 'فشل التحقق من توكن GitHub. تأكد من صلاحيته.'
        }, upstream.status === 401 || upstream.status === 403 ? upstream.status : 400);
      }

      return json({
        ok: true,
        account: {
          login: data.login,
          name: data.name || data.login,
          publicRepos: Number.isFinite(Number(data.public_repos)) ? Number(data.public_repos) : 0,
          avatarUrl: typeof data.avatar_url === 'string' ? data.avatar_url : ''
        }
      }, 200);
    } catch (error) {
      return json({
        ok: false,
        error: sanitizeConnectorSecret(
          error instanceof Error ? error.message : 'تعذر الاتصال بخادم GitHub API حالياً.',
          tokenCheck.token
        ) || 'تعذر الاتصال بخادم GitHub API حالياً.'
      }, 502);
    }
  }

  return json({ ok: false, error: 'إجراء الموصل المطلوب غير مدعوم.' }, 400);
}

export async function onRequestPost({ request }) {
  return handleConnectorsRequest({ request });
}
