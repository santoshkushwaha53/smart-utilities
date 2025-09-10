// routes/auth.js
import { Router } from 'express';
import { query } from '../src/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

const router = Router();

/* ============ Schemas ============ */
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  first_name: z.string().min(1),
  last_name: z.string().optional().nullable(),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
    .optional()
    .nullable(),
  gender: z.enum(['male', 'female', 'non-binary', 'other']).optional().nullable(),
  relationship: z
    .enum(['single', 'married', 'engaged', 'soulmate', 'difficult'])
    .optional()
    .nullable(),
  zodiac_sign: z.string().optional().nullable(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const registerLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

/** timing-safe dummy hash for missing users */
const SAFE_DUMMY_HASH =
  '$2a$10$R7Q8i1Tq5x8w0B7m6kqvmeG2Oci8t7kJ8b1c1JcYg7Ue3Hk5iP8Mi'; // "dummy"

function ensureJwtSecret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('Server misconfigured: JWT_SECRET missing');
  return s.trim();
}

function signJwt(payload) {
  return jwt.sign(payload, ensureJwtSecret(), { expiresIn: '7d' });
}

/* ============ Health ============ */
router.get('/ping', (_req, res) => {
  res.json({ ok: true, scope: 'auth' });
});

/* ============ Full register -> app_user via fn_insert_app_user ============ */
/** NOTE: Your route name had a typo (user_deatils). Keeping it to avoid breaking clients. */
router.post('/user_deatils', async (req, res) => {
  try {
    const body = registerSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const password_hash = await bcrypt.hash(body.password, 10);

    const sql = `
      SELECT fn_insert_app_user(
        $1, $2, $3, $4, $5::date, $6, $7, $8
      ) AS id
    `;
    const params = [
      email,
      password_hash,
      body.first_name,
      body.last_name ?? null,
      body.date_of_birth ?? null,
      body.gender ?? null,
      body.relationship ?? null,
      body.zodiac_sign ?? null,
    ];

    const { rows } = await query(sql, params);
    const id = rows?.[0]?.id;

    const token = signJwt({ sub: id, email });

    return res.status(201).json({ ok: true, id, token });
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({ ok: false, error: 'Email already exists' });
    }
    if (err?.issues) {
      return res.status(400).json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('register error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

/* ============ Login against app_user ============ */
router.post('/login', async (req, res) => {
  try {
    const body = loginSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();

    const { rows } = await query(
      `SELECT id, email, password_hash, first_name, last_name
         FROM app_user
        WHERE email = $1`,
      [email]
    );
    const user = rows?.[0];

    if (!user) {
      await bcrypt.compare(body.password, SAFE_DUMMY_HASH);
      return res.status(401).json({ ok: false, error: 'Invalid credentials' });
    }

    const ok = await bcrypt.compare(body.password, user.password_hash || '');
    if (!ok) return res.status(401).json({ ok: false, error: 'Invalid credentials' });

    const token = signJwt({ sub: user.id, email: user.email });

    return res.json({
      ok: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
      },
    });
  } catch (err) {
    if (err?.issues) {
      return res.status(400).json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('login error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

/* ============ Minimal register OR login against app_userlogin ============ */
/**
 * Behavior:
 *  - if email exists with password_hash -> LOGIN (verify)
 *  - if email exists without password_hash (social-only) -> 409 tell to use social login
 *  - if email not exist -> REGISTER via your SP fn_insert_app_userlogin
 * Returns JWT on success for convenience.
 */
router.post('/register-login', async (req, res) => {
  try {
    const { email, password } = registerLoginSchema.parse(req.body);
    const normalized = email.trim().toLowerCase();

    // check if user exists
    const existing = await query(
      `SELECT id, email, password_hash, name, picture
         FROM app_userlogin
        WHERE lower(email)=lower($1)`,
      [normalized]
    );

    if (existing.rows[0]) {
      const u = existing.rows[0];

      // existing with password -> LOGIN
      if (u.password_hash) {
        const ok = await bcrypt.compare(password, u.password_hash || '');
        if (!ok) return res.status(401).json({ ok: false, error: 'Invalid credentials' });

        const token = signJwt({
          sub: u.id,
          email: u.email,
          name: u.name || null,
          picture: u.picture || null,
          providers: ['password'],
          needs_email: false,
        });

        return res.status(200).json({ ok: true, id: u.id, jwt: token });
      }

      // social-only account
      return res.status(409).json({
        ok: false,
        error: 'Email linked to social login',
        hint: 'Use Facebook/Google login or set a password in account settings.',
      });
    }

    // new user -> REGISTER
    const password_hash = await bcrypt.hash(password, 10);

    // use your SP
    const sql = `SELECT fn_insert_app_userlogin($1, $2) AS id`;
    const params = [normalized, password_hash];

    const ins = await query(sql, params);
    const newId = ins?.rows?.[0]?.id;

    // create a "password" identity (optional, but recommended if you add identities table)
    await query(
      `INSERT INTO app_user_identity (user_id, provider, provider_id)
       VALUES ($1,'password',$2)
       ON CONFLICT (provider, provider_id) DO NOTHING`,
      [newId, normalized]
    );

    const token = signJwt({
      sub: newId,
      email: normalized,
      providers: ['password'],
      needs_email: false,
    });

    return res.status(201).json({ ok: true, id: newId, jwt: token });
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({ ok: false, error: 'Email already exists' });
    }
    if (err?.issues) {
      return res.status(400).json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('register-login error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

/* ============ Login against app_userlogin (basic) ============ */
const loginBasicSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

router.post('/login-basic', async (req, res) => {
  try {
    const parsed = loginBasicSchema.parse(req.body);
    const email = parsed.email.trim().toLowerCase();
    const password = parsed.password;

    const { rows } = await query(
      `SELECT id, email, password_hash,
              COALESCE(active, TRUE) AS active,
              COALESCE(failed_logins, 0) AS failed_logins
         FROM app_userlogin
        WHERE email = $1`,
      [email]
    );

    if (!rows?.length) {
      await bcrypt.compare(password, SAFE_DUMMY_HASH); // timing
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }

    const u = rows[0];
    if (!u.active) {
      return res.status(403).json({ ok: false, error: 'Account is disabled' });
    }

    const ok = await bcrypt.compare(password, u.password_hash || '');
    if (!ok) {
      // wrong password -> increment failures (use the real column name)
      await query(
        `UPDATE app_userlogin
            SET failed_logins = COALESCE(failed_logins, 0) + 1
          WHERE id = $1`,
        [u.id]
      );
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }

    // success -> reset failures, set enum to a VALID label (lowercase)
    await query(
      `UPDATE app_userlogin
          SET failed_logins = 0,
              login_status  = $1::login_status,
              last_login    = NOW(),
              active        = COALESCE(active, TRUE)
        WHERE id = $2`,
      ['logged_in', u.id]   // <-- IMPORTANT: lowercase label that exists in your enum
    );

    const token = signJwt({ sub: u.id, email: u.email });

    // hydrate profile (optional)
    const prof = await query(
      `SELECT id, email, first_name, last_name,
              date_of_birth AS birth, gender, relationship, zodiac_sign,
              country, birth_place AS city
         FROM app_user
        WHERE email = $1`,
      [u.email]
    );

    return res.json({
      ok: true,
      token,
      user: { id: u.id, email: u.email },
      profile: prof.rows[0] ?? null,
    });
  } catch (err) {
    if (err?.issues) {
      return res.status(400).json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('login-basic error', err);
    return res.status(500).json({ ok: false, error: 'Internal server error', hint: err?.message ?? String(err) });
  }
});


/* ============ Debug helper ============ */
router.get('/who/:email', async (req, res) => {
  const { rows } = await query(
    `SELECT id, email, LENGTH(password_hash) AS len, active, no_of_failed_login
       FROM app_userlogin
      WHERE email = $1`,
    [req.params.email.toLowerCase()]
  );
  res.json(rows[0] ?? null);
});

export default router;
