// routes/prokerala.route.js
import express from 'express';
import pool, { query } from '../src/db.js';   // ✅ db.js must export `query`
import { callProkerala } from '../utils/prokerala.js';
import { hashRequest } from '../utils/hash.js';

const router = express.Router();

/*
POST /api/prokerala/run
{
  "endpoint": "v2/astrology/panchang",
  "params": {
    "coordinates": "3.1390,101.6869",
    "datetime": "1990-06-02T10:30:00+08:00",
    "ayanamsa": 1,
    "language": "en"
  },
  "system": "vedic",
  "calc_type": "panchang",
  "context_ts": "1990-06-02T10:30:00+08:00",
  "lang": "en",
  "profileId": null,
  "force": false
}
*/

// ---- tiny helpers (local, no external deps) --------------------
const ALLOWED_PREFIX = /^v2\/(astrology|horoscope)\//i;

const safeStringify = (obj) => {
  try { return JSON.stringify(obj ?? {}); }
  catch { return JSON.stringify({ error: 'stringify_failed' }); }
};

function deriveContextTs(context_ts, params) {
  if (context_ts) return context_ts;
  // many ProKerala endpoints use params.datetime (panchang, profiles, etc.)
  if (params && typeof params.datetime === 'string') return params.datetime;
  if (params && params.profile && typeof params.profile.datetime === 'string') return params.profile.datetime;
  return null;
}

function cacheTTLClause(calc_type) {
  // Only add TTL for high-churn resources to avoid stale cache forever.
  // Panchang varies daily; cache for 24h. Everything else: no TTL (your original behavior).
  if (calc_type && calc_type.toLowerCase().startsWith('panchang')) {
    return "AND created_at >= now() - interval '24 hours'";
  }
  return '';
}
// ----------------------------------------------------------------

router.post('/run', async (req, res) => {
  const t0 = Date.now();
  try {
    let {
      endpoint,
      params = {},
      system = null,
      calc_type = null,
      context_ts = null,
      lang = 'en',
      profileId = null,
      force = false,
    } = req.body || {};

    // ✅ validate endpoint shape (defensive; keeps your flexibility)
    if (!endpoint || typeof endpoint !== 'string') {
      return res.status(400).json({ error: 'endpoint (string) is required' });
    }
    if (!ALLOWED_PREFIX.test(endpoint)) {
      return res.status(400).json({ error: 'endpoint must start with v2/astrology or v2/horoscope' });
    }

    // ✅ auto-derive context_ts if not provided
    context_ts = deriveContextTs(context_ts, params);

    // ✅ create hash (use your current function; you already rely on it)
    const request_hash = hashRequest(endpoint, params);

    // ✅ check cache (with small TTL for panchang only)
    if (!force) {
      const ttlWhere = cacheTTLClause(calc_type);
      const cached = await query(
        `SELECT * FROM astro_raw_event WHERE request_hash=$1 ${ttlWhere} LIMIT 1`,
        [request_hash]
      );
      if (cached.rows.length) {
        return res.json({ fromCache: true, rawEvent: cached.rows[0] });
      }
    }

    // ✅ call API (wrap non-JSON responses)
    let data;
    let credits = null;

    try {
      const resp = await callProkerala(endpoint, params); // should throw on non-2xx
      data = resp?.data;

      // ensure JSON object for DB: if provider returns string/HTML, wrap it
      if (typeof data === 'string') data = { raw: data };

      credits = parseInt(
        resp?.headers?.['x-credits-used'] ||
        resp?.headers?.['x-credits'] ||
        resp?.headers?.['x-credit'] || '0',
        10
      ) || null;
    } catch (e) {
      // provider error bodies can be text/HTML—normalize to JSON
      const body = e?.response?.data;
      data = (body && typeof body === 'object') ? body : { error: String(body || e.message || 'Unknown error') };
      // We still proceed to store the errored response into DB so you can inspect later
    }

    // ✅ SQL insert or update
    // Important: cast to ::jsonb and pass JSON **strings** (not raw objects)
    const insertSql = `
      INSERT INTO astro_raw_event
        (profile_id, system, calc_type, context_ts, endpoint, request_params, response_json, credits_used, lang, request_hash)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10)
      ON CONFLICT (request_hash) DO UPDATE
        SET response_json = EXCLUDED.response_json,
            credits_used  = EXCLUDED.credits_used
      RETURNING *;
    `;

    // stringify to guarantee valid JSON input for ::jsonb
    const paramsJson = safeStringify(params);
    const dataJson   = safeStringify(data);

    const vals = [
      profileId,
      system,
      calc_type,
      context_ts,
      endpoint,
      paramsJson,
      dataJson,
      credits,
      lang,
      request_hash,
    ];

    const saved = await query(insertSql, vals);

    res.json({
      fromCache: false,
      rawEvent: saved.rows[0],
      ms: Date.now() - t0
    });
  } catch (err) {
    console.error('Prokerala error:', err?.response?.data || err);
    const status = err?.response?.status || 500;
    res
      .status(status)
      .json({ error: err?.response?.data || err.message || 'Unknown error' });
  }
});

// ✅ convenience fetch by ID
router.get('/raw/:id', async (req, res) => {
  try {
    const r = await query('SELECT * FROM astro_raw_event WHERE id=$1', [
      req.params.id,
    ]);
    if (!r.rows.length) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
