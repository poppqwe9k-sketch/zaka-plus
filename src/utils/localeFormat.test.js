import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDurationSeconds,
  formatLocalizedDate,
  formatLocalizedNumber,
  resolveIntlLocale
} from './localeFormat.js';

test('maps language codes to valid BCP-47 Intl locales', () => {
  assert.equal(resolveIntlLocale('ar'), 'ar-SA');
  assert.equal(resolveIntlLocale('en'), 'en-US');
  assert.equal(resolveIntlLocale('fr'), 'fr-FR');
  assert.equal(resolveIntlLocale('es'), 'es-ES');
  assert.equal(resolveIntlLocale('hi'), 'hi-IN');
  assert.equal(resolveIntlLocale('sw'), 'sw-KE');
  assert.equal(resolveIntlLocale('tr'), 'tr-TR');
});

test('formats numbers and dates consistently per locale without throwing', () => {
  const enNum = formatLocalizedNumber(1234567, 'en');
  assert.equal(enNum, '1,234,567');

  const deNum = formatLocalizedNumber(1234567, 'de');
  assert.equal(deNum, '1.234.567');

  const hiNum = formatLocalizedNumber(123456, 'hi');
  assert.ok(hiNum.length > 0 && hiNum !== '123456');

  const arFormattedDate = formatLocalizedDate(1735689600000, 'ar');
  const enFormattedDate = formatLocalizedDate(1735689600000, 'en');
  assert.ok(arFormattedDate !== '—' && enFormattedDate !== '—');
  assert.notEqual(arFormattedDate, enFormattedDate);

  assert.equal(formatLocalizedDate(null, 'en'), '—');
  assert.ok(formatDurationSeconds(10, 'en').includes('10'));
  assert.ok(formatDurationSeconds(10, 'ar').length > 0);
});
