import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import cookieParser from "cookie-parser";
import fbAuthRoutes from "./routes/auth.facebook.js";

// Daily horoscope proxy (multi-provider with caching/fallbacks)
import dailyHoroscopeRoute from './routes/horoscope.daily.route.js';

dotenv.config();

const app = express();

app.use(helmet());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// tiny logger
app.use((req, _res, next) => { console.log(req.method, req.path, req.query || {}); next(); });

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/horoscope/daily', dailyHoroscopeRoute);



app.use(cookieParser());
app.use("/api/auth/facebook", fbAuthRoutes);

// ---- provider status (debug) -----------------------------------
app.get('/api/horoscope/providers/status', async (_req, res) => {
  async function check(name, fn) {
    const t0 = Date.now();
    try {
      await fn();
      return { name, ok: true, ms: Date.now() - t0 };
    } catch (e) {
      return { name, ok: false, err: String(e?.message || e), ms: Date.now() - t0 };
    }
  }

  const results = await Promise.all([
    // Aztro (POST must return JSON)
    check('aztro', async () => {
      const r = await fetch('https://aztro.sameerkumar.website/?sign=leo&day=today', { method: 'POST' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await r.json();
    }),
    // Horoscope-App (Vercel)
    check('horoscope-app', async () => {
      const r = await fetch('https://horoscope-app-api.vercel.app/api/v1/get-horoscope/daily?sign=leo&day=today');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await r.json();
    }),
    // Ohmanda
    check('ohmanda', async () => {
      const r = await fetch('https://ohmanda.com/api/horoscope/leo');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await r.json();
    })
  ]);

  res.json({ results, ts: new Date().toISOString() });
});
// ----------------------------------------------------------------

app.get('/health', (_req, res) => res.json({ ok: true }));

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));

// ---- prewarm cache (optional, nice UX) --------------------------
const SIGNS = ["aries","taurus","gemini","cancer","leo","virgo","libra","scorpio","sagittarius","capricorn","aquarius","pisces"];

async function prewarmDaily() {
  for (const sign of SIGNS) {
    for (const day of ["today","tomorrow"]) {
      try {
        const url = `http://localhost:${port}/api/horoscope/daily?sign=${sign}&day=${day}`;
        await fetch(url, { headers: { "User-Agent": "SohumAstroAI/1.0" } });
        console.log("prewarmed:", sign, day);
      } catch (e) {
        console.log("prewarm failed:", sign, day, String(e));
      }
    }
  }
}
prewarmDaily();
setInterval(prewarmDaily, 8 * 60 * 60 * 1000);
// ----------------------------------------------------------------
