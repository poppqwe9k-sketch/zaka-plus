import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeToolsRailScrollStep,
  measureToolsRailOverflow,
  selectComposerToolState
} from './toolsRail.js';

test('selectComposerToolState toggles specialty modes exclusively while preserving deepThinking', () => {
  let state = {
    deepThinking: false,
    imageMode: false,
    smartCode: false,
    bugFixer: false,
    websiteBuilder: false,
    agentMode: false,
    videoMode: false,
    phoneControl: false
  };

  state = selectComposerToolState(state, 'deepThinking');
  assert.equal(state.deepThinking, true);

  state = selectComposerToolState(state, 'smartCode');
  assert.equal(state.smartCode, true);
  assert.equal(state.deepThinking, true);

  state = selectComposerToolState(state, 'bugFixer');
  assert.equal(state.bugFixer, true);
  assert.equal(state.smartCode, false);
  assert.equal(state.deepThinking, true);

  state = selectComposerToolState(state, 'websiteBuilder');
  assert.equal(state.websiteBuilder, true);
  assert.equal(state.bugFixer, false);

  state = selectComposerToolState(state, 'agentMode');
  assert.equal(state.agentMode, true);
  assert.equal(state.websiteBuilder, false);

  state = selectComposerToolState(state, 'imageMode');
  assert.equal(state.imageMode, true);
  assert.equal(state.agentMode, false);

  state = selectComposerToolState(state, 'videoMode');
  assert.equal(state.videoMode, true);
  assert.equal(state.imageMode, false);

  state = selectComposerToolState(state, 'phoneControl');
  assert.equal(state.phoneControl, true);
  assert.equal(state.videoMode, false);
  assert.equal(state.deepThinking, true);

  state = selectComposerToolState(state, 'phoneControl');
  assert.equal(state.phoneControl, false);
  assert.equal(state.deepThinking, true);
});

test('measureToolsRailOverflow detects left and right overflow symmetrically for RTL and LTR rails', () => {
  // RTL initial state: items start at right edge (400) and extend past left edge (-280)
  const rtlInitial = measureToolsRailOverflow({
    containerLeft: 20,
    containerRight: 400,
    firstRectLeft: 300,
    firstRectRight: 400,
    lastRectLeft: -280,
    lastRectRight: -170,
    scrollWidth: 680,
    clientWidth: 380
  });
  assert.deepEqual(rtlInitial, {
    isScrollable: true,
    hasMoreLeft: true,
    hasMoreRight: false
  });

  // RTL mid-scroll state: overflow exists on both sides
  const rtlMiddle = measureToolsRailOverflow({
    containerLeft: 20,
    containerRight: 400,
    firstRectLeft: 430,
    firstRectRight: 530,
    lastRectLeft: -150,
    lastRectRight: -40,
    scrollWidth: 680,
    clientWidth: 380
  });
  assert.deepEqual(rtlMiddle, {
    isScrollable: true,
    hasMoreLeft: true,
    hasMoreRight: true
  });

  // LTR fully fitting desktop bar: no scroll arrows needed
  const fitsCleanly = measureToolsRailOverflow({
    containerLeft: 100,
    containerRight: 920,
    firstRectLeft: 100,
    firstRectRight: 210,
    lastRectLeft: 810,
    lastRectRight: 920,
    scrollWidth: 820,
    clientWidth: 820
  });
  assert.deepEqual(fitsCleanly, {
    isScrollable: false,
    hasMoreLeft: false,
    hasMoreRight: false
  });
});

test('computeToolsRailScrollStep returns proportional signed pixel offsets', () => {
  assert.equal(computeToolsRailScrollStep(360, 'left'), -245);
  assert.equal(computeToolsRailScrollStep(360, 'right'), 245);
  assert.equal(computeToolsRailScrollStep(100, 'left'), -140);
});
