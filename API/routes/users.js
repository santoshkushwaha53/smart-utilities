// routes/users.js
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../src/db.js';

const router = Router();

// Simple ping
router.get('/ping', (_req, res) => {
  res.json({ ok: true, scope: 'user' });
});

/**
 * Schema for profile upsert (NO password)
 * Accepts:
 *  - date_of_birth: YYYY-MM-DD or full datetime (no timezone)
 *  - country, birth_place
 */
const userDetailsSchema = z.object({
  email: z.string().email(),
  first_name: z.string().min(1),
  last_name: z.string().optional().nullable(),

  // keep your existing rule
  date_of_birth: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?)?$/,
      'Use YYYY-MM-DD or YYYY-MM-DD HH:MM[:SS[.mmm]]'
    )
    .optional()
    .nullable(),

  gender: z.string().optional().nullable(),
  relationship: z.string().optional().nullable(),
  zodiac_sign: z.string().optional().nullable(),

  country: z.string().min(2).max(64).optional().nullable(),
  birth_place: z.string().min(1).max(128).optional().nullable(),

  // ✅ NEW: birth_profile fields
  birth_time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM or HH:MM:SS')
    .optional()
    .nullable(),

  // if client might send them as strings, use z.coerce.number()
  latitude: z.coerce.number().optional().nullable(),
  longitude: z.coerce.number().optional().nullable(),
  timezone: z.coerce.number().optional().nullable(), // e.g. 5.5
  system: z.enum(['western', 'vedic']).optional().nullable(),
});


/** Normalize DoB so PG can cast to TIMESTAMP (no TZ) */
function normalizeDob(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; // date only -> midnight
  return s; // full datetime (space or 'T'), no timezone
}

/**
 * POST /api/user/details
 * Upsert user info (insert if not exists by email, else update).
 */
router.post('/details', async (req, res) => {
  try {
    const body = userDetailsSchema.parse(req.body);

    const email = body.email.trim().toLowerCase();
    const first = body.first_name.trim();
    const last = body.last_name?.trim() || null;

    // app_user dob (your existing logic)
    const dobTs = normalizeDob(body.date_of_birth ?? null); // string or null (timestamp-like)
    const dobDateOnly = dobTs ? dobTs.slice(0, 10) : null;  // for birth_profile.birth_date (DATE)

    const gender = body.gender ?? null;
    const relationship = body.relationship ?? null;
    const zodiac = body.zodiac_sign ?? null;

    const country = body.country?.trim() || null;
    const birthPlace = body.birth_place?.trim() || null;

    // ✅ NEW (optional fields for birth_profile)
    // expected input examples:
    // birth_time: "10:30" OR "10:30:00"
    // latitude: 19.0760
    // longitude: 72.8777
    // timezone: 5.5 (hours offset) OR 330 (minutes) -> you decide; table is numeric.
    const birthTime = body.birth_time ? String(body.birth_time).trim() : null;
    const latitude = body.latitude ?? null;
    const longitude = body.longitude ?? null;
    const tz = body.timezone ?? null;
    const system = body.system ? String(body.system).trim() : 'western';

    // Check existence for nicer response code
    const { rows: pre } = await query(`SELECT id FROM app_user WHERE email = $1`, [email]);
    const existed = pre?.length > 0;

    // Preferred path: DB function expects TIMESTAMP (without time zone)
    const sqlTimestamp = `
      SELECT fn_upsert_app_user_info(
        $1::citext,    -- email
        $2::text,      -- first_name
        $3::text,      -- last_name
        $4::timestamp, -- date_of_birth (no tz)
        $5::text,      -- gender
        $6::text,      -- relationship
        $7::text       -- zodiac_sign
      ) AS id
    `;
    const paramsTs = [email, first, last, dobTs, gender, relationship, zodiac];

    // Legacy fallback: function expects DATE
    const sqlDate = `
      SELECT fn_upsert_app_user_info(
        $1::citext,
        $2::text,
        $3::text,
        $4::date,
        $5::text,
        $6::text,
        $7::text
      ) AS id
    `;
    const paramsDate = [
      email,
      first,
      last,
      dobDateOnly,
      gender,
      relationship,
      zodiac,
    ];

    let userId;
    try {
      const { rows } = await query(sqlTimestamp, paramsTs);
      userId = rows?.[0]?.id;
    } catch {
      const { rows } = await query(sqlDate, paramsDate);
      userId = rows?.[0]?.id;
    }

    // If SP doesn’t take country/birth_place yet, patch row here.
    if (country !== null || birthPlace !== null) {
      await query(
        `
        UPDATE app_user
           SET country     = COALESCE($2, country),
               birth_place = COALESCE($3, birth_place),
               updated_at  = now()
         WHERE email = $1
        `,
        [email, country, birthPlace]
      );
    }

    // ✅ NEW: upsert birth_profile as well (by email)
    // userId must be BIGINT for birth_profile.user_id. If your app_user.id is UUID,
    // then pass null here and rely on email only.
    let birthProfileId = null;

    try {
      const userIdBigint =
        typeof userId === 'number' ? userId :
        (typeof userId === 'string' && /^\d+$/.test(userId) ? Number(userId) : null);

      const { rows: bp } = await query(
        `
        SELECT public.fn_upsert_birth_profile(
          $1::text,     -- email
          $2::bigint,   -- user_id (nullable)
          $3::date,     -- birth_date
          $4::time,     -- birth_time
          $5::numeric,  -- latitude
          $6::numeric,  -- longitude
          $7::numeric,  -- timezone
          $8::text      -- system
        ) AS profile_id
        `,
        [
          email,
          userIdBigint,
          dobDateOnly,
          birthTime,      // null ok
          latitude,       // null ok
          longitude,      // null ok
          tz,             // null ok
          system || 'western'
        ]
      );

      birthProfileId = bp?.[0]?.profile_id ?? null;
    } catch (e) {
      console.warn('birth_profile upsert skipped:', e?.message || e);
      // do not break old flow; keep success response for app_user
    }

    return res.status(existed ? 200 : 201).json({
      ok: true,
      id: userId,
      birth_profile_id: birthProfileId,   // ✅ NEW
      action: existed ? 'update' : 'insert',
    });
  } catch (err) {
    if (err?.issues) {
      return res.status(400).json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('user/details error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});


/**
 * GET /api/user/details?email=...
 */
router.get('/details', async (req, res) => {
  try {
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ ok: false, error: 'email is required' });

    const { rows } = await query(
      `
      SELECT id, email, first_name, last_name,
             date_of_birth, gender, relationship, zodiac_sign,
             country, birth_place, created_at, updated_at, last_login_at
        FROM app_user
       WHERE email = $1
      `,
      [email]
    );

    if (rows.length === 0) return res.status(404).json({ ok: false, error: 'Not found' });

    return res.json({ ok: true, user: rows[0] });
  } catch (err) {
    console.error('user/details GET error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

export default router;
