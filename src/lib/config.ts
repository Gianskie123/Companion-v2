/**
 * Prototype configuration.
 *
 * TEST_EMAIL is the single optional exception to synthetic `@example.edu` seed
 * addresses, used ONLY for the "Gian Test" participant account so the developer
 * can verify notification delivery rules while enforcing identical privacy rules.
 * Set VITE_TEST_EMAIL in your environment (never commit real personal emails).
 */
const viteEnv = (import.meta as { env?: Record<string, string | undefined> }).env;

export const TEST_EMAIL: string = (viteEnv?.VITE_TEST_EMAIL ?? '').trim();
