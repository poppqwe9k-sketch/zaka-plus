import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_KEY_COUNT,
  buildWorkerInvalidKeysError,
  getAuthErrorDiagnostic,
  getErrorStatus,
  getGeminiApiKeys,
  getLastSuccessfulGeminiKey,
  getOpenRouterApiKeys,
  getServerQuotaSnapshot,
  isKnownInvalidAuthKey,
  markGeminiKeyCooldown,
  markOpenRouterKeyCooldown,
  rememberSuccessfulGeminiKey,
  rememberSuccessfulOpenRouterKey,
  resetKeyRotationForTests,
  rotateGeminiKeys,
  rotateOpenRouterKeys,
  runWithRotatedGeminiKeys,
  sanitizeSecretFromErrorMessage
} from './geminiKeys.js';

function buildThirteenKeyEnv(count = 13) {
  const env = {};
  for (let i = 1; i <= count; i += 1) {
    env[`GEMINI_KEY_${i}`] = `test-key-${i}`;
  }
  return env;
}

test('reads all 19 keys GEMINI_KEY_1 through GEMINI_KEY_19 and deduplicates fallback GEMINI_API_KEY', () => {
  const env = {
    ...buildThirteenKeyEnv(GEMINI_KEY_COUNT),
    GEMINI_API_KEY: 'test-key-1'
  };
  const keys = getGeminiApiKeys(env);
  assert.equal(keys.length, 19);
  assert.equal(keys[0], 'test-key-1');
  assert.equal(keys[18], 'test-key-19');
});

test('starts from first available key in list order and remembers the last working key across requests', () => {
  resetKeyRotationForTests();
  const env = buildThirteenKeyEnv(GEMINI_KEY_COUNT);
  assert.equal(rotateGeminiKeys(env)[0], 'test-key-1');
  assert.equal(rotateGeminiKeys(env)[0], 'test-key-1');

  rememberSuccessfulGeminiKey('test-key-5');
  const nextOrder = rotateGeminiKeys(env);
  assert.equal(nextOrder[0], 'test-key-5');
  assert.equal(nextOrder[1], 'test-key-1');
  assert.equal(nextOrder.length, 19);
});

test('skips keys in 429 cooldown and automatically fails over to next healthy key', async () => {
  resetKeyRotationForTests();
  const env = buildThirteenKeyEnv();
  const calledKeys = [];

  const result = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
    calledKeys.push(apiKey);
    if (apiKey === 'test-key-1' || apiKey === 'test-key-2') {
      const err = new Error('Quota exceeded (429)');
      err.status = 429;
      throw err;
    }
    return { used: apiKey };
  });

  assert.deepEqual(calledKeys, ['test-key-1', 'test-key-2', 'test-key-3']);
  assert.equal(result.used, 'test-key-3');

  // Next call should put healthy keys first and keep cooled-down keys 1 and 2 at the tail of the pool
  markGeminiKeyCooldown('test-key-1', { status: 429 });
  const nextOrder = rotateGeminiKeys(env);
  assert.equal(nextOrder.length, 13);
  assert.equal(nextOrder.slice(0, 11).includes('test-key-1'), false);
  assert.equal(nextOrder.slice(0, 11).includes('test-key-2'), false);
  assert.equal(nextOrder.includes('test-key-1'), true);
  assert.equal(nextOrder.includes('test-key-2'), true);
});

test('sanitizes accidental Google API keys, Bearer tokens, and internal GEMINI env names from error messages', () => {
  const sanitized = sanitizeSecretFromErrorMessage(
    'Key AIzaSyDummyKeyValue1234567890123456 with Bearer eyJhbGciOiJIUzI1NiJ9.payload failed on GEMINI_KEY_12 and GEMINI_KEYS'
  );
  assert.equal(
    sanitized,
    'Key [REDACTED_KEY] with Bearer [REDACTED_TOKEN] failed on [REDACTED_ENV] and [REDACTED_ENV]'
  );
});

test('reads GEMINI_KEYS comma-separated list alongside GEMINI_KEY_1..13 and GEMINI_API_KEY', () => {
  const keys = getGeminiApiKeys({
    GEMINI_KEY_1: 'k1',
    GEMINI_KEY_12: 'k12',
    GEMINI_KEYS: 'k-extra-1, k-extra-2 k1',
    GEMINI_API_KEY: 'k-fallback'
  });
  assert.deepEqual(keys, ['k1', 'k12', 'k-extra-1', 'k-extra-2', 'k-fallback']);
});

test('isolates Resource has been exhausted 429 cooldowns per model so fallback models keep full healthy key pool', async () => {
  resetKeyRotationForTests();
  const env = buildThirteenKeyEnv();

  await assert.rejects(
    runWithRotatedGeminiKeys(
      env,
      async () => {
        throw new Error('Resource has been exhausted (e.g. check quota).');
      },
      { model: 'gemini-4-hydrogen' }
    ),
    /Resource has been exhausted/
  );

  // All 13 keys should remain healthy and rotated for gemini-3.5-flash-lite
  const flashKeys = rotateGeminiKeys(env, 'gemini-3.5-flash-lite');
  assert.equal(flashKeys.length, 13);

  const tried = [];
  const res = await runWithRotatedGeminiKeys(
    env,
    async ({ apiKey }) => {
      tried.push(apiKey);
      return { ok: true, apiKey };
    },
    { model: 'gemini-3.5-flash-lite' }
  );
  assert.equal(res.ok, true);
  assert.equal(tried.length, 1);
});

test('reads GEMINI_KEY (without number 1) alongside GEMINI_KEY_2..GEMINI_KEY_13 and ignores non-key GEMINI_MODE values', async () => {
  resetKeyRotationForTests();
  const env = {
    GEMINI_KEY: 'primary-unnumbered-key',
    GEMINI_KEY_2: 'key-2',
    GEMINI_KEY_3: 'key-3',
    GEMINI_KEY_4: 'key-4',
    GEMINI_KEY_5: 'key-5',
    GEMINI_KEY_6: 'key-6',
    GEMINI_KEY_7: 'key-7',
    GEMINI_KEY_8: 'key-8',
    GEMINI_KEY_9: 'key-9',
    GEMINI_KEY_10: 'key-10',
    GEMINI_KEY_11: 'key-11',
    GEMINI_KEY_12: 'key-12',
    GEMINI_KEY_13: 'key-13',
    GEMINI_MODE: 'plus',
    GEMINI_API_KEY: 'fallback-api-key'
  };
  const keys = getGeminiApiKeys(env);
  assert.equal(keys.length, 14);
  assert.equal(keys[0], 'primary-unnumbered-key');
  assert.equal(keys[1], 'key-2');
  assert.equal(keys[12], 'key-13');
  assert.equal(keys[13], 'fallback-api-key');
  assert.equal(keys.includes('plus'), false);

  const tried = [];
  const res = await runWithRotatedGeminiKeys(
    env,
    async ({ apiKey }) => {
      tried.push(apiKey);
      if (apiKey !== 'key-13') {
        throw new Error('Resource has been exhausted.');
      }
      return { used: apiKey };
    },
    { model: 'gemini-4-hydrogen' }
  );
  assert.equal(res.used, 'key-13');
  assert.equal(tried[0], 'primary-unnumbered-key');
  assert.equal(tried.includes('key-13'), true);
});

test('reads all 19 numbered keys GEMINI_KEY_1..GEMINI_KEY_19 plus GEMINI_KEYS', () => {
  resetKeyRotationForTests();
  const env = buildThirteenKeyEnv(GEMINI_KEY_COUNT);
  assert.equal(GEMINI_KEY_COUNT, 19);
  const keys = getGeminiApiKeys({
    ...env,
    GEMINI_KEYS: 'bulk-key-a, bulk-key-b'
  });
  assert.equal(keys.length, 21);
  assert.equal(keys[0], 'test-key-1');
  assert.equal(keys[18], 'test-key-19');
  assert.equal(keys[19], 'bulk-key-a');
  assert.equal(keys[20], 'bulk-key-b');
});

test('captures any additional GEMINI_*KEY* environment secrets cleanly without duplicates', () => {
  resetKeyRotationForTests();
  const keys = getGeminiApiKeys({
    GEMINI_KEY_1: 'k1',
    GEMINI_KEY_20: 'k20',
    GEMINI_PROJECT_KEY: 'k-proj',
    GEMINI_MODEL: 'gemini-4-hydrogen',
    GEMINI_MODE: 'plus-max'
  });
  assert.deepEqual(keys, ['k1', 'k20', 'k-proj']);
});

test('prioritizes valid AIza keys first while skipping placeholders and preserving custom fallback keys', () => {
  resetKeyRotationForTests();
  const valid1 = 'AIzaSyValidKeyOne123456789012345678';
  const valid2 = 'AIzaSyValidKeyTwo123456789012345678';
  const keys = getGeminiApiKeys({
    GEMINI_KEY: 'YOUR_API_KEY',
    GEMINI_KEY_1: 'custom-proxy-token-key',
    GEMINI_KEY_2: `"${valid1}"`,
    GEMINI_KEY_3: `Bearer ${valid2}`,
    GEMINI_KEY_COUNT: '19'
  });
  assert.deepEqual(keys, [valid1, valid2, 'custom-proxy-token-key']);
});

test('quarantines keys returning 401 ACCESS_TOKEN_TYPE_UNSUPPORTED and rotates silently without console.warn', async () => {
  resetKeyRotationForTests();
  const valid1 = 'AIzaSyRevokedKeyOne1234567890123456';
  const valid2 = 'AIzaSyWorkingKeyTwo1234567890123456';
  const env = {
    GEMINI_KEY_1: valid1,
    GEMINI_KEY_2: valid2
  };

  const origWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const result = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
      if (apiKey === valid1) {
        const err = new Error('{"error":{"code":401,"message":"API key not valid. Please pass a valid API key.","status":"UNAUTHENTICATED","details":[{"reason":"ACCESS_TOKEN_TYPE_UNSUPPORTED"}]}}');
        err.status = 401;
        throw err;
      }
      return { ok: true, apiKey };
    }, { model: 'gemini-4-hydrogen' });

    assert.equal(result.ok, true);
    assert.equal(result.apiKey, valid2);
    assert.equal(warnings.length, 0);

    const nextOrder = rotateGeminiKeys(env, 'gemini-4-hydrogen');
    assert.deepEqual(nextOrder, [valid2, valid1]);
  } finally {
    console.warn = origWarn;
  }
});

test('cleans quotes, newlines, blank lines, JSON arrays, and Bearer prefixes across GEMINI_API_KEY and GEMINI_KEYS', () => {
  resetKeyRotationForTests();
  const k1 = 'AIzaSyCleanKeyOne123456789012345678';
  const k2 = 'AIzaSyCleanKeyTwo123456789012345678';
  const k3 = 'AIzaSyCleanKeyThree1234567890123456';
  const k4 = 'AIzaSyCleanKeyFour12345678901234567';
  const keys = getGeminiApiKeys({
    GEMINI_KEY_1: `  "'${k1}'" \n `,
    GEMINI_API_KEY: `\n\n "${k2}" \n\n  \n '${k3}' ;`,
    GEMINI_KEYS: JSON.stringify([`  Bearer ${k4}  `, '', 'YOUR_API_KEY'])
  });
  assert.deepEqual(keys, [k1, k4, k2, k3]);
});

test('rotates automatically on 400 API key not valid errors and throws clear Arabic error when all keys fail auth', async () => {
  resetKeyRotationForTests();
  const bad1 = 'AIzaSyBad400KeyOne12345678901234567';
  const bad2 = 'AIzaSyBad400KeyTwo12345678901234567';
  const good = 'AIzaSyGoodKeyThree1234567890123456';

  const tried = [];
  const res = await runWithRotatedGeminiKeys(
    { GEMINI_KEY_1: bad1, GEMINI_KEY_2: bad2, GEMINI_KEY_3: good },
    async ({ apiKey }) => {
      tried.push(apiKey);
      if (apiKey !== good) {
        const err = new Error('{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}');
        err.status = 400;
        throw err;
      }
      return { ok: true, apiKey };
    },
    { model: 'gemini-3.5-flash-lite' }
  );

  assert.deepEqual(tried, [bad1, bad2, good]);
  assert.equal(res.ok, true);
  assert.equal(res.apiKey, good);

  resetKeyRotationForTests();
  await assert.rejects(
    runWithRotatedGeminiKeys(
      { GEMINI_KEY_1: bad1, GEMINI_KEY_2: bad2 },
      async () => {
        const err = new Error('API key not valid. Please pass a valid API key.');
        err.status = 400;
        throw err;
      },
      { model: 'gemini-3.5-flash-lite' }
    ),
    (err) => {
      assert.equal(err.allKeysAuthInvalid, true);
      assert.equal(err.status, 400);
      assert.match(err.message, /مفاتيح API/);
      assert.equal(/GEMINI_KEY|GEMINI_KEYS/i.test(err.message), false);
      return true;
    }
  );
});

test('extracts pipe-delimited keys and KEY=value lines cleanly in GEMINI_KEYS', () => {
  resetKeyRotationForTests();
  const k1 = 'AIzaSyPipeOneKey1234567890123456789';
  const k2 = 'AIzaSyPipeTwoKey1234567890123456789';
  const k3 = 'AIzaSyAssignKeyThree123456789012345';
  const keys = getGeminiApiKeys({
    GEMINI_KEYS: `${k1} | ${k2}\nGEMINI_KEY_3=${k3}`
  });
  assert.deepEqual(keys, [k1, k2, k3]);
});

test('builds sanitized Google auth diagnostics for HTTP referrer, IP restriction, and disabled API errors', () => {
  const refererErr = new Error('{"error":{"code":403,"message":"Requests from referer <empty> are blocked for key AIzaSySecretKey12345678901234567890.","status":"PERMISSION_DENIED"}}');
  refererErr.status = 403;
  const refererBuilt = buildWorkerInvalidKeysError(refererErr, 1);
  assert.equal(refererBuilt.status, 403);
  assert.equal(refererBuilt.authDiagnostic.reason, 'HTTP_REFERRER_BLOCKED');
  assert.match(refererBuilt.message, /HTTP Referrer/);
  assert.equal(refererBuilt.message.includes('AIza'), false);

  const disabledErr = new Error('Generative Language API has not been used in project 12345 or it is disabled.');
  disabledErr.status = 403;
  const disabledDiag = getAuthErrorDiagnostic(disabledErr);
  assert.equal(disabledDiag.reason, 'SERVICE_DISABLED');
  assert.match(disabledDiag.hint, /Generative Language API/);
});

test('reads API_KEY_1 through API_KEY_19, API_KEY, and API_KEYS without picking up unrelated Maps or Firebase keys', () => {
  resetKeyRotationForTests();
  const env = {
    API_KEY_1: 'AIzaSyWorkerKeyOne12345678901234567',
    API_KEY_2: 'AIzaSyWorkerKeyTwo12345678901234567',
    API_KEY_10: 'AIzaSyWorkerKeyTen12345678901234567',
    API_KEYS: 'AIzaSyWorkerKeyEleven12345678901234, AIzaSyWorkerKeyTwelve12345678901234',
    GOOGLE_MAPS_API_KEY: 'AIzaSyMapsShouldBeIgnored12345678901',
    FIREBASE_API_KEY: 'AIzaSyFirebaseShouldBeIgnored123456'
  };
  const keys = getGeminiApiKeys(env);
  assert.equal(keys.length, 5);
  assert.equal(keys.includes('AIzaSyMapsShouldBeIgnored12345678901'), false);
  assert.equal(keys.includes('AIzaSyFirebaseShouldBeIgnored123456'), false);
  assert.equal(
    sanitizeSecretFromErrorMessage('Failed on API_KEY_1 and API_KEYS'),
    'Failed on [REDACTED_ENV] and [REDACTED_ENV]'
  );
});

test('reads GEMINI_API_KEY followed by CUSTOM_GEMINI_KEY_1..10, ignoring empty or undefined slots', () => {
  resetKeyRotationForTests();
  const kPrimary = 'AIzaSyPrimaryKey0000000000000000000';
  const k1 = 'AIzaSyCustomKey01_00000000000000000';
  const k4 = 'AIzaSyCustomKey04_00000000000000000';
  const k10 = 'AIzaSyCustomKey10_00000000000000000';
  const keys = getGeminiApiKeys({
    GEMINI_API_KEY: kPrimary,
    CUSTOM_GEMINI_KEY_1: k1,
    CUSTOM_GEMINI_KEY_2: '',
    CUSTOM_GEMINI_KEY_3: '   ',
    CUSTOM_GEMINI_KEY_4: k4,
    CUSTOM_GEMINI_KEY_5: undefined,
    CUSTOM_GEMINI_KEY_10: k10
  });
  assert.deepEqual(keys, [kPrimary, k1, k4, k10]);
  assert.equal(
    sanitizeSecretFromErrorMessage('Quota exceeded on CUSTOM_GEMINI_KEY_4'),
    'Quota exceeded on [REDACTED_ENV]'
  );
});

test('retries silently from GEMINI_API_KEY through CUSTOM_GEMINI_KEY_1..10 on 429/RESOURCE_EXHAUSTED/invalid key and remembers last working key', async () => {
  resetKeyRotationForTests();
  const kPrimary = 'AIzaSyPrimaryQuota00000000000000000';
  const k1 = 'AIzaSyCustomInvalid01_0000000000000';
  const k2 = 'AIzaSyCustomQuota02_000000000000000';
  const k3 = 'AIzaSyCustomHealthy03_0000000000000';
  const k4 = 'AIzaSyCustomHealthy04_0000000000000';

  const env = {
    GEMINI_API_KEY: kPrimary,
    CUSTOM_GEMINI_KEY_1: k1,
    CUSTOM_GEMINI_KEY_2: k2,
    CUSTOM_GEMINI_KEY_3: k3,
    CUSTOM_GEMINI_KEY_4: k4
  };

  const firstRequestCalls = [];
  const res1 = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
    firstRequestCalls.push(apiKey);
    if (apiKey === kPrimary) {
      const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
      err.status = 429;
      throw err;
    }
    if (apiKey === k1) {
      const err = new Error('API key not valid. Please pass a valid API key.');
      err.status = 400;
      throw err;
    }
    if (apiKey === k2) {
      const err = new Error('429 Too Many Requests');
      err.status = 429;
      throw err;
    }
    return { ok: true, used: apiKey };
  }, { model: 'gemini-4-hydrogen' });

  assert.deepEqual(firstRequestCalls, [kPrimary, k1, k2, k3]);
  assert.equal(res1.used, k3);
  assert.equal(getLastSuccessfulGeminiKey('gemini-4-hydrogen'), k3);

  // Subsequent request remembers k3 directly and does NOT waste time retrying exhausted/invalid keys!
  const secondRequestCalls = [];
  const res2 = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
    secondRequestCalls.push(apiKey);
    return { ok: true, used: apiKey };
  }, { model: 'gemini-4-hydrogen' });

  assert.deepEqual(secondRequestCalls, [k3]);
  assert.equal(res2.used, k3);

  // If k3 later exhausts its quota, failover advances to k4 and updates remembered key to k4
  const thirdRequestCalls = [];
  const res3 = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
    thirdRequestCalls.push(apiKey);
    if (apiKey === k3) {
      const err = new Error('Quota exceeded');
      err.status = 429;
      throw err;
    }
    return { ok: true, used: apiKey };
  }, { model: 'gemini-4-hydrogen' });

  assert.deepEqual(thirdRequestCalls, [k3, k4]);
  assert.equal(res3.used, k4);
  assert.equal(getLastSuccessfulGeminiKey('gemini-4-hydrogen'), k4);
});

test('scopes non-strict 403 permission errors to that model without poisoning validKeyCount across other models', () => {
  resetKeyRotationForTests();
  const k1 = 'AIzaSyScopedPermKey01_0000000000000';
  const k2 = 'AIzaSyScopedPermKey02_0000000000000';
  const env = { GEMINI_API_KEY: k1, CUSTOM_GEMINI_KEY_1: k2 };

  const scopedErr = new Error('Model gemini-omni-1.2-flash requires billing enabled.');
  scopedErr.status = 403;
  markGeminiKeyCooldown(k1, scopedErr, 'gemini-omni-1.2-flash');

  assert.equal(isKnownInvalidAuthKey(k1), false);
  const snapshot = getServerQuotaSnapshot(env, 'gemini-4-hydrogen');
  assert.equal(snapshot.validKeyCount, 2);
  assert.equal(rotateGeminiKeys(env, 'gemini-4-hydrogen')[0], k1);
  assert.equal(rotateGeminiKeys(env, 'gemini-omni-1.2-flash')[0], k2);
});

test('parses embedded ApiError JSON statuses, quoted KEY="Bearer ..." assignments, and redacts header/Google env names', () => {
  resetKeyRotationForTests();
  const k1 = 'AIzaSyQuotedAssignKey01_00000000000';
  const keys = getGeminiApiKeys({
    CUSTOM_GEMINI_KEY_1: `CUSTOM_GEMINI_KEY_1="Bearer ${k1}"`
  });
  assert.deepEqual(keys, [k1]);

  const prefixedErr = new Error('ApiError: {"error":{"code":429,"message":"Too many requests","status":"RESOURCE_EXHAUSTED"}}');
  assert.equal(getErrorStatus(prefixedErr), 429);

  const redacted = sanitizeSecretFromErrorMessage('Header x-user-gemini-key failed on GOOGLE_GENERATIVE_AI_API_KEY');
  assert.equal(redacted, 'Header [REDACTED_HEADER] failed on [REDACTED_ENV]');
});

test('clears remembered preferred key when a 503 transient failure occurs so subsequent requests advance', async () => {
  resetKeyRotationForTests();
  const k1 = 'AIzaSyTransientKey01_00000000000000';
  const k2 = 'AIzaSyTransientKey02_00000000000000';
  const env = { GEMINI_API_KEY: k1, CUSTOM_GEMINI_KEY_1: k2 };

  rememberSuccessfulGeminiKey(k1, 'gemini-4-hydrogen');
  assert.equal(getLastSuccessfulGeminiKey('gemini-4-hydrogen'), k1);

  const calls = [];
  const res = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
    calls.push(apiKey);
    if (apiKey === k1) {
      const err = new Error('Service Unavailable');
      err.status = 503;
      throw err;
    }
    return { ok: true, apiKey };
  }, { model: 'gemini-4-hydrogen' });

  assert.deepEqual(calls, [k1, k2]);
  assert.equal(res.apiKey, k2);
  assert.equal(getLastSuccessfulGeminiKey('gemini-4-hydrogen'), k2);
});

test('separates OpenRouter sk-or-* keys in API_KEYS/OPENROUTER_API_KEYS from Gemini keys and rotates working keys', () => {
  resetKeyRotationForTests();
  const gemKey = 'AIzaSyGeminiKeyOne_0000000000000000';
  const or1 = 'sk-or-v1-alpha12345678901234567890';
  const or2 = 'sk-or-v1-beta123456789012345678901';
  const env = {
    API_KEYS: `${gemKey}, ${or1}, ${or2}`,
    OPENROUTER_API_KEYS: `${or2}`
  };

  assert.deepEqual(getGeminiApiKeys(env), [gemKey]);
  assert.deepEqual(getOpenRouterApiKeys(env), [or2, or1]);

  markOpenRouterKeyCooldown(or2, 429);
  assert.equal(rotateOpenRouterKeys(env)[0], or1);

  rememberSuccessfulOpenRouterKey(or1);
  assert.equal(rotateOpenRouterKeys(env)[0], or1);

  assert.equal(
    sanitizeSecretFromErrorMessage(`Auth failed on OPENROUTER_API_KEYS with ${or1}`),
    'Auth failed on [REDACTED_ENV] with [REDACTED_KEY]'
  );
  assert.equal(
    sanitizeSecretFromErrorMessage('Timeout on DEEPSEEK_API_KEYS'),
    'Timeout on [REDACTED_ENV]'
  );

  const deepSeekEnvKeys = getOpenRouterApiKeys({
    OPENROUTER_API_KEY_1: or1,
    DEEPSEEK_API_KEY: or2
  });
  assert.deepEqual(deepSeekEnvKeys, [or1, or2]);
});

