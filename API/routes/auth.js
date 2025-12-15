// routes/auth.js
import { Router } from 'express';
import { query } from '../src/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import CryptoJS from 'crypto-js';

const AUTH_SECRET = process.env.AUTH_SECRET || 'CHANGE_THIS_TO_A_LONG_RANDOM_SECRET';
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

const loginBasicSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});
const adoptOAuthSchema = z.object({
  jwt: z.string().min(20),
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

/** 🔐 Decrypts AES password when prefixed with "enc:", otherwise returns as-is */
function decryptPasswordIfNeeded(value) {
  if (!value || typeof value !== 'string') return value;

  if (!value.startsWith('enc:')) {
    // old clients / plain text
    return value;
  }

  const cipherText = value.substring(4); // remove "enc:"
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, AUTH_SECRET);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    return decrypted || '';
  } catch (e) {
    console.error('Password decrypt failed:', e);
    return '';
  }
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

    // 🔐 decrypt if needed (in case UI sends enc:...)
    const plainPassword = decryptPasswordIfNeeded(body.password);
    if (!plainPassword) {
      await bcrypt.compare('dummy', SAFE_DUMMY_HASH);
      return res.status(400).json({ ok: false, error: 'Invalid password' });
    }

    const password_hash = await bcrypt.hash(plainPassword, 10);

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

    const plainPassword = decryptPasswordIfNeeded(body.password);

    // Optional debug (uncomment if needed)
    // console.log('RAW /login pw:', body.password);
    // console.log('DECRYPTED /login pw:', plainPassword);

    if (!plainPassword) {
      await bcrypt.compare('dummy', SAFE_DUMMY_HASH);
      return res.status(401).json({ ok: false, error: 'Invalid credentials' });
    }

    if (!user) {
      await bcrypt.compare(plainPassword, SAFE_DUMMY_HASH);
      return res.status(401).json({ ok: false, error: 'Invalid credentials' });
    }

    const ok = await bcrypt.compare(plainPassword, user.password_hash || '');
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
router.post('/login-basic', async (req, res) => {
  try {
    const parsed = loginBasicSchema.parse(req.body);
    const email = parsed.email.trim().toLowerCase();

    // 🔐 decrypt if needed (enc:...) coming from UI
    const password = decryptPasswordIfNeeded(parsed.password);

    // Optional debug (uncomment if needed)
    // console.log('RAW /login-basic pw:', parsed.password);
    // console.log('DECRYPTED /login-basic pw:', password);

    if (!password) {
      // can't decrypt -> treat as invalid login
      await bcrypt.compare('dummy', SAFE_DUMMY_HASH);
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }

    const { rows } = await query(
      `SELECT id,
              email,
              password_hash,
              COALESCE(active, TRUE) AS active,
              COALESCE(failed_logins, 0) AS failed_logins,
              COALESCE(is_block, 0)      AS is_block,
              role_id,
              email_verified
         FROM app_userlogin
        WHERE email = $1`,
      [email]
    );

    if (!rows?.length) {
      await bcrypt.compare(password, SAFE_DUMMY_HASH); // timing
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }

    const u = rows[0];

    // 🔹 Blocked user check
    if (u.is_block && Number(u.is_block) !== 0) {
      return res
        .status(403)
        .json({ ok: false, error: 'Account is blocked. Please contact support.' });
    }

    if (!u.active) {
      return res.status(403).json({ ok: false, error: 'Account is disabled' });
    }

    const ok = await bcrypt.compare(password, u.password_hash || '');
    if (!ok) {
      await query(
        `UPDATE app_userlogin
            SET failed_logins = COALESCE(failed_logins, 0) + 1
          WHERE id = $1`,
        [u.id]
      );
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }

    // success -> reset failures, update login_status
    await query(
      `UPDATE app_userlogin
          SET failed_logins = 0,
              login_status  = $1::login_status,
              last_login    = NOW(),
              active        = COALESCE(active, TRUE)
        WHERE id = $2`,
      ['logged_in', u.id]
    );

    const token = signJwt({
      sub: u.id,
      email: u.email,
      role: u.role_id || 'user'
    });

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
      user: {
        id: u.id,
        email: u.email,
        role: u.role_id || 'user',
      email_verified: u.email_verified,
      },
      profile: prof.rows[0] ?? null,
    });
  } catch (err) {
    if (err?.issues) {
      return res
        .status(400)
        .json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('login-basic error', err);
    return res.status(500).json({
      ok: false,
      error: 'Internal server error',
      hint: err?.message ?? String(err),
    });
  }
});

router.get('/role-access/:roleId', async (req, res) => {
  try {
    const roleId = String(req.params.roleId).trim();

    const { rows } = await query(
      `SELECT role_id,
              page_name,
              control_name,
              can_view,
              can_add,
              can_edit,
              can_delete
         FROM app_usercontrol_access
        WHERE role_id = $1
        ORDER BY page_name, control_name`,
      [roleId]
    );

    return res.json({
      ok: true,
      role: roleId,
      count: rows.length,
      access: rows,
    });
  } catch (err) {
    console.error('role-access error', err);
    return res
      .status(500)
      .json({ ok: false, error: 'Internal server error', hint: err?.message ?? String(err) });
  }
});

const accessCheckSchema = z.object({
  role: z.string().min(1),
  page: z.string().min(1),
  control: z.string().min(1),
});

router.get('/access-check', async (req, res) => {
  try {
    const parsed = accessCheckSchema.parse({
      role: req.query.role,
      page: req.query.page,
      control: req.query.control,
    });

    const { rows } = await query(
      `SELECT can_view,
              can_add,
              can_edit,
              can_delete
         FROM app_usercontrol_access
        WHERE role_id = $1
          AND page_name = $2
          AND control_name = $3
        LIMIT 1`,
      [parsed.role, parsed.page, parsed.control]
    );

    const row = rows[0];

    const perms = row
      ? {
          can_view: row.can_view,
          can_add: row.can_add,
          can_edit: row.can_edit,
          can_delete: row.can_delete,
        }
      : {
          can_view: false,
          can_add: false,
          can_edit: false,
          can_delete: false,
        };

    return res.json({
      ok: true,
      role: parsed.role,
      page: parsed.page,
      control: parsed.control,
      perms,
      source: row ? 'db' : 'default-none',
    });
  } catch (err) {
    if (err?.issues) {
      return res
        .status(400)
        .json({ ok: false, error: 'Invalid query params', details: err.issues });
    }
    console.error('access-check error', err);
    return res
      .status(500)
      .json({ ok: false, error: 'Internal server error', hint: err?.message ?? String(err) });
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
/* ============ Social OAuth Adopt (Facebook / Google) ============ */
/**
 * Behavior:
 *  - Social email is already verified
 *  - If email not exist -> INSERT
 *  - If exist -> VALIDATE & LOGIN
 *  - Track login source via login_provider
 */
router.post('/oauth/adopt', async (req, res) => {
  try {
    const { jwt: socialJwt } = adoptOAuthSchema.parse(req.body);

    // 🔐 Verify server-issued JWT (from facebook/google callback)
    const claims = jwt.verify(socialJwt, ensureJwtSecret());

    const email = String(claims?.email || '').trim().toLowerCase();
    const provider = String(claims?.provider || 'social').toLowerCase(); // facebook | google

    if (!email) {
      return res.status(400).json({
        ok: false,
        error: 'Social login did not return an email address',
      });
    }

    // split name (safe)
    const fullName = String(claims?.name || '').trim();
    const firstName = fullName ? fullName.split(' ')[0] : null;
    const lastName =
      fullName && fullName.includes(' ')
        ? fullName.split(' ').slice(1).join(' ')
        : null;

    /* -----------------------------------------------------------
     * 1️⃣ UPSERT INTO app_userlogin
     * --------------------------------------------------------- */
    const loginRes = await query(
      `
      INSERT INTO app_userlogin (
        email,
        password_hash,
        active,
        failed_logins,
        is_block,
        role_id,
        email_verified,
        login_provider,
        login_status,
        last_login
      )
      VALUES (
        $1,
        NULL,
        TRUE,
        0,
        0,
        'user',
        TRUE,
        $2,
        'logged_in',
        NOW()
      )
      ON CONFLICT (email)
      DO UPDATE SET
        last_login     = NOW(),
        login_status   = 'logged_in',
        failed_logins  = 0,
        login_provider = EXCLUDED.login_provider
      RETURNING
        id,
        email,
        role_id,
        active,
        is_block,
        email_verified,
        login_provider
      `,
      [email, provider]
    );

    const u = loginRes.rows[0];

    // 🔒 Validate account
    if (!u.active) {
      return res.status(403).json({ ok: false, error: 'Account is disabled' });
    }
    if (u.is_block && Number(u.is_block) !== 0) {
      return res.status(403).json({ ok: false, error: 'Account is blocked' });
    }

    /* -----------------------------------------------------------
     * 2️⃣ Ensure app_user profile exists
     * --------------------------------------------------------- */
    await query(
      `
      INSERT INTO app_user (email, first_name, last_name)
      VALUES ($1, $2, $3)
      ON CONFLICT (email) DO NOTHING
      `,
      [email, firstName, lastName]
    );

    const prof = await query(
      `
      SELECT id, email, first_name, last_name,
             date_of_birth AS birth,
             gender, relationship, zodiac_sign,
             country, birth_place AS city
        FROM app_user
       WHERE email = $1
       LIMIT 1
      `,
      [email]
    );

    /* -----------------------------------------------------------
     * 3️⃣ Issue normal app JWT
     * --------------------------------------------------------- */
    const token = signJwt({
      sub: u.id,
      email: u.email,
      role: u.role_id || 'user',
      provider: u.login_provider,
    });

    return res.json({
      ok: true,
      token,
      user: {
        id: u.id,
        email: u.email,
        role: u.role_id || 'user',
        email_verified: true,
        login_provider: u.login_provider,
      },
      profile: prof.rows[0] ?? null,
    });
  } catch (err) {
    if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
      return res.status(401).json({ ok: false, error: 'Invalid social token' });
    }
    if (err?.issues) {
      return res.status(400).json({ ok: false, error: 'Invalid payload', details: err.issues });
    }
    console.error('oauth/adopt error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

export default router;
