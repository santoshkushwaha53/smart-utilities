// utils/prompt.js
import { query } from '../src/db.js';

/** Try DB prompt override; else return null. */
async function fetchDbPrompt({ purpose, period, lang, tone, isSystem }) {
  const { rows } = await query(
    `SELECT template FROM public.llm_prompt_template
      WHERE purpose=$1 AND period=$2 AND lang=$3 AND tone=$4 AND is_system=$5 AND is_active
      ORDER BY updated_at DESC
      LIMIT 1`,
    [purpose, period, lang, tone, isSystem]
  );
  return rows?.[0]?.template || null;
}

/** Default (code) prompts – safe, deterministic schema */
function defaultSystem({ period, lang, tone }) {
  return [
    `You are an expert astrologer.`,
    `Return STRICT JSON that matches the schema.`,
    `Style: ${tone}. Audience: generic. Language: ${lang}. Period: ${period}.`,
    `Include 8 categories (general,love,relationships,career,money,health,wellness,luck).`,
    `Each category must have: score_percent (0-100 int), summary (2-3 sentences), tips (2 items),`,
    `do (3 items), dont (3 items), lucky_color (simple term), lucky_number (1 digit).`,
    `Also include: planet_status[] with {body,sign,degree,retrograde,note},`,
    `and planet_movements with since_yesterday[] and into_tomorrow[].`,
    `Avoid medical/financial prescriptions; keep guidance general and uplifting.`
  ].join(' ');
}

function defaultUser({ period, lang, tone, sign, system, window, planetStatus, movements }) {
  return JSON.stringify({
    sign,
    system,
    period,
    window,
    planet_status: planetStatus,         // array you computed from rawJson
    planet_movements: movements,         // { since_yesterday:[], into_tomorrow:[] }
    categories: ['general','love','relationships','career','money','health','wellness','luck'],
    requirements: {
      each_category: {
        score_percent: '0-100 integer',
        summary: '2-3 sentences',
        tips: '2 items',
        do: '3 items',
        dont: '3 items',
        lucky_color: 'simple color word',
        lucky_number: 'digit 1-9'
      }
    }
  });
}

/** Build final messages (DB overrides if present; fallback to defaults). */
export async function buildMessages(opts) {
  const { period, lang, tone } = opts;
  const systemDb = await fetchDbPrompt({ purpose:'horoscope_prediction', period, lang, tone, isSystem:true });
  const userDb   = await fetchDbPrompt({ purpose:'horoscope_prediction', period, lang, tone, isSystem:false });

  const system = systemDb ?? defaultSystem(opts);
  const user   = userDb   ?? defaultUser(opts);

  return { system, user };
}
