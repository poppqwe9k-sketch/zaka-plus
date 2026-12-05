import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreDocumentUrl,
  createUserProfileViaRest,
  decodeFirestoreRestDocument,
  encodeFirestoreRestValue,
  fetchUserProfileViaRest,
  isFirestoreOfflineError,
  isFirestorePermissionError
} from './firestoreResilience.js';

test('classifies offline vs permission-denied Firestore errors accurately', () => {
  assert.equal(isFirestoreOfflineError(new Error('Failed to get document because the client is offline.')), true);
  assert.equal(isFirestoreOfflineError({ code: 'unavailable', message: 'Network unavailable' }), true);
  assert.equal(isFirestoreOfflineError(new Error('Missing or insufficient permissions.')), false);

  assert.equal(isFirestorePermissionError({ code: 'permission-denied', message: 'Denied' }), true);
  assert.equal(isFirestorePermissionError(new Error('Missing or insufficient permissions.')), true);
  assert.equal(isFirestorePermissionError(new Error('Failed to get document because the client is offline.')), false);
});

test('decodes and encodes Firestore REST field types cleanly', () => {
  const decoded = decodeFirestoreRestDocument({
    name: 'projects/p/databases/(default)/documents/users/u1',
    fields: {
      uid: { stringValue: 'u1' },
      dailyLimit: { integerValue: '3' },
      remainingCredits: { integerValue: '2' },
      banned: { booleanValue: false },
      tags: { arrayValue: { values: [{ stringValue: 'free' }] } }
    }
  });
  assert.deepEqual(decoded, {
    uid: 'u1',
    dailyLimit: 3,
    remainingCredits: 2,
    banned: false,
    tags: ['free']
  });
  assert.deepEqual(encodeFirestoreRestValue(42), { integerValue: '42' });
  assert.deepEqual(encodeFirestoreRestValue(true), { booleanValue: true });
});

test('fetchUserProfileViaRest handles 200, 404, and 403 properly', async () => {
  const url = buildFirestoreDocumentUrl('plus-ai-d0557', '(default)', 'users/u1');
  assert.equal(
    url,
    'https://firestore.googleapis.com/v1/projects/plus-ai-d0557/databases/(default)/documents/users/u1'
  );

  const found = await fetchUserProfileViaRest({
    projectId: 'plus-ai-d0557',
    uid: 'u1',
    idToken: 'tok-123',
    fetchFn: async (_reqUrl, init) => {
      assert.equal(init.headers.Authorization, 'Bearer tok-123');
      return new Response(JSON.stringify({
        fields: {
          uid: { stringValue: 'u1' },
          dailyLimit: { integerValue: '3' },
          remainingCredits: { integerValue: '3' }
        }
      }), { status: 200 });
    }
  });
  assert.equal(found.exists, true);
  assert.equal(found.data.uid, 'u1');
  assert.equal(found.data.dailyLimit, 3);

  const missing = await fetchUserProfileViaRest({
    projectId: 'plus-ai-d0557',
    uid: 'u2',
    idToken: 'tok-123',
    fetchFn: async () => new Response('{}', { status: 404 })
  });
  assert.deepEqual(missing, { exists: false, data: null });

  await assert.rejects(
    () => fetchUserProfileViaRest({
      projectId: 'plus-ai-d0557',
      uid: 'u3',
      idToken: 'tok-123',
      fetchFn: async () => new Response(JSON.stringify({ error: { message: 'Permission denied' } }), { status: 403 })
    }),
    (err) => err.code === 'permission-denied'
  );
});

test('createUserProfileViaRest sends atomic commit with server REQUEST_TIME transforms', async () => {
  let capturedBody = null;
  const profile = {
    uid: 'u1',
    email: 'user@example.com',
    displayName: 'User',
    plan: 'free',
    dailyLimit: 3,
    remainingCredits: 3,
    totalUsed: 0,
    visitsCount: 1
  };
  await createUserProfileViaRest({
    projectId: 'plus-ai-d0557',
    uid: 'u1',
    idToken: 'tok-abc',
    profileFields: profile,
    fetchFn: async (reqUrl, init) => {
      assert.match(reqUrl, /documents:commit$/);
      capturedBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
    }
  });
  assert.equal(capturedBody.writes[0].currentDocument.exists, false);
  assert.equal(capturedBody.writes[0].updateTransforms.length, 3);
  assert.equal(capturedBody.writes[0].update.fields.uid.stringValue, 'u1');
});
