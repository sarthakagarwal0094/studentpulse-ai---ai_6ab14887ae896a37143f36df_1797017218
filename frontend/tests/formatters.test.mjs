import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatDateTime,
  formatPercent,
  formatShortDate,
  isValidEmail,
} from '../src/utils/formatters.js';

test('formatPercent formats finite numbers and safely handles invalid inputs', () => {
  assert.equal(formatPercent(78.456), '78.5%');
  assert.equal(formatPercent(0), '0.0%');
  assert.equal(formatPercent(null), '0.0%');
  assert.equal(formatPercent('not-a-number'), '0.0%');
  assert.equal(formatPercent(91.234, 2), '91.23%');
});

test('formatShortDate and formatDateTime parse valid ISO strings and handle empty values', () => {
  assert.equal(formatShortDate(''), '');
  assert.equal(formatShortDate('invalid-date'), '');
  const formatted = formatShortDate('2026-12-02T10:00:00Z');
  assert.ok(formatted.includes('2026'));

  assert.equal(formatDateTime(null), '');
  assert.ok(formatDateTime('2026-12-02T10:00:00Z').includes('2026'));
});

test('isValidEmail validates student email formats strictly', () => {
  assert.equal(isValidEmail('sarthak@university.edu'), true);
  assert.equal(isValidEmail('  student.ai+1@dtu.ac.in  '), true);
  assert.equal(isValidEmail('missing-at.edu'), false);
  assert.equal(isValidEmail('bad@domain'), false);
  assert.equal(isValidEmail(''), false);
});
