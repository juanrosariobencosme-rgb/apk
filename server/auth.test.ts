import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAccessToken,
  hashAccessToken,
  hashPassword,
  isValidAccountProfile,
  normalizePhone,
  verifyPassword,
} from './auth.ts';

test('password hashes verify only the original password', async () => {
  const encoded = await hashPassword('Secure-pass-2026');

  assert.equal(await verifyPassword('Secure-pass-2026', encoded.salt, encoded.hash), true);
  assert.equal(await verifyPassword('wrong-password', encoded.salt, encoded.hash), false);
  assert.equal(await verifyPassword('Secure-pass-2026', 'invalid', encoded.hash), false);
});

test('access tokens are random and stored as one-way hashes', () => {
  const first = createAccessToken();
  const second = createAccessToken();

  assert.notEqual(first, second);
  assert.notEqual(hashAccessToken(first), first);
  assert.notEqual(hashAccessToken(first), hashAccessToken(second));
});

test('account profile validation rejects missing identity fields', () => {
  assert.equal(
    isValidAccountProfile({
      role: 'buyer',
      name: 'Comprador',
      email: 'buyer@example.com',
      phone: '8095550101',
      location: 'Santiago, Santiago',
    }),
    true
  );
  assert.equal(
    isValidAccountProfile({
      role: 'admin',
      name: 'Admin',
      email: 'admin@example.com',
      phone: '8095550101',
      location: 'Santiago, Santiago',
    }),
    false
  );
});

test('phone normalization accepts Dominican country-code input', () => {
  assert.equal(normalizePhone('+1 (809) 555-0101'), '8095550101');
});
