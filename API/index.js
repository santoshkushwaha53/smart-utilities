// index.js
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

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

dotenv.config();
console.log("[BOOT] index.js file =", new URL(import.meta.url).pathname);

// --- App bootstrap ----------------------------------------------------------
const app = express();
const ENABLE_PREWARM = process.env.ENABLE_PREWARM === 'true';
//const port = process.env.PORT || 4000; for local dev
const PORT = process.env.PORT;               // <-- no fallback on Render

app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  crossOriginEmbedderPolicy: true,
}));

// 🔧 CORS: allow dev + your production domains (m., root, and www)
const ALLOWLIST = [
  'http://localhost:8100',
  'http://localhost:4200',
  'https://m.sohumastroai.com',
  'https://sohumastroai.com',
  'https://www.sohumastroai.com',
];

const corsOptions = {
  origin: (origin, cb) => {
    // Allow non-browser tools (no Origin) and allowlisted sites
    if (!origin || ALLOWLIST.includes(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true, // keep true to preserve login flows if you use cookies
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
};

app.use(cors(corsOptions));
// Handle preflight for all routes
app.options(/.*/, cors(corsOptions));

app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// tiny logger
app.use((req, _res, next) => {
  console.log(req.method, req.path, req.query || {});
  next();
});

// --- Routes (mount order matters!) ------------------------------------------
// Admin/probing for provider routing (READ-ONLY admin API)
app.use('/api/horoscope/providers', providersAdminRouter); // <-- ensure this is mounted

// Status for providers (if you need it on same base, keep it AFTER admin or BEFORE — both work)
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

// Health
app.get('/health', (_req, res) => res.json({ ok: true }));

// Mount AI batch route
app.use("/api/ai", aiBatchRouter);
app.get('/api/ai/ping2', (_req, res) => res.json({ ok: true, direct: true }));
app.get('/__routes_simple', (_req, res) => {
  const out = [];
  for (const layer of (app._router?.stack || [])) {
    if (layer.route?.path) {
      out.push({ mount: '/', path: layer.route.path, methods: Object.keys(layer.route.methods) });
    } else if (layer.name === 'router' && layer.handle?.stack) {
      // best-effort: show mounted router’s routes
      for (const r of layer.handle.stack) {
        if (r.route?.path) out.push({ mount: '(router)', path: r.route.path, methods: Object.keys(r.route.methods) });
      }
    }
  }
  res.type('application/json').send(JSON.stringify(out));
});

app.use("/api/public", rawPublicHoroscope);

// --- Route inspector (to debug mounts) --------------------------------------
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
    if (!app || !app._router || !app._router.stack) {
      return res.json({ routes: [] });
    }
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

// --- DB whoami --------------------------------------------------------------
app.get('/api/db/whoami', async (_req, res) => {
  const r = await query(`
    SELECT
      current_database() AS db,
      inet_server_addr() AS host_ip,
      inet_server_port() AS host_port,
      current_user       AS db_user,
      version()          AS version
  `);
  res.json(r.rows[0]);
});

// --- Optional prewarmers ----------------------------------------------------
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
        await fetch(`http://localhost:${port}${url}`, { headers: { "User-Agent": "SohumAstroAI/1.0" } });
        console.log("prewarmed:", url);
      } catch (e) {
        console.log("prewarm failed:", sign, day, String(e));
      }
    }
  }
}
async function prewarmGenerictodayAndTomorrow() {
  const base = `http://localhost:${port}/api/horoscope/get`;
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
  const base = `http://localhost:${port}/api/horoscope/get`;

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
      try { await postJSON(base, { audience:'generic', sign, system, period:'yearly', topics: TOPICS, lang:'en', tone:'detailed' }); }
      catch (e) { console.error('prewarm yearly fail:', sign, system, e.message); }
    }
  }
}

// --- Start server (capture the server handle!) ------------------------------
const server = app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
  printMounted(app);
});

// If you want to hook on 'listening', now you can – server is defined.
server.on('listening', () => {
  try { printMounted(app); } catch {}
});

// --- Enable optional prewarmers --------------------------------------------
if (ENABLE_PREWARM) {
  prewarmtoday();
  prewarmGenerictodayAndTomorrow();
  prewarmGenericWindowsIfDue();
  setInterval(prewarmtoday, 8 * 60 * 60 * 1000);
  setInterval(prewarmGenerictodayAndTomorrow, 12 * 60 * 60 * 1000);
  setInterval(prewarmGenericWindowsIfDue, 60 * 60 * 1000);
}
