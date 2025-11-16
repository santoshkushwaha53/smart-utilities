// index.js
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import promotionsRouter from './routes/promotions.route.js';
import providersAdminRouter from './routes/providers.admin.route.js';
import statusProvidersRouter from './routes/status.providers.route.js';
import prokeralaRouter from './routes/prokerala.route.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import fbAuthRoutes from './routes/auth.facebook.js';
import todayHoroscopeRoute from './routes/horoscope.today.route.js';
import googleAuthRoutes from './routes/auth.google.js';
import predictionRouter from './routes/prediction.route.js';
import horoscopeReadTableRouter from './routes/horoscope.read.table.route.js';
import horoscopeRouter from './routes/horoscope.route.js'; // unified router
import aiBatchRouter from "./routes/ai.batch.route.js";
import { query } from './src/db.js';
import rawPublicHoroscope from "./routes/horoscope.public.raw.route.js";
import subscriptionsRouter from './routes/subscriptions.route.js';
// [0] NEW: JWT import for auth attach middleware
import jwt from 'jsonwebtoken';
import pointsRouter from './routes/points.route.js'; 
import astroChatRoute from './routes/astrochat.route.js';
import sunCompatRouter from './routes/sun.compat.route.js';
import tarotRoutes from './routes/tarot.routes.js';
dotenv.config();
console.log("[BOOT] index.js file =", new URL(import.meta.url).pathname);
import auspiciousRouter from './routes/auspicious.route.js';
// --- App bootstrap ----------------------------------------------------------
const app = express();
const ENABLE_PREWARM = process.env.ENABLE_PREWARM === 'true';

// One PORT everywhere (Render sets process.env.PORT; default 4000 locally)
const PORT = Number(process.env.PORT ?? 4000);

/* ----------------------------- CORS (FIRST) ------------------------------ */
// Allow dev (ANY localhost port) + your production domains
const PROD_ALLOW = new Set([
  'https://m.sohumastroai.com',
  'https://sohumastroai.com',
  'https://www.sohumastroai.com',
]);

// [1] keep localhost helper
const isLocalhost = (origin) =>
  !!origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

// [2] NEW: allow Capacitor/Ionic app schemes & common LAN testing hosts
const APP_SCHEMES = new Set(['capacitor://localhost', 'ionic://localhost']);
const isLan = (origin) =>
  !!origin && /^https?:\/\/(10\.0\.2\.2|192\.168\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(origin);

const corsOptions = {
  origin: (origin, cb) => {
    // allow non-browser tools (no Origin), any localhost, LAN IPs, mobile app schemes, or exact prod domains
    if (!origin) return cb(null, true);
    if (APP_SCHEMES.has(origin)) return cb(null, true);  // [3] NEW: Capacitor/Ionic
    if (isLocalhost(origin) || isLan(origin)) return cb(null, true); // [4] NEW: LAN ok
    if (PROD_ALLOW.has(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
  maxAge: 86400,
};
app.use(cors(corsOptions));
// Express v5-safe preflight matcher (no bare "*")
app.options(/.*/, cors(corsOptions));

/* ---------------------------- Helmet (SECOND) ---------------------------- */
// Keep protections, but relax cross-origin policies for API usage
app.use(helmet({
  crossOriginEmbedderPolicy: false,                     // allow cross-origin fetch usage
  crossOriginResourcePolicy: { policy: 'cross-origin' },// don't force same-origin for resources
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));

/* ---------------------------- Body/Cookies/Logs -------------------------- */
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// tiny logger
app.use((req, _res, next) => {
  console.log(req.method, req.path, req.query || {});
  next();
});

// [5] NEW: JWT attach middleware (before routes)

app.use((req, _res, next) => {
  const h = req.headers?.authorization || '';
  if (h.startsWith('Bearer ')) {
    const token = h.slice(7);
    try {
      const payload = jwt.verify(token, (process.env.JWT_SECRET || '').trim());
      // Minimal shape expected by requireAuth in promotions.route.js
      req.user = { id: payload.sub, email: payload.email };
    } catch (e) {
      // Invalid/expired token → leave req.user undefined; requireAuth will 401
      console.warn('[JWT] verify failed:', e.message);
    }
  }
  next();
});
// Log just the redeem call once it arrives (helps confirm header & user)
app.use((req, _res, next) => {
  if (req.method === 'POST' && req.path === '/api/promo/redeem') {
    console.log('[REDEEM] auth hdr:', req.headers.authorization || '(none)');
    console.log('[REDEEM] req.user:', req.user || null);
  }
  next();
});

/* ------------------------------- Routes ---------------------------------- */
// Admin/probing for provider routing (READ-ONLY admin API)
app.use('/api/horoscope/providers', providersAdminRouter);
app.use('/api/horoscope/providers', statusProvidersRouter);

// today helper endpoints (legacy/simple)
app.use('/api/horoscope/today', todayHoroscopeRoute);

// Prokerala raw/cache caller
app.use('/api/prokerala', prokeralaRouter);

// Auth & user
app.use('/api/auth', authRoutes);
app.use('/api/auth/facebook', fbAuthRoutes);
app.use('/api/auth', googleAuthRoutes);
app.use('/api/user', userRoutes);

// Predictions (LLM)
app.use('/api/prediction', predictionRouter);

// ✅ Unified multi-period, multi-topic horoscope endpoint (serves /api/horoscope/get)
app.use('/api/horoscope', horoscopeRouter);

// ✅ Read-table helper under /api/horoscope/read to avoid shadowing
app.use('/api/horoscope/read', horoscopeReadTableRouter);

// Public raw endpoints
app.use("/api/public", rawPublicHoroscope);

// Health
app.get('/health', (_req, res) => res.json({ ok: true }));

// Utilities for quick inspection
app.get('/api/ai/ping2', (_req, res) => res.json({ ok: true, direct: true }));
app.use("/api/ai", aiBatchRouter);

app.get('/__routes_simple', (_req, res) => {
  const out = [];
  for (const layer of (app._router?.stack || [])) {
    if (layer.route?.path) {
      out.push({ mount: '/', path: layer.route.path, methods: Object.keys(layer.route.methods) });
    } else if (layer.name === 'router' && layer.handle?.stack) {
      for (const r of layer.handle.stack) {
        if (r.route?.path) out.push({ mount: '(router)', path: r.route.path, methods: Object.keys(r.route.methods) });
      }
    }
  }
  res.type('application/json').send(JSON.stringify(out));
});

/* ------------------------ Route inspector (debug) ------------------------ */
function printMounted(appRef) {
  const paths = [];
  appRef?._router?.stack?.forEach((layer) => {
    if (layer?.route?.path) {
      const methods = Object.keys(layer.route.methods)
        .filter((m) => layer.route.methods[m])
        .map((m) => m.toUpperCase())
        .join(',');
      paths.push(`${methods} ${layer.route.path}`);
    } else if (layer?.name === 'router' && layer?.regexp) {
      const base = layer.regexp?.toString?.()
        .replace(/^\/\^\\\//, '/')
        .replace(/\\\/\?\(\?=\\\/\|\$\)\/i$/, '') || '(router)';
      paths.push(`ROUTER ${base}`);
    }
  });
  console.log('ROUTES MOUNTED:', paths);
}

app.get('/__routes', (_req, res) => {
  try {
    if (!app || !app._router || !app._router.stack) return res.json({ routes: [] });
    const routes = [];
    for (const layer of app._router.stack) {
      if (layer?.route?.path) {
        routes.push({
          path: layer.route.path,
          methods: Object.keys(layer.route.methods).map(m => m.toUpperCase())
        });
      } else if (layer?.name === 'router' && layer?.handle?.stack) {
        for (const sub of layer.handle.stack) {
          if (sub?.route?.path) {
            routes.push({
              path: '(mounted) ' + sub.route.path,
              methods: Object.keys(sub.route.methods).map(m => m.toUpperCase())
            });
          }
        }
      }
    }
    res.json({ routes });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ------------------------------ DB whoami -------------------------------- */
// Replace your existing whoami with this richer version:
app.get('/api/debug/whoami', (req, res) => {
  const h = req.headers?.authorization || '';
  const bearer = h.startsWith('Bearer ') ? h.slice(7) : null;

  let decoded = null;
  let verifyError = null;
  try {
    if (bearer) {
      decoded = jwt.verify(bearer, (process.env.JWT_SECRET || '').trim());
    }
  } catch (e) {
    verifyError = e?.message || String(e);
  }

  res.json({
    hasAuthHeader: !!h,
    bearerLen: bearer ? bearer.length : 0,
    verifyError,                // <-- if non-null, this tells you what's wrong
    decoded: decoded
      ? { sub: decoded.sub, email: decoded.email, iat: decoded.iat, exp: decoded.exp }
      : null,
    reqUser: req.user ?? null   // <-- what your middleware set
  });
});

/*--------------Promotions------------*/
app.use('/api', promotionsRouter);
/*--------------Subscriptions------------*/

console.log('[BOOT] subscriptionsRouter typeof =', typeof subscriptionsRouter);
app.use('/api/subscription', subscriptionsRouter);

// Inline probe to prove base works even if import breaks
app.get('/api/subscription/ping-inline', (_req, res) => res.json({ ok: true, scope: 'index.inline' }));
app.use('/api', pointsRouter);   

//AI Astrologer Chat
app.use('/api/astrochat', astroChatRoute);
//Compatibility
app.use('/api/v1/sun-compat', sunCompatRouter);
// mount tarot under /api/tarot
app.use('/api/tarot', tarotRoutes);
app.use('/api/astro', auspiciousRouter);
/* --------------------------- Optional prewarmers ------------------------- */
const SIGNS = ["aries","taurus","gemini","cancer","leo","virgo","libra","scorpio","sagittarius","capricorn","aquarius","pisces"];
const TOPICS = ['general','love','career','money','health','relationships','numerology','lucky_number','lucky_color'];

async function postJSON(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type':'application/json', 'User-Agent':'SohumAstroAI/1.0' },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${await r.text()}`);
  return r.json();
}
async function prewarmtoday() {
  for (const sign of SIGNS) {
    for (const day of ["today","tomorrow"]) {
      try {
        const url = `/api/horoscope/today?sign=${sign}&day=${day}`;
        await fetch(`http://localhost:${PORT}${url}`, { headers: { "User-Agent": "SohumAstroAI/1.0" } });
        console.log("prewarmed:", url);
      } catch (e) {
        console.log("prewarm failed:", sign, day, String(e));
      }
    }
  }
}
async function prewarmGenerictodayAndTomorrow() {
  const base = `http://localhost:${PORT}/api/horoscope/get`;
  for (const sign of SIGNS) {
    for (const system of ['vedic','western']) {
      for (const period of ['today','tomorrow']) {
        try {
          await postJSON(base, { audience: 'generic', sign, system, period, topics: TOPICS, lang:'en', tone:'concise' });
          console.log('prewarm/get ok:', sign, system, period);
        } catch (e) {
          console.error('prewarm/get fail:', sign, system, period, e.message);
        }
      }
    }
  }
}
async function prewarmGenericWindowsIfDue() {
  const now = new Date();
  const day = now.getDay(); // 0 Sun..6 Sat
  const date = now.getDate();
  const month = now.getMonth(); // 0..11
  const base = `http://localhost:${PORT}/api/horoscope/get`;

  if (day === 1 && now.getHours() === 0 && now.getMinutes() >= 10 && now.getMinutes() < 60) {
    for (const sign of SIGNS) for (const system of ['vedic','western']) {
      try { await postJSON(base, { audience:'generic', sign, system, period:'weekly', topics: TOPICS, lang:'en', tone:'concise' }); }
      catch (e) { console.error('prewarm weekly fail:', sign, system, e.message); }
    }
  }
  if (date === 1 && now.getHours() === 0 && now.getMinutes() >= 15 && now.getMinutes() < 60) {
    for (const sign of SIGNS) for (const system of ['vedic','western']) {
      try { await postJSON(base, { audience:'generic', sign, system, period:'monthly', topics: TOPICS, lang:'en', tone:'concise' }); }
      catch (e) { console.error('prewarm monthly fail:', sign, system, e.message); }
    }
  }
  if (date === 1 && month === 0 && now.getHours() === 0 && now.getMinutes() >= 20 && now.getMinutes() < 60) {
    for (const sign of SIGNS) for (const system of ['vedic','western']) {
      try { await postJSON(base, { audience:'generic', sign, system, period:'yearly', topics: TOPICS, lang:'detailed' }); }
      catch (e) { console.error('prewarm yearly fail:', sign, system, e.message); }
    }
  }
}

/* ------------------------------ Start server ----------------------------- */
const server = app.listen(PORT, () => {
  console.log(`[BOOT] Listening on PORT=${PORT}`);
  printMounted(app);
});
server.on('listening', () => {
  try { printMounted(app); } catch {}
});

/* -------------------------- Enable prewarmers ----------------------------- */
if (ENABLE_PREWARM) {
  prewarmtoday();
  prewarmGenerictodayAndTomorrow();
  prewarmGenericWindowsIfDue();
  setInterval(prewarmtoday, 8 * 60 * 60 * 1000);
  setInterval(prewarmGenerictodayAndTomorrow, 12 * 60 * 60 * 1000);
  setInterval(prewarmGenericWindowsIfDue, 60 * 60 * 1000);
}
