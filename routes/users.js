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

  // Allowed examples:
  //  - 2025-02-03
  //  - 2025-02-03 01:01
  //  - 2025-02-03 01:01:00
  //  - 2025-02-03T01:01:00.000
  // Note: Z/offset (+05:30) are NOT allowed (we store without timezone).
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
    const dob = normalizeDob(body.date_of_birth ?? null); // string or null
    const gender = body.gender ?? null;
    const relationship = body.relationship ?? null;
    const zodiac = body.zodiac_sign ?? null;

    const country = body.country?.trim() || null;
    const birthPlace = body.birth_place?.trim() || null;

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
    const paramsTs = [email, first, last, dob, gender, relationship, zodiac];

    // Legacy fallback: function expects DATE
    const sqlDate = `
      SELECT fn_upsert_app_user_info(
        $1::citext,
        $2::text,
        $3::text,
        $4::date,      -- legacy
        $5::text,
        $6::text,
        $7::text
      ) AS id
    `;
    const paramsDate = [
      email,
      first,
      last,
      dob ? dob.slice(0, 10) : null, // keep date part if datetime given
      gender,
      relationship,
      zodiac,
    ];

    let id;
    try {
      const { rows } = await query(sqlTimestamp, paramsTs);
      id = rows?.[0]?.id;
    } catch {
      const { rows } = await query(sqlDate, paramsDate);
      id = rows?.[0]?.id;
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

    return res.status(existed ? 200 : 201).json({
      ok: true,
      id,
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
