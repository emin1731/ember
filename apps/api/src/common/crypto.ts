import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes, URL-safe: session tokens and email-link tokens. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Tokens are stored only as their SHA-256 (hex), never as the token itself. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
