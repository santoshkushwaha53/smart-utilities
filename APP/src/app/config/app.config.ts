// ⬇️ keep your existing keys, just extend with a tiny auth block
export const APP_CONFIG = {
  appName: 'Horoscope AI',
  notifyHourLocal: 8,

  /** API + OAuth (edit if your ports/domains differ) */
  apiBase: 'http://localhost:4000',
  /** Must match what your server uses for postMessage target (CLIENT_URL) */
  postMessageOrigin: 'http://localhost:8100',

  oauth: {
    facebook: {
      scopes: 'public_profile,email',
      startPath: '/api/auth/facebook/start',
      popup: { width: 520, height: 620 }
    }
  }
} as const;

export type AppConfig = typeof APP_CONFIG;
