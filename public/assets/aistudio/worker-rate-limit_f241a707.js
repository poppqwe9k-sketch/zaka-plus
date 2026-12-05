// Plus AI - Cloudflare Worker: Gemini proxy with rate limiting + usage caps
//
// Setup:
//   1) KV namespace:   wrangler kv namespace create RATE_KV
//      then in wrangler.toml:  kv_namespaces = [{ binding = "RATE_KV", id = "<id>" }]
//   2) Secrets:        wrangler secret put GEMINI_API_KEY
//                      wrangler secret put TURNSTILE_SECRET   (optional)
//   3) Frontend calls: POST /api/chat  with JSON:
//        { "messages": [{ "role": "user" | "model", "text": "..." }],
//          "feature": "chat" | "deep",
//          "turnstileToken": "..." }          // token only if Turnstile is on
//
// Note: KV is not atomic, so counts are approximate (fine for abuse control).
// For exact counting use Durable Objects.

const LIMITS = {
  // per IP: max requests per window
  chat: { hour: 20, day: 60 },
  deep: { hour: 5, day: 15 }, // heavy model = tighter limit
};

const CAPS = {
  maxHistory: 10, // last N messages sent to the model
  maxInputChars: 4000, // per message
  maxOutputTokens: { chat: 1000, deep: 2500 },
};

const MODELS = {
  chat: "gemini-2.5-flash", // light/fast model
  deep: "gemini-2.5-pro", // heavy model, deep thinking only
};

const REQUIRE_TURNSTILE = false; // set true after adding Turnstile on the frontend

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...extra },
  });

// Returns { ok, retryAfter } and increments the counter if allowed.
async function checkWindow(env, ip, feature, windowName, max, seconds) {
  const bucket = Math.floor(Date.now() / 1000 / seconds);
  const key = `rl:${feature}:${windowName}:${ip}:${bucket}`;
  const current = parseInt((await env.RATE_KV.get(key)) || "0", 10);
  if (current >= max) {
    const retryAfter = seconds - (Math.floor(Date.now() / 1000) % seconds);
    return { ok: false, retryAfter };
  }
  // KV minimum expirationTtl is 60 seconds
  await env.RATE_KV.put(key, String(current + 1), { expirationTtl: seconds + 60 });
  return { ok: true };
}

async function verifyTurnstile(env, token, ip) {
  if (!token) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  form.append("remoteip", ip);
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    { method: "POST", body: form }
  );
  const data = await res.json();
  return data.success === true;
}

async function handleChat(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const feature = body.feature === "deep" ? "deep" : "chat";

  // 1) Bot protection
  if (REQUIRE_TURNSTILE) {
    const human = await verifyTurnstile(env, body.turnstileToken, ip);
    if (!human) return json({ error: "bot_check_failed" }, 403);
  }

  // 2) Validate and trim input
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: "no_messages" }, 400);
  }
  const messages = body.messages
    .slice(-CAPS.maxHistory)
    .map((m) => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.text || "").slice(0, CAPS.maxInputChars) }],
    }));

  // 3) Rate limit (hour + day)
  const lim = LIMITS[feature];
  const hourCheck = await checkWindow(env, ip, feature, "h", lim.hour, 3600);
  if (!hourCheck.ok) {
    return json(
      { error: "rate_limited", window: "hour", retryAfter: hourCheck.retryAfter },
      429,
      { "Retry-After": String(hourCheck.retryAfter) }
    );
  }
  const dayCheck = await checkWindow(env, ip, feature, "d", lim.day, 86400);
  if (!dayCheck.ok) {
    return json(
      { error: "rate_limited", window: "day", retryAfter: dayCheck.retryAfter },
      429,
      { "Retry-After": String(dayCheck.retryAfter) }
    );
  }

  // 4) Call Gemini with capped output
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELS[feature]}:generateContent`;
  const upstream = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: messages,
      generationConfig: { maxOutputTokens: CAPS.maxOutputTokens[feature] },
    }),
  });

  if (!upstream.ok) {
    // 429 from Google means your own quota is exhausted
    const status = upstream.status === 429 ? 503 : 502;
    return json({ error: "upstream_error", upstreamStatus: upstream.status }, status);
  }

  const data = await upstream.json();
  const text =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";

  // 5) Log usage so you can see who consumes the quota (view with `wrangler tail`)
  console.log(
    JSON.stringify({
      ip,
      feature,
      tokens: data?.usageMetadata?.totalTokenCount ?? null,
    })
  );

  return json({ text });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/chat" && request.method === "POST") {
      return handleChat(request, env);
    }

    // Everything else: serve your static frontend assets
    // (if you use Workers Static Assets, keep your existing binding here)
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
  },
};
