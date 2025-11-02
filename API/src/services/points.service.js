import pool from '../db.js';

class PointsService {
async spend(userId, cost, reason = 'generic', extra = {}) {
  const { location=null, question=null, clientTs=null, requestId=null } = extra;
  const r1 = await pool.query(
    'SELECT points_spend($1,$2,$3,$4,$5,$6,$7) AS json',
    [userId, cost, reason, location, question, clientTs, requestId] // ← forwards question
  );
  const payload = r1.rows[0]?.json;
  const r2 = await pool.query('SELECT user_subscription_details($1) AS json', [userId]);
  const details = r2.rows[0]?.json ?? null;
  return { ...(payload || {}), summary: details };
}

  async credit(userId, amount, reason = 'manual') {
    const r1 = await pool.query('SELECT points_credit($1,$2,$3) AS json', [userId, amount, reason]);
    const payload = r1.rows[0]?.json;
    const r2 = await pool.query('SELECT user_subscription_details($1) AS json', [userId]);
    const details = r2.rows[0]?.json ?? null;
    return { ...(payload || {}), summary: details };
  }

  async balance(userId) {
    const { rows } = await pool.query('SELECT points_balance($1) AS balance', [userId]);
    return { ok: true, balance: rows[0]?.balance ?? 0 };
  }

  async history(userId, limit = 50) {
    const { rows } = await pool.query('SELECT points_usage_list($1,$2) AS json', [userId, limit]);
    return rows[0]?.json ?? [];
  }
}

const pointsSvc = new PointsService();
export default pointsSvc;