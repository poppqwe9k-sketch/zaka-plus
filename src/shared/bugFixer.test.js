import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUG_FIXER_SYSTEM_DIRECTIVE,
  buildBugFixerDirective
} from './bugFixer.js';

test('buildBugFixerDirective returns diagnostic directive only when enabled', () => {
  assert.equal(buildBugFixerDirective(false), '');
  assert.equal(buildBugFixerDirective(undefined), '');
  const directive = buildBugFixerDirective(true);
  assert.equal(directive, BUG_FIXER_SYSTEM_DIRECTIVE);
  assert.match(directive, /مصلّح الأخطاء/);
  assert.match(directive, /السبب الدقيق/);
  assert.match(directive, /الحل الكامل/);
  assert.match(directive, /خطوات التحقق السريعة/);
});
