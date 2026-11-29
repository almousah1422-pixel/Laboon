import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVATION_CODE_ALPHABET, generateActivationCode, hashActivationCode, normalizeActivationCode } from '../functions/src/activation-code-format.ts';

test('new activation codes are eight cryptographically random, unambiguous symbols', () => {
  const codes = Array.from({ length: 10 }, generateActivationCode);
  assert.ok(codes.every(code => /^[A-HJ-NP-Z2-9]{8}$/.test(code)));
  assert.ok(codes.every(code => code.length === 8));
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(ACTIVATION_CODE_ALPHABET.length, 32);
});

test('new activation code matching is case-insensitive and accepts separators', () => {
  const code = 'K7M9P2RX';
  assert.equal(normalizeActivationCode(' k7m9-p2rx '), code);
  assert.equal(hashActivationCode('k7m9 p2rx'), hashActivationCode(code));
});

test('legacy activation codes remain valid and malformed short codes are rejected', () => {
  const legacy = 'LB0123456789ABCDEF0123456789ABCDEF';
  assert.equal(normalizeActivationCode(legacy.toLowerCase()), legacy);
  assert.ok(hashActivationCode(legacy));
  for (const value of ['K7M9P2R', 'K7M9P2R0', 'K7M9P2RI', 'K7M9P2RO', 'ABCDEFGH!', '']) {
    assert.equal(normalizeActivationCode(value), null);
    assert.equal(hashActivationCode(value), null);
  }
});
