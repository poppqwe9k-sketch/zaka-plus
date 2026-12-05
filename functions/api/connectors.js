import {
  buildTelegramApiUrl,
  normalizeStrictPlatformHost,
  sanitizeConnectorSecret,
  validateGitHubToken,
  validatePlatformConnectInput,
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

function toBase64Ascii(str) {
  if (typeof btoa === 'function') {
    return btoa(str);
  }
  return Buffer.from(str, 'utf8').toString('base64');
}

async function verifyGenericPlatform({ connectorId, token, secondary, fetchImpl, env }) {
  const headersBase = {
    Accept: 'application/json',
    'User-Agent': 'PlusAI-Connectors/1.0'
  };

  switch (connectorId) {
    case 'cloudflare': {
      const res = await fetchImpl('https://api.cloudflare.com/client/v4/user/tokens/verify', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        return { ok: false, status: res.status || 401, error: 'توكن Cloudflare غير صالح أو منتهي.' };
      }
      return {
        ok: true,
        account: { label: 'Cloudflare Active', detail: data.result?.status || 'active' }
      };
    }

    case 'discord': {
      const webhookMatch = token.match(/^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/(\d+)\/([A-Za-z0-9_-]+)$/);
      if (webhookMatch) {
        const res = await fetchImpl(`https://discord.com/api/webhooks/${webhookMatch[1]}/${webhookMatch[2]}`, {
          method: 'GET',
          headers: headersBase
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.id) {
          return { ok: false, status: res.status || 401, error: 'رابط Discord Webhook غير صالح.' };
        }
        return {
          ok: true,
          account: { label: data.name || 'Discord Webhook', detail: `Webhook #${data.channel_id || data.id}` }
        };
      }
      const cleanBot = token.replace(/^Bot\s+/i, '');
      const res = await fetchImpl('https://discord.com/api/v10/users/@me', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bot ${cleanBot}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن بوت Discord غير صالح.' };
      }
      return {
        ok: true,
        account: { label: `@${data.username || data.id}`, detail: 'Discord Bot API' }
      };
    }

    case 'notion': {
      const res = await fetchImpl('https://api.notion.com/v1/users/me', {
        method: 'GET',
        headers: {
          ...headersBase,
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28'
        }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن Notion غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.name || data.bot?.workspace_name || 'Notion Workspace', detail: data.type || 'integration' }
      };
    }

    case 'figma': {
      const res = await fetchImpl('https://api.figma.com/v1/me', {
        method: 'GET',
        headers: { ...headersBase, 'X-Figma-Token': token }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || (!data?.id && !data?.handle)) {
        return { ok: false, status: res.status || 401, error: 'توكن Figma غير صالح.' };
      }
      return {
        ok: true,
        account: { label: `@${data.handle || data.email || data.id}`, detail: data.email || 'Figma' }
      };
    }

    case 'gitlab': {
      const res = await fetchImpl('https://gitlab.com/api/v4/user', {
        method: 'GET',
        headers: { ...headersBase, 'PRIVATE-TOKEN': token }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.username) {
        return { ok: false, status: res.status || 401, error: 'توكن GitLab غير صالح.' };
      }
      return {
        ok: true,
        account: { label: `@${data.username}`, detail: data.name || 'GitLab' }
      };
    }

    case 'vercel': {
      const res = await fetchImpl('https://api.vercel.com/v2/user', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      const user = data?.user;
      if (!res.ok || !user?.username) {
        return { ok: false, status: res.status || 401, error: 'توكن Vercel غير صالح.' };
      }
      return {
        ok: true,
        account: { label: `@${user.username}`, detail: user.email || 'Vercel' }
      };
    }

    case 'linear': {
      const res = await fetchImpl('https://api.linear.app/graphql', {
        method: 'POST',
        headers: {
          ...headersBase,
          'Content-Type': 'application/json',
          Authorization: token
        },
        body: JSON.stringify({ query: '{ viewer { id name email } }' })
      });
      const data = await res.json().catch(() => null);
      const viewer = data?.data?.viewer;
      if (!res.ok || !viewer?.id) {
        return { ok: false, status: res.status || 401, error: 'مفتاح Linear API غير صالح.' };
      }
      return {
        ok: true,
        account: { label: viewer.name || viewer.email || 'Linear', detail: viewer.email || 'Linear' }
      };
    }

    case 'asana': {
      const res = await fetchImpl('https://app.asana.com/api/1.0/users/me', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.data?.gid) {
        return { ok: false, status: res.status || 401, error: 'توكن Asana غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.data.name || data.data.email || 'Asana', detail: data.data.email || 'Asana' }
      };
    }

    case 'airtable': {
      const res = await fetchImpl('https://api.airtable.com/v0/meta/whoami', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن Airtable غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.email || data.id, detail: 'Airtable' }
      };
    }

    case 'dropbox': {
      const res = await fetchImpl('https://api.dropboxapi.com/2/users/get_current_account', {
        method: 'POST',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.account_id) {
        return { ok: false, status: res.status || 401, error: 'توكن Dropbox غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.email || data.name?.display_name || 'Dropbox', detail: data.name?.display_name || 'Dropbox' }
      };
    }

    case 'hubspot': {
      const res = await fetchImpl('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        return { ok: false, status: res.status || 401, error: 'توكن HubSpot غير صالح.' };
      }
      return {
        ok: true,
        account: { label: 'HubSpot CRM', detail: 'Connected' }
      };
    }

    case 'stripe': {
      const res = await fetchImpl('https://api.stripe.com/v1/account', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'مفتاح Stripe غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.business_profile?.name || data.email || data.id, detail: data.country || 'Stripe' }
      };
    }

    case 'spotify': {
      const res = await fetchImpl('https://api.spotify.com/v1/me', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن Spotify غير صالح أو منتهي.' };
      }
      return {
        ok: true,
        account: { label: data.display_name || `@${data.id}`, detail: data.country || 'Spotify' }
      };
    }

    case 'whatsapp': {
      const res = await fetchImpl('https://graph.facebook.com/v20.0/me', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن WhatsApp Cloud غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.name || `ID:${data.id}`, detail: 'WhatsApp Cloud API' }
      };
    }

    case 'instagram': {
      const res = await fetchImpl(`https://graph.instagram.com/me?fields=id,username&access_token=${encodeURIComponent(token)}`, {
        method: 'GET',
        headers: headersBase
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن Instagram Graph غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.username ? `@${data.username}` : `ID:${data.id}`, detail: 'Instagram Graph' }
      };
    }

    case 'x': {
      const res = await fetchImpl('https://api.x.com/2/users/me', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.data?.username) {
        return { ok: false, status: res.status || 401, error: 'توكن X (Twitter) غير صالح.' };
      }
      return {
        ok: true,
        account: { label: `@${data.data.username}`, detail: data.data.name || 'X API v2' }
      };
    }

    case 'zoom': {
      const res = await fetchImpl('https://api.zoom.us/v2/users/me', {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        return { ok: false, status: res.status || 401, error: 'توكن Zoom غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.email || data.first_name || 'Zoom', detail: 'Zoom API' }
      };
    }

    case 'postman': {
      const res = await fetchImpl('https://api.getpostman.com/me', {
        method: 'GET',
        headers: { ...headersBase, 'X-Api-Key': token }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user?.username) {
        return { ok: false, status: res.status || 401, error: 'مفتاح Postman API غير صالح.' };
      }
      return {
        ok: true,
        account: { label: `@${data.user.username}`, detail: data.user.email || 'Postman' }
      };
    }

    case 'trello': {
      const url = `https://api.trello.com/1/members/me?key=${encodeURIComponent(secondary)}&token=${encodeURIComponent(token)}`;
      const res = await fetchImpl(url, { method: 'GET', headers: headersBase });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.username) {
        return { ok: false, status: res.status || 401, error: 'مفاتيح Trello غير صالحة.' };
      }
      return {
        ok: true,
        account: { label: `@${data.username}`, detail: data.fullName || 'Trello' }
      };
    }

    case 'jira': {
      const host = normalizeStrictPlatformHost(secondary, '.atlassian.net');
      if (!host) {
        return { ok: false, status: 400, error: 'نطاق Jira غير صالح.' };
      }
      const res = await fetchImpl(`https://${host}/rest/api/3/myself`, {
        method: 'GET',
        headers: { ...headersBase, Authorization: `Basic ${toBase64Ascii(token)}` }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.accountId) {
        return { ok: false, status: res.status || 401, error: 'بيانات دخول Jira غير صالحة.' };
      }
      return {
        ok: true,
        account: { label: data.displayName || data.emailAddress || host, detail: host }
      };
    }

    case 'shopify': {
      const host = normalizeStrictPlatformHost(secondary, '.myshopify.com');
      if (!host) {
        return { ok: false, status: 400, error: 'نطاق متجر Shopify غير صالح.' };
      }
      const res = await fetchImpl(`https://${host}/admin/api/2024-01/shop.json`, {
        method: 'GET',
        headers: { ...headersBase, 'X-Shopify-Access-Token': token }
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.shop?.name) {
        return { ok: false, status: res.status || 401, error: 'توكن أو نطاق Shopify غير صالح.' };
      }
      return {
        ok: true,
        account: { label: data.shop.name, detail: host }
      };
    }

    case 'supabase': {
      const host = normalizeStrictPlatformHost(secondary, '.supabase.co');
      if (!host) {
        return { ok: false, status: 400, error: 'رابط مشروع Supabase غير صالح.' };
      }
      const res = await fetchImpl(`https://${host}/rest/v1/`, {
        method: 'GET',
        headers: { ...headersBase, apikey: token, Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        return { ok: false, status: res.status || 401, error: 'مفتاح Supabase غير صالح للمشروع.' };
      }
      return {
        ok: true,
        account: { label: host.replace('.supabase.co', ''), detail: host }
      };
    }

    case 'paypal': {
      const res = await fetchImpl('https://api-m.paypal.com/v1/oauth2/token', {
        method: 'POST',
        headers: {
          ...headersBase,
          Authorization: `Basic ${toBase64Ascii(`${secondary}:${token}`)}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: 'grant_type=client_credentials'
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.access_token) {
        return { ok: false, status: res.status || 401, error: 'بيانات PayPal API غير صالحة.' };
      }
      return {
        ok: true,
        account: { label: data.app_id || 'PayPal Connected', detail: 'PayPal Live OAuth' }
      };
    }

    case 'firebase': {
      const projectId = token.trim();
      const res = await fetchImpl(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents?pageSize=1`,
        { method: 'GET', headers: headersBase }
      );
      if (res.status === 404) {
        return { ok: false, status: 404, error: 'لم يتم العثور على مشروع Firebase بهذا المعرّف.' };
      }
      return {
        ok: true,
        account: { label: projectId, detail: 'Firebase Firestore' }
      };
    }

    case 'youtube': {
      const targetUrl = /^https?:\/\//i.test(token)
        ? token
        : `https://www.youtube.com/${token.startsWith('@') ? token : `@${token}`}`;
      if (!/^https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(targetUrl)) {
        return { ok: false, status: 400, error: 'أدخل رابط YouTube أو @handle صحيحاً.' };
      }
      const oembedRes = await fetchImpl(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`,
        { method: 'GET', headers: headersBase }
      );
      if (oembedRes.ok) {
        const data = await oembedRes.json().catch(() => null);
        return {
          ok: true,
          account: { label: data?.author_name || data?.title || token, detail: 'YouTube Verified' }
        };
      }
      const pageRes = await fetchImpl(targetUrl, { method: 'GET', headers: { 'User-Agent': headersBase['User-Agent'] } });
      if (!pageRes.ok) {
        return { ok: false, status: 404, error: 'تعذر العثور على قناة أو رابط YouTube المحدد.' };
      }
      return {
        ok: true,
        account: { label: token.startsWith('@') ? token : targetUrl.replace(/^https?:\/\/(www\.)?youtube\.com\//i, ''), detail: 'YouTube' }
      };
    }

    case 'reddit': {
      const handle = token.replace(/^\/?u\//i, '').trim();
      if (!/^[A-Za-z0-9_-]{3,32}$/.test(handle)) {
        return { ok: false, status: 400, error: 'اسم مستخدم Reddit غير صالح.' };
      }
      const res = await fetchImpl(`https://www.reddit.com/user/${encodeURIComponent(handle)}/about.json`, {
        method: 'GET',
        headers: headersBase
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.data?.name) {
        return { ok: false, status: 404, error: 'لم يتم العثور على حساب Reddit بهذا الاسم.' };
      }
      return {
        ok: true,
        account: { label: `u/${data.data.name}`, detail: `${data.data.total_karma || 0} karma` }
      };
    }

    case 'stack-overflow': {
      const uid = token.trim();
      const res = await fetchImpl(
        `https://api.stackexchange.com/2.3/users/${encodeURIComponent(uid)}?site=stackoverflow`,
        { method: 'GET', headers: headersBase }
      );
      const data = await res.json().catch(() => null);
      const user = data?.items?.[0];
      if (!res.ok || !user?.display_name) {
        return { ok: false, status: 404, error: 'لم يتم العثور على مستخدم Stack Overflow بهذا الرقم.' };
      }
      return {
        ok: true,
        account: { label: user.display_name, detail: `${user.reputation || 0} rep` }
      };
    }

    case 'docker': {
      const handle = token.replace(/^@/, '').trim();
      if (!/^[a-z0-9_-]{2,40}$/i.test(handle)) {
        return { ok: false, status: 400, error: 'اسم مستخدم Docker Hub غير صالح.' };
      }
      const res = await fetchImpl(`https://hub.docker.com/v2/users/${encodeURIComponent(handle)}/`, {
        method: 'GET',
        headers: headersBase
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.username) {
        return { ok: false, status: 404, error: 'حساب Docker Hub غير موجود.' };
      }
      return {
        ok: true,
        account: { label: `@${data.username}`, detail: data.full_name || 'Docker Hub' }
      };
    }

    case 'replit': {
      const handle = token.replace(/^@/, '').trim();
      if (!/^[A-Za-z0-9_-]{2,40}$/.test(handle)) {
        return { ok: false, status: 400, error: 'اسم مستخدم Replit غير صالح.' };
      }
      const res = await fetchImpl(`https://replit.com/@${encodeURIComponent(handle)}`, {
        method: 'GET',
        headers: { 'User-Agent': headersBase['User-Agent'] }
      });
      if (res.status === 404) {
        return { ok: false, status: 404, error: 'لم يتم العثور على حساب Replit بهذا الاسم.' };
      }
      return {
        ok: true,
        account: { label: `@${handle}`, detail: 'Replit' }
      };
    }

    case 'wikipedia': {
      const res = await fetchImpl('https://en.wikipedia.org/api/rest_v1/page/summary/Artificial_intelligence', {
        method: 'GET',
        headers: headersBase
      });
      if (!res.ok) {
        return { ok: false, status: 502, error: 'تعذر الوصول إلى Wikipedia API حالياً.' };
      }
      return {
        ok: true,
        account: { label: 'Wikipedia Live', detail: 'REST API v1' }
      };
    }

    case 'web-search':
    case 'google-search': {
      const res = await fetchImpl('https://api.duckduckgo.com/?q=Plus+AI&format=json&no_html=1', {
        method: 'GET',
        headers: headersBase
      });
      if (!res.ok) {
        return { ok: false, status: 502, error: 'تعذر التحقق من خدمة البحث المباشر حالياً.' };
      }
      return {
        ok: true,
        account: { label: connectorId === 'google-search' ? 'Search Connected' : 'Web Search Live', detail: 'Active' }
      };
    }

    case 'google-maps': {
      const hasMapsKey = Boolean(
        (typeof env?.GOOGLE_MAPS_API_KEY === 'string' && env.GOOGLE_MAPS_API_KEY.trim())
        || (typeof env?.VITE_GOOGLE_MAPS_API_KEY === 'string' && env.VITE_GOOGLE_MAPS_API_KEY.trim())
      );
      return {
        ok: true,
        account: {
          label: 'Google Maps Ready',
          detail: hasMapsKey ? 'Places & Routes Active' : 'Chat Maps Context'
        }
      };
    }

    case 'google-translate':
      return { ok: true, account: { label: '40 Languages', detail: 'Translator Ready' } };

    case 'google-assistant':
      return { ok: true, account: { label: 'Voice Live', detail: 'Audio & Call Active' } };

    case 'google-gemini':
      return { ok: true, account: { label: 'Plus AI Engine', detail: 'Text, Vision & Media' } };

    case 'python':
      return { ok: true, account: { label: 'Python Workspace', detail: 'Smart Code Active' } };

    case 'typescript':
      return { ok: true, account: { label: 'TypeScript Workspace', detail: 'Smart Code Active' } };

    default:
      return { ok: false, status: 400, error: 'الموصل المطلوب غير مدعوم.' };
  }
}

export async function handleConnectorsRequest({ request, fetchImpl = fetch, env = {} }) {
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
          'User-Agent': 'PlusAI-Connectors'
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

  if (action === 'platform_verify') {
    const connectorId = typeof body?.connectorId === 'string' ? body.connectorId.trim() : '';
    const check = validatePlatformConnectInput(connectorId, {
      token: body?.token,
      secondary: body?.secondary
    });
    if (!check.valid) {
      return json({ ok: false, error: check.error }, 400);
    }

    try {
      const res = await verifyGenericPlatform({
        connectorId,
        token: check.token,
        secondary: check.secondary,
        fetchImpl,
        env
      });
      if (!res.ok) {
        return json({
          ok: false,
          error: sanitizeConnectorSecret(res.error || 'فشل التحقق من المنصة.', check.token)
        }, res.status || 400);
      }
      return json({
        ok: true,
        connectorId,
        account: res.account
      }, 200);
    } catch (error) {
      return json({
        ok: false,
        error: sanitizeConnectorSecret(
          error instanceof Error ? error.message : 'تعذر الاتصال بخادم المنصة حالياً.',
          check.token
        ) || 'تعذر الاتصال بخادم المنصة حالياً.'
      }, 502);
    }
  }

  return json({ ok: false, error: 'إجراء الموصل المطلوب غير مدعوم.' }, 400);
}

export async function onRequestPost({ request, env = {} }) {
  return handleConnectorsRequest({ request, env });
}
