import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOtpAuthUri, generateBase32Secret, generateTotpToken, verifyTotpCode } from './totp';

test('RFC 6238 TOTP generates and verifies codes across valid time window and rejects invalid codes', () => {
  const secret = generateBase32Secret();
  assert.match(secret, /^[A-Z2-7]+$/);
  assert.ok(secret.length >= 16);

  const now = 1_765_000_000_000;
  const currentCode = generateTotpToken(secret, now);
  assert.match(currentCode, /^\d{6}$/);

  assert.equal(verifyTotpCode(secret, currentCode, now), true);
  // 25s earlier should still verify within ±1 step window
  assert.equal(verifyTotpCode(secret, currentCode, now + 25_000, 1), true);
  // 5 minutes away must fail
  assert.equal(verifyTotpCode(secret, currentCode, now + 300_000, 1), false);
  // Static or malformed codes must fail
  assert.equal(verifyTotpCode(secret, '246810', now), currentCode === '246810');
  assert.equal(verifyTotpCode(secret, 'abc123', now), false);
  assert.equal(verifyTotpCode(null, currentCode, now), false);

  const uri = buildOtpAuthUri('admin@nextnewsbd.com', 'NEXT NEWS BD', secret);
  assert.ok(uri.startsWith('otpauth://totp/'));
  assert.ok(uri.includes(`secret=${secret}`));
});
