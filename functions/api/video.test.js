import test from 'node:test';
import assert from 'node:assert/strict';
import { getPrioritizedVideoApiKeys, handleVideo } from './video.js';

test('prioritizes paid GEMINI_API_KEY ahead of rotated free-tier keys', () => {
  const ordered = getPrioritizedVideoApiKeys({
    GEMINI_KEY_1: 'AIzaFreeTierKeyOne1234567890',
    GEMINI_API_KEY: 'AIzaPaidSelectedKey1234567890'
  });
  assert.equal(ordered[0], 'AIzaPaidSelectedKey1234567890');
  assert.equal(ordered[1], 'AIzaFreeTierKeyOne1234567890');
});

test('POST /api/video validates missing prompt/image and starts background omni interaction', async () => {
  const badReq = new Request('http://localhost/api/video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '   ' })
  });
  const badRes = await handleVideo(badReq, {});
  assert.equal(badRes.status, 400);
  assert.equal(badRes.headers.get('cache-control'), 'no-store');

  let capturedParams = null;
  const goodReq = new Request('http://localhost/api/video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Drone shot over futuristic Baghdad skyline at sunset',
      aspectRatio: '9:16',
      duration: '8s'
    })
  });
  const goodRes = await handleVideo(goodReq, {}, {
    createInteractionFn: async (params) => {
      capturedParams = params;
      return { id: 'vid_int_001', status: 'in_progress' };
    }
  });
  assert.equal(goodRes.status, 202);
  const data = await goodRes.json();
  assert.equal(data.ok, true);
  assert.equal(data.interactionId, 'vid_int_001');
  assert.equal(data.model, 'gemini-omni-1.2-flash');
  assert.equal(capturedParams.model, 'gemini-omni-1.2-flash');
  assert.equal(capturedParams.background, true);
  assert.equal(capturedParams.store, true);
  assert.deepEqual(capturedParams.response_format, {
    type: 'video',
    aspect_ratio: '9:16',
    duration: '8s'
  });
});

test('POST /api/video supports image-to-video input payload', async () => {
  const sampleBase64 = 'C'.repeat(40);
  let capturedParams = null;
  const req = new Request('http://localhost/api/video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Animate water reflections',
      image: { mimeType: 'image/png', data: `data:image/png;base64,${sampleBase64}` },
      aspectRatio: '16:9',
      duration: '15s'
    })
  });

  const res = await handleVideo(req, {}, {
    createInteractionFn: async (params) => {
      capturedParams = params;
      return { id: 'vid_img_002', status: 'in_progress' };
    }
  });

  assert.equal(res.status, 202);
  assert.ok(Array.isArray(capturedParams.input));
  assert.equal(capturedParams.input[0].type, 'image');
  assert.equal(capturedParams.input[0].data, sampleBase64);
  assert.equal(capturedParams.input[1].text, 'Animate water reflections');
});

test('POST /api/video returns clear paid-billing Arabic message on 403/429 error', async () => {
  const req = new Request('http://localhost/api/video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'City timelapse' })
  });
  const res = await handleVideo(req, {}, {
    createInteractionFn: async () => {
      const err = new Error('PERMISSION_DENIED: paid billing required');
      err.status = 403;
      throw err;
    }
  });

  assert.equal(res.status, 403);
  const payload = await res.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.errorCode, 'PAID_API_KEY_REQUIRED');
  assert.match(payload.error, /فوترة مدفوعة/);
});

test('GET /api/video polls status and serves raw MP4 bytes when raw=1', async () => {
  const inProgressReq = new Request('http://localhost/api/video?id=vid_int_001', { method: 'GET' });
  const inProgressRes = await handleVideo(inProgressReq, {}, {
    getInteractionFn: async () => ({ id: 'vid_int_001', status: 'in_progress' })
  });
  assert.equal(inProgressRes.status, 200);
  const inProgressData = await inProgressRes.json();
  assert.equal(inProgressData.status, 'in_progress');

  const rawMp4Payload = Buffer.from('FAKE_MP4_HEADER_BYTES').toString('base64');
  const completedReq = new Request('http://localhost/api/video?id=vid_int_001', { method: 'GET' });
  const completedRes = await handleVideo(completedReq, {}, {
    getInteractionFn: async () => ({
      id: 'vid_int_001',
      status: 'completed',
      output_video: { data: rawMp4Payload, mime_type: 'video/mp4' }
    })
  });
  const completedData = await completedRes.json();
  assert.equal(completedData.status, 'completed');
  assert.equal(completedData.videoUrl, '/api/video?id=vid_int_001&raw=1');

  const rawReq = new Request('http://localhost/api/video?id=vid_int_001&raw=1', { method: 'GET' });
  const rawRes = await handleVideo(rawReq, {}, {
    getInteractionFn: async () => ({
      id: 'vid_int_001',
      status: 'completed',
      output_video: { data: rawMp4Payload, mime_type: 'video/mp4' }
    })
  });
  assert.equal(rawRes.status, 200);
  assert.equal(rawRes.headers.get('content-type'), 'video/mp4');
  const rawText = Buffer.from(await rawRes.arrayBuffer()).toString('utf8');
  assert.equal(rawText, 'FAKE_MP4_HEADER_BYTES');
});

test('getPrioritizedVideoApiKeys isolates explicit env from process.env and honors X-User-Gemini-Key', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'AIzaProcessEnvKeyShouldNotLeak12345678';
  try {
    const isolated = getPrioritizedVideoApiKeys({ GEMINI_KEY_1: 'AIzaExplicitEnvKeyOnly1234567890' });
    assert.deepEqual(isolated, ['AIzaExplicitEnvKeyOnly1234567890']);

    const optsRes = await handleVideo(
      new Request('http://localhost/api/video', { method: 'OPTIONS' }),
      {}
    );
    assert.equal(optsRes.status, 204);
    assert.match(optsRes.headers.get('access-control-allow-headers') || '', /X-User-Gemini-Key/);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('GET /api/video masks raw Google JSON technical errors from failed interactions', async () => {
  const req = new Request('http://localhost/api/video?id=vid_fail_01', { method: 'GET' });
  const res = await handleVideo(req, {}, {
    getInteractionFn: async () => ({
      id: 'vid_fail_01',
      status: 'failed',
      error: '{"error":{"code":500,"message":"Internal error on generativelanguage.googleapis.com"}}'
    })
  });
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.ok, false);
  assert.doesNotMatch(payload.error, /googleapis\.com|generativelanguage|\{"error"/i);
});


