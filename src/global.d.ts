/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
declare module 'argon2-browser';

export {};

/**
 * Optional: if TypeScript still complains about clipboard in some setups
 * (rare once DOM lib is enabled), this keeps you unblocked.
 */
declare global {
  interface Navigator {
    clipboard?: {
      writeText(text: string): Promise<void>;
    };
  }
}
