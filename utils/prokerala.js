// utils/prokerala.js
import axios from 'axios';

const TOKEN_URL = process.env.PK_TOKEN_URL || 'https://api.prokerala.com/token';
const API_BASE  = process.env.PK_API_BASE  || 'https://api.prokerala.com';

let tokenCache = { token: null, expAt: 0 };

async function getToken() {
  if (tokenCache.token && tokenCache.expAt > Date.now() + 60_000) return tokenCache.token;

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: process.env.PK_CLIENT_ID,
    client_secret: process.env.PK_CLIENT_SECRET
  });

  const { data } = await axios.post(TOKEN_URL, body.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  });

  tokenCache = {
    token: data.access_token,
    expAt: Date.now() + (data.expires_in * 1000)
  };
  return tokenCache.token;
}

export async function callProkerala(endpoint, params = {}) {
  const token = await getToken();
  const path  = endpoint.replace(/^\/+/, '');
  const url   = `${API_BASE}/${path}`;

  const res = await axios.get(url, {
    params,
    headers: { Authorization: `Bearer ${token}` }
  });

  return { data: res.data, headers: res.headers };
}
