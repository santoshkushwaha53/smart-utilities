// routes/ai.batch.route.js
import express from "express";
import OpenAI from "openai";
import pool from "../src/db.js";
import { buildLLMInputFromText } from "../utils/horoscope-prep.js";

console.log("[ai.batch.route] loaded");

const router = express.Router();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ---- explicit schema config (no guessing) -------------------------------
const SRC_TABLE  = "horoscope_generic";
const DST_TABLE  = "astro_prediction";
const SRC_ID_COL = "id";             // from horoscope_generic
const DST_FK_COL = "raw_event_id";   // from astro_prediction

// ---- helpers -------------------------------------------------------------

/** Upsert into destination by foreign key column (update-then-insert). */
async function upsertPredictionByFk(client, payload) {
  const { srcId, text, period, lang, modelName } = payload;

  // 1) UPDATE existing prediction for this source id
  const upd = await client.query(
    `UPDATE public.${DST_TABLE}
        SET text = $2, period = $3, lang = $4,
            model_provider = 'openai', model_name = $5, updated_at = now()
      WHERE ${DST_FK_COL} = $1`,
    [srcId, text, period, lang, modelName]
  );
  if (upd.rowCount > 0) return "updated";

  // 2) INSERT new prediction
  await client.query(
    `INSERT INTO public.${DST_TABLE}
      (${DST_FK_COL}, text, period, lang, model_provider, model_name, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'openai', $5, now(), now())`,
    [srcId, text, period, lang, modelName]
  );
  return "inserted";
}

// ---- endpoints -----------------------------------------------------------

// sanity ping
router.get("/ping", (_req, res) => res.json({ ok: true, where: "ai.batch.route" }));

// diagnostics: env + columns (pure JSON)
router.get("/_diag", async (_req, res) => {
  try {
    const q = `SELECT table_name, column_name
                 FROM information_schema.columns
                WHERE table_schema='public'
                  AND table_name IN ($1,$2)
                ORDER BY table_name, ordinal_position`;
    const { rows } = await pool.query(q, [SRC_TABLE, DST_TABLE]);
    const tables = rows.reduce((acc, r) => {
      acc[r.table_name] = acc[r.table_name] || [];
      acc[r.table_name].push(r.column_name);
      return acc;
    }, {});
    res.json({
      ok: true,
      openaiKeyPresent: Boolean(process.env.OPENAI_API_KEY),
      tables,
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
});

// main: process pending rows (with ?test=1 bypass)
router.post("/predict/pending", async (req, res, next) => {
  console.log("-> /api/ai/predict/pending", req.body);
console.log("[PENDING_HANDLER] v2 hit", { test: req.query.test, body: req.body });
  // 🔴 BYPASS: no DB/LLM, for quick JSON sanity
  if (String(req.query.test || "") === "1") {
    return res.json({
      ok: true,
      processed: 0,
      message: "Bypass OK",
      echo: req.body,
    });
  }

  const {
    limit    = 10,
    audience = "generic",
    period   = "daily",
    lang     = "en",
  } = req.body || {};

  const client  = await pool.connect();
  const started = Date.now();

  try {
    await client.query("BEGIN");

    // Lock a batch of source rows that are not yet predicted
    const { rows: pendings } = await client.query(
      `
      SELECT ${SRC_ID_COL} AS src_id, text
        FROM public.${SRC_TABLE}
       WHERE is_ai_predicted = 'N'
       ORDER BY created_at
       LIMIT $1
       FOR UPDATE SKIP LOCKED
      `,
      [limit]
    );

    if (pendings.length === 0) {
      await client.query("ROLLBACK");
      return res.json({ ok: true, processed: 0, message: "No pending rows." });
    }

    let processed = 0;
    const results = [];

    for (const row of pendings) {
      const { src_id, text } = row;
      try {
        // normalize `text` to string
        const textStr = typeof text === "string" ? text : JSON.stringify(text);

        // build LLM prompt context from your JSON
        const { system, instruction, context } = buildLLMInputFromText(textStr, {
          audience,
          period,
          lang,
        });

        // LLM call
        const r = await openai.chat.completions.create({
          model: process.env.HORO_MODEL || "gpt-4o-mini",
          temperature: 0.6,
          messages: [
            { role: "system", content: system },
            { role: "user", content: instruction },
            { role: "user", content: JSON.stringify(context) },
          ],
          response_format: { type: "json_object" },
        });

        const predictionText =
          r.choices?.[0]?.message?.content?.trim() || "{}";

        // write into astro_prediction using raw_event_id = src_id
        const action = await upsertPredictionByFk(client, {
          srcId: src_id,
          text: predictionText,
          period,
          lang,
          modelName: process.env.HORO_MODEL || "gpt-4o-mini",
        });

        // mark source row as predicted
        await client.query(
          `UPDATE public.${SRC_TABLE}
              SET is_ai_predicted = 'Y', updated_at = now()
            WHERE ${SRC_ID_COL} = $1`,
          [src_id]
        );

        processed++;
        results.push({ id: src_id, action, status: "ok" });
      } catch (e) {
        // don’t flip the flag on failure
        results.push({
          id: src_id,
          status: "error",
          error: String(e?.message || e),
        });
      }
    }

    await client.query("COMMIT");
    res.json({ ok: true, processed, took_ms: Date.now() - started, results });
  } catch (e) {
    await client.query("ROLLBACK");
    next(e);
  } finally {
    client.release();
  }
});

// router-level JSON error handler (keep LAST)
router.use((err, _req, res, _next) => {
  console.error("[AI ROUTER ERROR]", err);
  res.status(500).json({ ok: false, error: String(err?.message || err) });
});
// Log EVERYTHING that comes through this router
router.use((req, _res, next) => {
  console.log('[AI ROUTER]', req.method, req.originalUrl);
  next();
});

export default router;
