// src/app/config/app.config.ts
import { environment } from '../../environments/environment';

const API_BASE = environment.apiBase.replace(/\/+$/, '');

export const APP_CONFIG = {
  appName: 'Horoscope AI',
  notifyHourLocal: 8,

  apiBase: API_BASE,

oauth: {
  allowedMessageSenderOrigins: [ new URL(API_BASE).origin ],
  facebook: {
    scopes: 'public_profile,email',
    startPath: '/auth/facebook/start',
    popup: { width: 520, height: 620 },
    channel: 'sohum_fb_oauth', // ✅ add this
  },
},


  uiOrigins: {
    local: 'http://localhost:8100',
    prodWeb: 'https://sohumastroai.com',
    prodMobile: 'https://m.sohumastroai.com',
  },
} as const;

export type AppConfig = typeof APP_CONFIG;
