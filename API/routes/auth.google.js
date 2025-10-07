import express from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { query } from '../src/db.js';

const router = express.Router();
const googleSchema = z.object({ credential: z.string().min(20, 'Missing Google ID token') });

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim();
if (!GOOGLE_CLIENT_ID) console.warn('WARNING: GOOGLE_CLIENT_ID is missing');
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

function ensureJwtSecret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET not set');
  return s;
}

router.post('/google', async (req, res) => {
  const err = new Error();
  try {
    err.step = 'parse';
    const { credential } = googleSchema.parse(req.body);
 console.log('[GOOGLE] body keys:', Object.keys(req.body));
    console.log('[GOOGLE] decoded header claims (UNVERIFIED):', decoded);
    err.step = 'verifyIdToken';
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });

    err.step = 'getPayload';
    const payload = ticket.getPayload();
   
    if (!payload) throw new Error('ticket payload empty');

    const { email, email_verified, name, picture, sub, aud, iss } = payload;
    if (aud !== GOOGLE_CLIENT_ID) throw new Error(`audience mismatch: ${aud}`);
    if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
      throw new Error(`invalid issuer: ${iss}`);
    }
    if (!email) throw new Error('no email in Google account');

    const normalizedEmail = email.trim().toLowerCase();

    err.step = 'db:select';
    const sel = await query(
      `SELECT id, email, name, picture FROM app_userlogin WHERE lower(email)=lower($1)`,
      [normalizedEmail]
    );

    let userId = sel.rows?.[0]?.id;

    if (!userId) {
      err.step = 'db:insert-user';
      const ins = await query(
        `INSERT INTO app_userlogin (email, name, picture)
         VALUES ($1,$2,$3)
         ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, picture=EXCLUDED.picture
         RETURNING id`,
        [normalizedEmail, name || null, picture || null]
      );
      userId = ins.rows[0].id;

      err.step = 'db:insert-identity';
      await query(
        `INSERT INTO app_user_identity (user_id, provider, provider_id)
         VALUES ($1,'google',$2)
         ON CONFLICT (provider, provider_id) DO NOTHING`,
        [userId, sub]
      );
    } else {
      err.step = 'db:update-user';
      await query(
        `UPDATE app_userlogin SET name=$2, picture=$3 WHERE id=$1`,
        [userId, name || null, picture || null]
      );
    }

    err.step = 'jwt:sign';
    const appJwt = jwt.sign(
      {
        sub: userId,
        email: normalizedEmail,
        name: name || null,
        picture: picture || null,
        providers: ['google'],
        email_verified: !!email_verified,
      },
      ensureJwtSecret(),
      { expiresIn: '7d' }
    );

    return res.json({
      ok: true,
      token: appJwt,
      user: { id: userId, email: normalizedEmail, name: name || null, picture: picture || null },
    });
  } catch (err) {
  const msg = err?.message || String(err);
  console.error('google auth error:', msg, err?.stack);

  // Show details in dev only
  if (process.env.NODE_ENV !== 'production') {
    return res.status(500).json({ ok: false, error: 'Internal server error', dev: msg });
  }
  return res.status(500).json({ ok: false, error: 'Internal server error' });
}
});

export default router;
