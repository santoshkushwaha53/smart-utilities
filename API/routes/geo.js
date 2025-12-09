// routes/geo.js
import { Router } from 'express';
import { query } from '../src/db.js';

const router = Router();

router.get('/country-from-tz', async (req, res) => {
  try {
    const tz = String(req.query.tz || '').trim();

    if (!tz) {
      return res.status(400).json({ error: 'tz (timezone) is required' });
    }

    const dbRes = await query(
      'SELECT GetCountryCodeFromTimezone($1) AS country_code',
      [tz]
    );

    const countryCode = dbRes.rows[0]?.country_code || null;

    res.json({
      timezone: tz,
      country_code: countryCode,          // e.g. "MY"
      fallback: countryCode ? false : true
    });
  } catch (err) {
    console.error('country-from-tz error', err);
    res.status(500).json({ error: 'Internal error' });
  }
});

export default router;
