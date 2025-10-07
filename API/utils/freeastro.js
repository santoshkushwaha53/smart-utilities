// utils/freeastro.js
import axios from 'axios';

// ENV
const RAW_BASE = process.env.FREEASTRO_BASE || 'https://json.freeastrologyapi.com';

const MODE     = (process.env.FREEASTRO_MODE || 'sandbox').toLowerCase(); // sandbox|live
const BASE = process.env.FREEASTRO_BASE || 'https://json.freeastrologyapi.com';
const APIKEY = process.env.FREEASTRO_API_KEY || '';

// Build a *clean* axios client with no Authorization default whatsoever
const client = axios.create({
  baseURL: BASE,
  headers: {
    'Content-Type': 'application/json',
  },
  // do not auto-reject non-2xx so we can normalize errors
  validateStatus: () => true,
});
// extra safety: remove any inherited Authorization header
try { delete client.defaults.headers.common.Authorization; } catch { /* ignore */ }

// Parse "lat,lon" -> { latitude, longitude }
function parseCoords(coordsStr) {
  if (!coordsStr) return { latitude: 0, longitude: 0 };
  const [lat, lon] = String(coordsStr).split(',').map(s => parseFloat(s.trim()));
  return {
    latitude: Number.isFinite(lat) ? lat : 0,
    longitude: Number.isFinite(lon) ? lon : 0
  };
}

// +05:30 → 5.5 ; -07:00 → -7
function tzFromISO(iso) {
  if (!iso) return 0;
  if (/[zZ]$/.test(iso)) return 0;
  const m = iso.match(/([+-])(\d{2}):?(\d{2})$/);
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  const hh = parseInt(m[2] || '0', 10);
  const mm = parseInt(m[3] || '0', 10);
  return sign * (hh + mm / 60);
}

// Extract wall-clock parts from ISO (we also send timezone separately)
function partsFromISO(iso) {
  const m = String(iso || '').match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/
  );
  if (m) {
    return {
      year: +m[1], month: +m[2], date: +m[3],
      hours: +m[4], minutes: +m[5], seconds: +(m[6] || 0),
    };
  }
  const d = new Date(iso || Date.now());
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    date: d.getUTCDate(),
    hours: d.getUTCHours(),
    minutes: d.getUTCMinutes(),
    seconds: d.getUTCSeconds(),
  };
}

// utils/freeastro.js
export function buildWesternPlanetsPayload(iso, coords, lang='en') {
  // iso like "2025-01-02T10:30:00+05:30"
  const dt = new Date(iso);
  const tzHours = -dt.getTimezoneOffset() / 60; // local offset if you want; or parse from ISO "+05:30"
  // safer: parse the explicit "+05:30" if present:
  const tzMatch = String(iso).match(/([+\-]\d{2}):?(\d{2})$/);
  const tz = tzMatch ? (parseInt(tzMatch[1],10) + (parseInt(tzMatch[2],10)/60) * Math.sign(parseInt(tzMatch[1],10))) : tzHours;

  let latitude = 0, longitude = 0;
  if (coords) {
    const [lat, lon] = String(coords).split(',').map(v => parseFloat(v.trim()));
    if (Number.isFinite(lat)) latitude = lat;
    if (Number.isFinite(lon)) longitude = lon;
  }

  return {
    year:   dt.getFullYear(),
    month:  dt.getMonth() + 1,     // 1..12
    date:   dt.getDate(),
    hours:  dt.getHours(),
    minutes:dt.getMinutes(),
    seconds:dt.getSeconds(),
    latitude,
    longitude,
    timezone: tz,                  // e.g. 5.5 for +05:30
    config: {
      observation_point: 'topocentric',
      ayanamsha: 'tropical',
      language: lang || 'en'
    }
  };
}


/**
 * FreeAstro JSON caller
 * @param endpoint e.g. 'western/planets'
 * @param body     JSON payload as per provider docs
 * @param extraHeaders optional object to merge (rarely needed)
 */
// utils/freeastro.js (caller)

export async function callFreeAstro(endpoint, body, _unused) {
  const url = `${BASE.replace(/\/+$/,'')}/${endpoint.replace(/^\/+/, '')}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': APIKEY,               // <-- per their docs
  };
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`freeastro ${res.status}`);
    err.response = { status: res.status, data: json };
    throw err;
  }
  return { data: json, status: 'ok', httpStatus: res.status };
}
