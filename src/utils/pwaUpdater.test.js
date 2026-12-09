import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPwaUpdate,
  initPwaAutoUpdater,
  inspectServiceWorkerRegistration,
  resolvePwaUpdateCopy
} from './pwaUpdater.js';

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type, payload = {}) {
      for (const fn of listeners.get(type) || []) {
        fn(payload);
      }
    }
  };
}

test('resolvePwaUpdateCopy returns requested Arabic update message and localized English fallback', () => {
  const ar = resolvePwaUpdateCopy('ar');
  assert.equal(ar.title, 'يتوفر تحديث جديد للتطبيق');
  assert.equal(ar.updateButton, 'تحديث الآن');

  const en = resolvePwaUpdateCopy('en-US');
  assert.equal(en.title, 'A new app update is available');
  assert.equal(en.updateButton, 'Update Now');

  const unknown = resolvePwaUpdateCopy('xx');
  assert.equal(unknown.title, en.title);
});

test('inspectServiceWorkerRegistration reports waiting worker only when controller is active', () => {
  const waitingWorker = { state: 'installed' };
  assert.deepEqual(
    inspectServiceWorkerRegistration({ waiting: waitingWorker }, false),
    { hasWaitingWorker: false, waitingWorker: null }
  );
  assert.deepEqual(
    inspectServiceWorkerRegistration({ waiting: waitingWorker }, true),
    { hasWaitingWorker: true, waitingWorker }
  );
});

test('initPwaAutoUpdater detects background SW update, preserves user data, and reloads only after applyPwaUpdate', async () => {
  const swEvents = createMockEventTarget();
  const regEvents = createMockEventTarget();
  const installingEvents = createMockEventTarget();

  const sentMessages = [];
  let updateCallCount = 0;
  let reloadCount = 0;

  const newWorker = {
    state: 'installing',
    ...installingEvents,
    postMessage(msg) {
      sentMessages.push(msg);
    }
  };

  const registration = {
    waiting: null,
    installing: null,
    ...regEvents,
    async update() {
      updateCallCount += 1;
    }
  };

  const swContainer = {
    controller: { scriptURL: 'https://example.com/sw.js' },
    ...swEvents,
    async register(url, options) {
      assert.equal(url, '/sw.js');
      assert.equal(options?.updateViaCache, 'none');
      return registration;
    }
  };

  let notifiedReg = null;
  const cleanup = initPwaAutoUpdater({
    swContainer,
    checkIntervalMs: 0,
    onUpdateAvailable: (reg) => {
      notifiedReg = reg;
    },
    reloadFn: () => {
      reloadCount += 1;
    }
  });

  // Allow microtask for register() to settle.
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(updateCallCount >= 1, true);
  assert.equal(notifiedReg, null);

  // Unexpected controllerchange before user confirms must not reload mid-chat.
  swEvents.emit('controllerchange');
  assert.equal(reloadCount, 0);

  // Simulate background update downloading & finishing install into waiting state.
  registration.installing = newWorker;
  regEvents.emit('updatefound');
  newWorker.state = 'installed';
  registration.waiting = newWorker;
  installingEvents.emit('statechange');

  assert.equal(notifiedReg, registration);
  assert.equal(reloadCount, 0);

  // User clicks "تحديث الآن" -> sends SKIP_WAITING, then controllerchange triggers reload.
  const sent = applyPwaUpdate(registration, {
    reloadFn: () => {
      reloadCount += 1;
    }
  });
  assert.equal(sent, true);
  assert.deepEqual(sentMessages, [{ type: 'SKIP_WAITING' }]);
  assert.equal(reloadCount, 0);

  swEvents.emit('controllerchange');
  assert.equal(reloadCount, 1);

  cleanup();
});
