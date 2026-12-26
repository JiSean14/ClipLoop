import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

/**
 * Supabase's library makes the one-time proof for Google with the browser's `crypto`. Without it,
 * it would silently use guessable numbers, and send them unscrambled.
 */
if (typeof globalThis.crypto?.subtle?.digest !== 'function') {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues,
      subtle: { digest: (_: 'SHA-256', data: BufferSource) => digest(CryptoDigestAlgorithm.SHA256, data) },
    },
  });
}
