import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWebSearchUrl, evaluateSpotlightMath } from './spotlight';

test('evaluateSpotlightMath evaluates arithmetic with precedence and parentheses', () => {
  assert.equal(evaluateSpotlightMath('12 + 8 * 2')?.value, 28);
  assert.equal(evaluateSpotlightMath('(12 + 8) * 2')?.value, 40);
  assert.equal(evaluateSpotlightMath('2^10')?.value, 1024);
  assert.equal(evaluateSpotlightMath('12,5 × 4')?.value, 50);
  assert.equal(evaluateSpotlightMath('250 ÷ 8')?.value, 31.25);
  assert.equal(evaluateSpotlightMath('10 - 20')?.value, -10);
});

test('evaluateSpotlightMath safely rejects non-math, malformed, and division by zero', () => {
  assert.equal(evaluateSpotlightMath(''), null);
  assert.equal(evaluateSpotlightMath('youtube'), null);
  assert.equal(evaluateSpotlightMath('12345'), null);
  assert.equal(evaluateSpotlightMath('-5'), null);
  assert.equal(evaluateSpotlightMath('10 / 0'), null);
  assert.equal(evaluateSpotlightMath('10 % 0'), null);
  assert.equal(evaluateSpotlightMath('2 + (3 * 4'), null);
  assert.equal(evaluateSpotlightMath('alert(1)'), null);
  assert.equal(evaluateSpotlightMath('1..2 + 3'), null);
});

test('buildWebSearchUrl safely encodes Slovak search queries over https', () => {
  assert.equal(
    buildWebSearchUrl('počasie Poprad'),
    'https://www.google.com/search?q=po%C4%8Dasie%20Poprad'
  );
});
