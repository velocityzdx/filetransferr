/**
 * Crypto utilities for password hashing using PBKDF2 (Web Crypto API).
 * Used instead of bcrypt because it's native to the Workers runtime.
 */

const ITERATIONS = 100000;
const HASH_ALGO = "SHA-256";
const KEY_LENGTH = 256; // bits

/**
 * Hash a password with a random salt using PBKDF2.
 * @param {string} password
 * @returns {Promise<string>} base64-encoded salt:hash
 */
export async function hashPassword(password) {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );

  const hashBuffer = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: HASH_ALGO },
    baseKey,
    KEY_LENGTH
  );

  const saltB64 = btoa(String.fromCharCode(...salt));
  const hashB64 = btoa(String.fromCharCode(...new Uint8Array(hashBuffer)));
  return `${saltB64}:${hashB64}`;
}

/**
 * Verify a password against a stored PBKDF2 hash.
 * @param {string} password
 * @param {string} stored  base64 salt:hash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, stored) {
  const [saltB64, hashB64] = stored.split(":");
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const expectedHash = atob(hashB64);

  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );

  const hashBuffer = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: HASH_ALGO },
    baseKey,
    KEY_LENGTH
  );

  const actualHash = String.fromCharCode(...new Uint8Array(hashBuffer));
  return actualHash === expectedHash;
}
