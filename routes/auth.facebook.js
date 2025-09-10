// ✅ keep env early (harmless if already loaded in index.js)
import 'dotenv/config';

import express from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const router = express.Router();

/* ----------------------------------------
   Helpers (unchanged)
---------------------------------------- */
function fbAuthURL({ appId, redirectUri, state, scope = 'public_profile,email', v = 'v23.0' }) {
  const base = `https://www.facebook.com/${v}/dialog/oauth`;
  const q = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    response_type: 'code',
    scope,
  });
  return `${base}?${q.toString()}`;
}

async function exchangeCodeForToken({ appId, appSecret, redirectUri, code, v = 'v23.0' }) {
  const url = new URL(`https://graph.facebook.com/${v}/oauth/access_token`);
  url.searchParams.set('client_id', appId);
  url.searchParams.set('client_secret', appSecret);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('code', code);

  const resp = await fetch(url, { method: 'GET' });
  if (!resp.ok) throw new Error(`token http ${resp.status}`);
  return resp.json(); // { access_token, token_type, expires_in }
}

async function fetchFBProfile({ access_token, v = 'v23.0' }) {
  const url = new URL(`https://graph.facebook.com/${v}/me`);
  url.searchParams.set('fields', 'id,name,first_name,last_name,email,picture');
  url.searchParams.set('access_token', access_token);

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`profile http ${resp.status}`);
  return resp.json();
}

/* ----------------------------------------
   Routes
---------------------------------------- */

// Debug: see what env the server actually sees (no secrets)
router.get('/start/debug', (req, res) => {
  const appId = (process.env.FACEBOOK_APP_ID || '').trim();
  const redirectUri = (process.env.FACEBOOK_REDIRECT_URI || '').trim();
  return res.json({
    ok: true,
    appId_present: Boolean(appId),
    redirectUri,
  });
});

// Start: redirect user to Facebook consent
router.get('/start', (req, res) => {
  const appId = (process.env.FACEBOOK_APP_ID || '').trim();
  const redirectUri = (process.env.FACEBOOK_REDIRECT_URI || '').trim();

  if (!appId || !redirectUri) {
    return res.status(500).json({
      error: 'Server misconfigured',
      seen: { appId_present: Boolean(appId), redirectUri },
      missing: {
        FACEBOOK_APP_ID: !appId,
        FACEBOOK_REDIRECT_URI: !redirectUri,
      },
    });
  }

  const state = crypto.randomBytes(16).toString('hex'); // CSRF
  res.cookie('fb_oauth_state', state, { httpOnly: true, sameSite: 'lax' });

  const url = fbAuthURL({ appId, redirectUri, state });
  return res.redirect(url);
});

/**
 * Serve a tiny external script. Because it's loaded from the same origin,
 * CSP "script-src 'self'" allows it (no inline <script> needed).
 */
router.get('/bridge.js', (req, res) => {
  res.type('application/javascript').send(`
(function(){
  try {
    var b = document.body;
    var origin = (b && b.getAttribute('data-origin')) || window.location.origin;
    var raw = (b && b.getAttribute('data-payload')) || '%7B%7D';
    var payload = {};
    try { payload = JSON.parse(decodeURIComponent(raw)); } catch(e) {}

    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, origin);
    }
  } catch (e) {
    // ignore
  }
  setTimeout(function(){ try { window.close(); } catch(e){} }, 50);
})();
  `.trim());
});

// Callback: exchange code → token → profile → postMessage via external script
router.get('/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    const expected = req.cookies?.fb_oauth_state;
    if (!state || !expected || state !== expected) {
      return res.status(400).send('Invalid state');
    }

    const appId = (process.env.FACEBOOK_APP_ID || '').trim();
    const appSecret = (process.env.FACEBOOK_APP_SECRET || '').trim();
    const redirectUri = (process.env.FACEBOOK_REDIRECT_URI || '').trim();

    if (!appId || !appSecret || !redirectUri) {
      return res.status(500).json({
        error: 'Server misconfigured (env)',
        missing: {
          FACEBOOK_APP_ID: !appId,
          FACEBOOK_APP_SECRET: !appSecret,
          FACEBOOK_REDIRECT_URI: !redirectUri,
        },
      });
    }

    const token = await exchangeCodeForToken({ appId, appSecret, redirectUri, code });
    const profile = await fetchFBProfile({ access_token: token.access_token });

    // 🔐 Sign your app JWT
    const jwtToken = jwt.sign(
      {
        sub: `fb:${profile.id}`,
        name: profile.name,
        email: profile.email || null,
        picture: profile?.picture?.data?.url || null,
        provider: 'facebook',
      },
      (process.env.JWT_SECRET || 'dev-secret').trim(),
      { expiresIn: '7d' }
    );

    // Only postMessage to your UI origin
    const client = process.env.CLIENT_URL || 'http://localhost:8100';
    const targetOrigin = (() => { try { return new URL(client).origin; } catch { return client; } })();

    // Pass payload via data-* attributes; load external bridge to avoid inline script CSP error
    const payload = encodeURIComponent(JSON.stringify({ ok: true, jwt: jwtToken }));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(`<!doctype html>
<meta charset="utf-8"/>
<title>OK</title>
<body data-origin="${targetOrigin}" data-payload="${payload}">
  <p>OK</p>
  <script src="/api/auth/facebook/bridge.js"></script>
</body>`);
  } catch (e) {
    console.error(e);
    return res.status(500).send('Facebook login failed');
  }
});

export default router;
