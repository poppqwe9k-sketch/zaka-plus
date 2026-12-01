import test from 'node:test';
import assert from 'node:assert/strict';
import { createFreshQuotaState, reconcileQuotaState, applyMessageSendQuota } from './dailyQuota.js';

test('quota state is capped to one configured server credential even when legacy counts are provided', () => {
  const state = createFreshQuotaState({ validKeyCount: 19, now: 1_700_000_000_000 });
  assert.equal(state.validKeyCount, 1);
  assert.equal(state.totalCapacity, 20);
  assert.equal(state.remaining, 20);
});

test('successful model replies decrement capacity once and failed replies do not', () => {
  const initial = createFreshQuotaState({ validKeyCount: 1, now: 1_700_000_000_000 });
  assert.equal(applyMessageSendQuota(initial, { reachedModel: true, succeeded: false }, 1_700_000_001_000).remaining, 20);
  assert.equal(applyMessageSendQuota(initial, { reachedModel: true, succeeded: true }, 1_700_000_002_000).remaining, 19);
});

test('server metadata cannot expand client quota using legacy multiple-key counts', () => {
  const initial = createFreshQuotaState({ validKeyCount: 1, now: 1_700_000_000_000 });
  assert.equal(reconcileQuotaState(initial, { validKeyCount: 19 }, 1_700_000_001_000).totalCapacity, 20);
});
