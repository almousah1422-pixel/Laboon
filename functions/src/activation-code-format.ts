import { createHash, randomInt } from 'node:crypto';

// 32 symbols (40 bits for an eight-character code), excluding I, O, 0 and 1.
export const ACTIVATION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const legacyPattern = /^LB[A-F0-9]{32}$/;
const shortPattern = /^[A-HJ-NP-Z2-9]{8}$/;

export function generateActivationCode(): string {
  return Array.from({ length: 8 }, () => ACTIVATION_CODE_ALPHABET[randomInt(ACTIVATION_CODE_ALPHABET.length)]!).join('');
}

export function normalizeActivationCode(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 100) return null;
  const normalized = value.toUpperCase().replace(/[\s-]/g, '');
  return shortPattern.test(normalized) || legacyPattern.test(normalized) ? normalized : null;
}

export function hashActivationCode(value: unknown): string | null {
  const normalized = normalizeActivationCode(value);
  return normalized ? createHash('sha256').update(normalized).digest('hex') : null;
}
