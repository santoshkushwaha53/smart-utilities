// jobs/PlanetsScheduler.js
import cron from 'node-cron';
import axios from 'axios';

// ───────────────────────────────────────────────
// ENV CONFIG
// ───────────────────────────────────────────────

const SELF_API_BASE = process.env.SELF_API_BASE; // e.g. http://localhost:4000

if (!SELF_API_BASE) {
  console.warn(
    '[FreeAstroSched] SELF_API_BASE is not set in env. ' +
      'Scheduler will NOT be able to call your own API.'
  );
}

// ───────────────────────────────────────────────
// API CALLER (single call – no per-sign logic)
// ───────────────────────────────────────────────

/**
 * Calls your existing route once:
 *   POST /api/freeastro/western/planets/range
 *
 * This is a global transit snapshot; we no longer loop by sign.
 */
async function callPlanetsRange({ label, baseIso, periods }) {
  if (!SELF_API_BASE) {
    console.error(
      `[FreeAstroSched] ${label}: SELF_API_BASE is missing – aborting job.`
    );
    return;
  }

  const url = `${SELF_API_BASE}/api/freeastro/western/planets/range`;
  const body = {
    baseIso,
    periods,
  };

  console.log(
    `[FreeAstroSched] ${label}: calling planets/range ` +
      `baseIso=${baseIso} periods=${periods.join(',')}`
  );

  try {
    const res = await axios.post(url, body);
    console.log(
      `[FreeAstroSched] ${label}: HTTP ${res.status} from planets/range`
    );
  } catch (err) {
    console.error(
      `[FreeAstroSched] ${label}: error calling planets/range`,
      err?.response?.data || err.message || err
    );
  }
}

/**
 * Shared runner – wrapper to keep previous name but now it
 * just calls the global planets/range once (no zodiac_sign loop).
 */
async function runRangeJobForAllSigns({ label, baseIso, periods }) {
  return callPlanetsRange({ label, baseIso, periods });
}

// ───────────────────────────────────────────────
// DATE HELPERS
// ───────────────────────────────────────────────

/** Check if given date is the last day of its month */
function isLastDayOfMonth(d = new Date()) {
  const tomorrow = new Date(d);
  tomorrow.setDate(d.getDate() + 1);
  return tomorrow.getMonth() !== d.getMonth();
}

// ───────────────────────────────────────────────
// CRON SCHEDULES
// ───────────────────────────────────────────────

/**
 * 1) DAILY – yesterday, today, tomorrow
 *    e.g. 00:10 every day server time
 */
cron.schedule('0 10 0 * * *', () => {
  const baseIso = new Date().toISOString();
  const periods = ['yesterday', 'today', 'tomorrow'];

  console.log('[FreeAstroSched] Daily job triggered');
  runRangeJobForAllSigns({
    label: 'daily(yesterday,today,tomorrow)',
    baseIso,
    periods,
  });
});

/**
 * 2) WEEKLY – next7
 *    "First day of the week" → Monday
 *    Cron: every Monday at 01:00
 */
cron.schedule('0 0 1 * * 1', () => {
  const baseIso = new Date().toISOString();
  const periods = ['next7'];

  console.log('[FreeAstroSched] Weekly job (next7) triggered');
  runRangeJobForAllSigns({
    label: 'weekly(next7)',
    baseIso,
    periods,
  });
});

/**
 * 3) MONTHLY – next30 for NEXT month
 *    Run every day at 02:00; only execute when today is LAST day of month.
 *    baseIso = first day of next month (00:00 UTC)
 */
cron.schedule('0 0 2 * * *', () => {
  const now = new Date();

  if (!isLastDayOfMonth(now)) {
    return; // not last day → skip
  }

  const year = now.getUTCFullYear();
  const month = now.getUTCMonth(); // 0-based
  const firstOfNext = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0));

  const baseIso = firstOfNext.toISOString();
  const periods = ['next30'];

  console.log('[FreeAstroSched] Monthly job (next30 for next month) triggered');
  runRangeJobForAllSigns({
    label: 'monthly(next30-for-next-month)',
    baseIso,
    periods,
  });
});

/**
 * 4) YEARLY – year
 *    "One before new year start" → Dec 31 at 03:00
 *    baseIso = Jan 1 of NEXT year (00:00 UTC)
 */
cron.schedule('0 0 3 31 12 *', () => {
  const now = new Date();
  const nextYear = now.getUTCFullYear() + 1;
  const jan1Next = new Date(Date.UTC(nextYear, 0, 1, 0, 0, 0));

  const baseIso = jan1Next.toISOString();
  const periods = ['year'];

  console.log('[FreeAstroSched] Yearly job (year for next year) triggered');
  runRangeJobForAllSigns({
    label: 'yearly(year-for-next-year)',
    baseIso,
    periods,
  });
});

// ───────────────────────────────────────────────
// MANUAL TRIGGER HELPERS
// ───────────────────────────────────────────────

// ⬇️ helper: daily (yesterday,today,tomorrow)
async function runDailyJobNow() {
  const baseIso = new Date().toISOString();
  const periods = ['yesterday', 'today', 'tomorrow'];
  return runRangeJobForAllSigns({
    label: 'manual-daily(yesterday,today,tomorrow)',
    baseIso,
    periods,
  });
}

// ⬇️ helper: weekly (next7)
async function runWeeklyJobNow() {
  const baseIso = new Date().toISOString();
  const periods = ['next7'];
  return runRangeJobForAllSigns({
    label: 'manual-weekly(next7)',
    baseIso,
    periods,
  });
}

// ⬇️ helper: monthly (next30 for next month)
async function runMonthlyJobNow() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth(); // 0-based
  const firstOfNext = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0));
  const baseIso = firstOfNext.toISOString();
  const periods = ['next30'];

  return runRangeJobForAllSigns({
    label: 'manual-monthly(next30-for-next-month)',
    baseIso,
    periods,
  });
}

// ⬇️ helper: yearly (year for next year)
async function runYearlyJobNow() {
  const now = new Date();
  const nextYear = now.getUTCFullYear() + 1;
  const jan1Next = new Date(Date.UTC(nextYear, 0, 1, 0, 0, 0));
  const baseIso = jan1Next.toISOString();
  const periods = ['year'];

  return runRangeJobForAllSigns({
    label: 'manual-yearly(year-for-next-year)',
    baseIso,
    periods,
  });
}

// ───────────────────────────────────────────────
// EXPORTS + LOG
// ───────────────────────────────────────────────

export {
  runRangeJobForAllSigns,
  runDailyJobNow,
  runWeeklyJobNow,
  runMonthlyJobNow,
  runYearlyJobNow,
};

console.log(
  `[FreeAstroSched] Scheduler loaded. SELF_API_BASE="${
    SELF_API_BASE || 'NOT SET'
  }"`
);
