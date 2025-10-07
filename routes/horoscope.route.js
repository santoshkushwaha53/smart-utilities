// routes/horoscope.route.js
import express from 'express';
import path from 'path';
import crypto from 'node:crypto';

import { query } from '../src/db.js';
import { writePredictionFromRaw } from '../utils/llm.js';
import { estimateCostUSD } from '../utils/pricing.js';
import { getSetting } from '../src/settings.js';
import { fetchRoutedRawSnapshot } from '../src/providerRouter.js';

const ROUTER_VERSION = 'v12.5-personal-raw-hardened';
console.log('[HORO ROUTER LOADED]', {
  file: import.meta?.url || path.resolve('routes/horoscope.route.js'),
  version: ROUTER_VERSION
});

/* ---------- settings ---------- */
const AI_PREDICTION_ON = await getSetting('ai', 'AI_PREDICTION_ON', true);
const SYSTEM_DEFAULT   = await getSetting('provider', 'HOROSCOPE_SYSTEM_DEFAULT', 'western');
const PK_MODE          = await getSetting('provider', 'PROKERALA_MODE', 'sandbox'); // sandbox|live

const router = express.Router();

/* ---------- constants ---------- */
const DEFAULT_COORDS = process.env.APP_COORDS || '3.1390,101.6869';
const DEFAULT_MODEL  = process.env.LLM_MODEL  || 'gpt-4o-mini';

/* ---------- helpers ---------- */
const safeStringify = (obj) => { try { return JSON.stringify(obj ?? {}) } catch { return '{"error":"stringify_failed"}' } };

function makeRequestHashSafe(endpoint, params) {
  try {
    const s = `${String(endpoint || '')}::${JSON.stringify(params ?? {})}`;
    return crypto.createHash('sha256').update(s).digest('hex');
  } catch {
    return crypto.randomUUID().replace(/-/g, '');
  }
}

function resolveWindow({ period, system, isPersonal, profile, pkMode }) {
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

  const sandboxOn = String(pkMode || '').toLowerCase() === 'sandbox';

  const today = new Date();
  let start = new Date(today), end = new Date(today), singleISO = null;

  switch ((period || 'today').toLowerCase()) {
    case 'today':
    case 'today':
      singleISO = `${fmt(today)}T10:30:00+08:00`;
      break;
    case 'tomorrow':
      const t = new Date(today); t.setDate(t.getDate() + 1);
      start = t; end = t; singleISO = `${fmt(t)}T10:30:00+08:00`;
      break;
    case 'yesterday':
      const y = new Date(today); y.setDate(y.getDate() - 1);
      start = y; end = y; singleISO = `${fmt(y)}T10:30:00+08:00`;
      break;
    case 'weekly':
      const day = today.getDay();
      const delta = (day === 0 ? -6 : 1 - day);
      start = new Date(today); start.setDate(today.getDate() + delta);
      end = new Date(start); end.setDate(start.getDate() + 6);
      break;
    case 'monthly':
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      end   = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      break;
    case 'yearly':
      start = new Date(today.getFullYear(), 0, 1);
      end   = new Date(today.getFullYear(), 11, 31);
      break;
    default:
      singleISO = `${fmt(today)}T10:30:00+08:00`;
  }

  // Base ISO comes from window
  let iso = singleISO || `${fmt(start)}T10:30:00+08:00`;

  // If personal audience → prefer profile datetime
  if (isPersonal && profile?.datetime) {
    iso = profile.datetime;
  }

  // Sandbox override: Prokerala only allows Jan 1
  if (sandboxOn && system?.toLowerCase() === 'vedic') {
    const tzMatch = iso?.match(/([+\-]\d{2}):?(\d{2})$/);
    const tz = tzMatch ? iso.slice(-6) : '+05:30';
    iso = `2025-01-01T10:30:00${tz}`;
    start = end = new Date(`2025-01-01T10:30:00${tz}`);
  }

  return { start: fmt(start), end: fmt(end), singleISO, iso, sandbox: sandboxOn };
}




async function ensureSignId(sign) {
  const code = String(sign || '').toLowerCase().trim();
  let r = await query('SELECT id FROM zodiac_sign WHERE code=$1', [code]);
  if (r.rows.length) return r.rows[0].id;
  r = await query(
    'INSERT INTO zodiac_sign (code) VALUES ($1) ON CONFLICT (code) DO UPDATE SET code=EXCLUDED.code RETURNING id',
    [code]
  );
  return r.rows[0].id;
}

/* ---------- DB writes ---------- */

/**
 * PERSONAL ONLY: raw snapshot into astro_raw_event (robust)
 * - Guarantees a non-null request_hash
 * - Uses ON CONFLICT(request_hash) DO UPDATE RETURNING *
 * - If RETURNING yields no row (rare driver/DDL edge), fetches by request_hash
 * - Loud logging to show endpoint/params/hash and the returned id
 */
async function insertPersonalRaw({ system, profile_id, iso, lang, endpoint, params, data }) {
  const request_hash = makeRequestHashSafe(endpoint, params);
  const reqParams = safeStringify(params);
  const respJson  = safeStringify(data);

  console.log('[RAW/PERSONAL][TRY]', { profile_id, system, iso, lang, endpoint, request_hash });

  const sql = `
    INSERT INTO astro_raw_event
      (sign_id, profile_id, system, calc_type, context_ts, endpoint,
       request_params, response_json, credits_used, lang, request_hash, updated_at)
    VALUES (NULL,$1,$2,'panchang',$3,$4,$5::jsonb,$6::jsonb,NULL,$7,$8,now())
    ON CONFLICT (request_hash) DO UPDATE
      SET response_json = EXCLUDED.response_json,
          updated_at    = now()
    RETURNING *`;

  const vals = [profile_id, system, iso, endpoint, reqParams, respJson, lang, request_hash];

  let r;
  try {
    r = await query(sql, vals);
  } catch (e) {
    console.error('[RAW/PERSONAL][INSERT ERR]', e.message);
    throw e;
  }

  let row = r.rows?.[0];
  if (!row || !row.id) {
    console.warn('[RAW/PERSONAL][RETURNING EMPTY] doing lookup by request_hash…', request_hash);
    const look = await query('SELECT * FROM astro_raw_event WHERE request_hash=$1 ORDER BY updated_at DESC LIMIT 1', [request_hash]);
    row = look.rows?.[0];
  }

  if (!row || !row.id) {
    console.error('[RAW/PERSONAL][FATAL] could not obtain astro_raw_event row for request_hash', request_hash);
    throw new Error('failed_to_create_personal_raw_event');
  }

  console.log('[RAW/PERSONAL][OK]', { id: row.id, request_hash });
  return row;
}

/**
 * GENERIC header upsert that ALWAYS returns the header UUID (id).
 */
async function upsertGenericRaw({ sign_id, system, period, topic, lang, rawJson, modelNameLabel = 'raw-snapshot', provider = 'provider' }) {
  const today = new Date(); const pad = n => String(n).padStart(2,'0');
  const valid_from = `${today.getFullYear()}-${pad(today.getMonth()+1)}-${pad(today.getDate())}`;

  const up = `
    INSERT INTO horoscope_generic
      (sign_id, system, period, topic, valid_from, lang, provider, model_name, text, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
    ON CONFLICT (sign_id, system, period, topic, valid_from, lang)
    DO UPDATE SET text=EXCLUDED.text, model_name=EXCLUDED.model_name, updated_at=now()
    RETURNING *`;
  const vals = [sign_id, system, period, topic, valid_from, lang, provider, modelNameLabel, JSON.stringify(rawJson ?? {})];
  const r = await query(up, vals);
  return r.rows[0];
}

/** PERSONAL detail prediction row */
async function saveUserPrediction({
  profile_id, raw_event_id, system, period, start, end, topic, lang, tone,
  model, text, usage, rawSnapshot
}) {
  const cost = usage ? estimateCostUSD(model, usage) : 0;
  const sql = `
    INSERT INTO astro_prediction_user
      (profile_id, raw_event_id, system, period, period_start, period_end, topic, audience_scope,
       lang, tone, model_provider, model_name, text,
       prompt_tokens, completion_tokens, cost_usd, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,'personal',
            $8,$9,'openai',$10,$11,
            $12,$13,$14, now())
    RETURNING *`;
  const vals = [
    profile_id, raw_event_id, system, period, start, end, topic,
    lang, tone, model, text,
    usage?.input_tokens ?? null, usage?.output_tokens ?? null, cost
  ];
  const r = await query(sql, vals);
  return r.rows[0];
}

/**
 * GENERIC detail prediction row
 *  - raw_event_id         = headerId
 *  - horoscope_generic_id = headerId
 */
async function saveGenericPrediction({
  headerId,               // REQUIRED: uuid from horoscope_generic.id
  sign_id,
  system,
  period, start, end,
  topic, lang, tone,
  model, text, usage,
  rawSnapshot
}) {
  if (!headerId) {
    throw new Error('saveGenericPrediction: headerId (horoscope_generic.id) is required for generic audience');
  }

  console.log('[GENERIC] inserting prediction with', { headerId, sign_id, system, period, topic });

  const cost = usage ? estimateCostUSD(model, usage) : 0;

  const sql = `
    INSERT INTO astro_prediction
      (raw_event_id, horoscope_generic_id, sign_id, system,
       period, period_start, period_end, topic, audience_scope,
       lang, tone, model_provider, model_name, text,
       prompt_tokens, completion_tokens, cost_usd, raw_snapshot, updated_at)
    VALUES ($1, $1, $2, $3,
            $4, $5, $6, $7, 'generic',
            $8, $9, 'openai', $10, $11,
            $12, $13, $14, $15::jsonb, now())
    RETURNING *`;

  const vals = [
    headerId,                            // $1  -> raw_event_id AND horoscope_generic_id
    sign_id,                             // $2
    system,                              // $3
    period,                              // $4
    start,                               // $5
    end,                                 // $6
    topic,                               // $7
    lang,                                // $8
    tone,                                // $9
    model,                               // $10
    text,                                // $11
    usage?.input_tokens ?? null,         // $12
    usage?.output_tokens ?? null,        // $13
    cost,                                // $14
    safeStringify(rawSnapshot)           // $15
  ];

  const r = await query(sql, vals);
  return r.rows[0];
}

/* ---------- AI wrapper ---------- */
async function maybePredict({ aiOn, period, lang, tone, rawJson, model }) {
  if (!aiOn) return { ok: false, text: null, model, usage: null };
  try {
    const gen = await writePredictionFromRaw({ period, lang, tone, rawJson, model });
    return { ok: true, text: gen?.text || '', model: gen?.model || model, usage: gen?.usage || null };
  } catch (e) {
    return { ok: false, text: `[unavailable] ${String(e?.message || e || 'prediction_failed')}`, model: `${model} (error)`, usage: null };
  }
}

/* ---------- ROUTE ---------- */
router.post('/get', async (req, res) => {
  console.log('[HORO/ENTER]', ROUTER_VERSION, {
    audience: req.body?.audience, 
    sign: req.body?.sign, 
    system: req.body?.system, 
    period: req.body?.period
  });

  try {
    res.set('X-Horo-Version', ROUTER_VERSION);

    const {
      audience = 'generic',
      sign = 'aries',
      system = SYSTEM_DEFAULT,
      period = 'today',
      topics = ['general'],
      lang = 'en',
      tone = 'concise',
      profileId = null,
      profile = {}
    } = req.body || {};

    const isPersonal = audience === 'personal';
    const isGeneric  = audience === 'generic';

    if (!isPersonal && !isGeneric) {
      return res.status(400).json({ error: "audience must be either 'personal' or 'generic'" });
    }
    if (isPersonal && !profileId) {
      return res.status(400).json({ error: "profileId is required for audience='personal'" });
    }

    // === compute window once ===
    const win = resolveWindow({
      period,
      system,
      isPersonal,
      profile,
      pkMode: PK_MODE,           // already handles sandbox override internally
    });

    // Hoisted variables for use throughout the handler
    let { start, end } = win;    // 'YYYY-MM-DD' strings
    let iso = profile?.datetime  // prefer profile datetime for personal audience
      ? profile.datetime
      : (win.singleISO || `${start}T10:30:00+08:00`);

    const sign_id = await ensureSignId(sign);
    const coords  = profile?.coordinates || DEFAULT_COORDS;

    console.log('[HORO/PARAMS]', { period, lang, tone, coords, iso });

    // === provider request ===
    const feature = (String(system).toLowerCase() === 'vedic')
      ? 'raw_panchang'
      : 'horoscope_prediction';

    const prov = await fetchRoutedRawSnapshot({
      feature,
      system,
      period,
      topic: topics[0],
      iso,
      lang,
      coords,
      sign
    });

    console.log('[HORO/RAW]', {
      provider: prov.provider, ok: prov.ok,
      status: prov.status, endpoint: prov.endpoint
    });

    if (!prov.ok) {
      return res.status(prov.status || 400).json({
        error: 'provider_error',
        provider: prov.provider,
        endpoint: prov.endpoint,
        params: prov.params,
        body: prov.data
      });
    }

    // --- writes ---

    const rawBundle = [{ date: iso, data: prov.data }];

    let personal_raw_id = null;
    const headerIdsByTopic = {};
//Personal by User ID
    if (isPersonal) {      
            console.log('[HORO/PERSONAL] insert astro_raw_event');
            const rawRow = await insertPersonalRaw({
              system, profile_id: profileId, iso, lang,
              endpoint: prov.endpoint, params: prov.params, data: prov.data
            });
            personal_raw_id = rawRow.id;
            console.log('[HORO/PERSONAL] raw_event_id=', personal_raw_id);
    } 
    //Generic for the All User
    else 
      {
      console.log('[HORO/GENERIC] upsert horoscope_generic');
      for (const topic of topics) {
        const cacheRow = await upsertGenericRaw({
          sign_id, system, period, topic, lang,
          rawJson: prov.data,
          modelNameLabel: prov.ok ? (prov.provider || 'raw-snapshot') : 'raw-error',
          provider: prov.provider || 'provider'
        });
        if (!cacheRow?.id) {
          console.error('[GENERIC] upsertGenericRaw returned no id for topic', topic, cacheRow);
          return res.status(500).json({ error: `failed to create header (horoscope_generic) for ${topic}` });
        }
        headerIdsByTopic[topic] = cacheRow.id;
      }
    }

    // 3) Predict + write detail
    const results = {};
    for (const topic of topics) {
      const pred = await maybePredict({
        aiOn: AI_PREDICTION_ON,
        period, lang, tone,
        rawJson: { bundle: rawBundle, system, period, start, end, sign, topic, mode: isPersonal ? 'personal' : 'generic' },
        model: DEFAULT_MODEL
      });
      const finalText  = pred.ok ? pred.text : safeStringify(prov.data);
      const finalModel = pred.ok ? pred.model : (pred.text ? pred.model : DEFAULT_MODEL);
console.log('finalText'+finalText);
console.log('finalModel'+finalModel);
      if (isPersonal) {
        const row = await saveUserPrediction({
          profile_id: profileId,
          raw_event_id: personal_raw_id,
          system, period, start, end, topic, lang, tone,
          model: finalModel, text: finalText, usage: pred.usage,
          rawSnapshot: prov.data
        });
        results[topic] = { id: row.id, text: finalText, model: finalModel, scope: 'personal' };
      } else {
        const headerId = headerIdsByTopic[topic];
        if (!headerId) {
          console.error('[GENERIC] missing headerId for topic', topic);
          return res.status(500).json({ error: `internal: missing header id for ${topic}` });
        }
        const row = await saveGenericPrediction({
          headerId,
          sign_id,
          system,
          period, start, end, topic, lang, tone,
          model: finalModel, text: finalText, usage: pred.usage,
          rawSnapshot: prov.data
        });
        results[topic] = { id: row.id, text: finalText, model: finalModel, scope: 'generic' };
      }
    }

    // 4) Response
    const payload = {
      audience, system, sign, sign_id, period, start, end, topics,
      provider: prov.provider, results,
      ...(isPersonal ? { raw_event_id: personal_raw_id } : {})
    };
    return res.json(payload);
  } catch (e) {
    console.error('horoscope/get error', e);
    return res.status(500).json({ error: e.message || 'failed' });
  }
});


/* ---------- tiny debug endpoints ---------- */
router.get('/_diag/fingerprint', (_req, res) => {
  res.json({ ok: true, where: 'horoscope.route.js', version: ROUTER_VERSION, file: import.meta?.url || 'unknown' });
});

// Inspect last personal raw rows by profileId (helps confirm inserts)
router.get('/_diag/last-raw', async (req, res) => {
  try {
    const profileId = req.query.profileId;
    if (!profileId) return res.status(400).json({ ok:false, error:'profileId required' });
    const r = await query(
      `SELECT id, profile_id, system, calc_type, context_ts, endpoint, lang, request_hash, updated_at
         FROM astro_raw_event
        WHERE profile_id = $1
        ORDER BY updated_at DESC
        LIMIT 10`,
      [profileId]
    );
    res.json({ ok:true, rows: r.rows, count: r.rowCount });
  } catch (e) {
    res.status(500).json({ ok:false, error: e.message });
  }
});

export default router;
