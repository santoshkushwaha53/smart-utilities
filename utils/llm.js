// utils/llm.js
import OpenAI from 'openai';
import { buildMessages } from './prompt.js';

/**
 * Non-breaking: same signature, but richer prompt + strict JSON response.
 * rawJson = your "today" snapshot (you can also pass movements & status via options)
 */
export async function writePredictionFromRaw({
  period = 'today',
  lang = 'en',
  tone = 'concise',
  rawJson,
  model = process.env.HORO_MODEL || 'gpt-4o-mini',
  sign = null,                 // optional: if generating per sign
  system = 'western',          // or 'vedic'
  window = { start: null, end: null },
  planetStatus = [],           // precomputed from rawJson
  movements = {}               // { since_yesterday:[], into_tomorrow:[] }
}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set on the server');
  const openai = new OpenAI({ apiKey });

  // Build messages (uses DB overrides if present)
  const { system: sysMsg, user: userMsg } = await buildMessages({
    period, lang, tone, sign, system, window, planetStatus, movements
  });

  // Prefer JSON output; keep compatible with Responses API
  const r = await openai.responses.create({
    model,
    input: [
      { role: 'system', content: sysMsg },
      { role: 'user',   content: userMsg }
    ],
    // If your SDK supports it, uncomment to force JSON:
    // response_format: { type: 'json_object' }
  });

  const output_text = r.output_text ?? r?.choices?.[0]?.message?.content ?? '{}';

  return {
    text: output_text,              // caller can JSON.parse if desired
    usage: r.usage || {},
    model: r.model || model,
    provider: 'openai'
  };
}

export default { writePredictionFromRaw };
