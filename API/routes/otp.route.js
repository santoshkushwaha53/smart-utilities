// routes/otp.route.js
import express from "express";
import bcrypt from "bcryptjs";
import { query } from "../src/db.js";
import { isValidEmail, sendTemplateEmail } from "../src/services/emailService.js";

const router = express.Router();

const OTP_EXPIRES_MIN = Number(process.env.OTP_EXPIRES_MINUTES || 10);
const OTP_LEN = Number(process.env.OTP_LENGTH || 6);
const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS || 5);
const OTP_MAX_RESENDS = Number(process.env.OTP_MAX_RESENDS || 5);

const PURPOSE = {
  VERIFY_EMAIL: "VERIFY_EMAIL",
  LOGIN_OTP: "LOGIN_OTP",
  PASSWORD_RESET: "PASSWORD_RESET",
};
const ALLOWED_PURPOSES = new Set(Object.values(PURPOSE));

function generateOtp(len = 6) {
  // 6-digit numeric OTP
  const min = 10 ** (len - 1);
  const max = 10 ** len - 1;
  return String(Math.floor(min + Math.random() * (max - min + 1)));
}

async function getActiveOtpRow(email, purpose) {
  const sql = `
    SELECT *
    FROM auth_otp
    WHERE email = $1
      AND purpose = $2
      AND consumed_at IS NULL
      AND expires_at > now()
    ORDER BY otp_id DESC
    LIMIT 1
  `;
  const { rows } = await query(sql, [email, purpose]);
  return rows[0] || null;
}

/**
 * POST /api/auth/otp/request
 * Body: { email, purpose, name? }
 * - Creates a new OTP (or reuses active with resend limit, your choice)
 * - Sends OTP email using templates
 */
router.post("/auth/otp/request", async (req, res) => {
  try {
    const { email, purpose, name } = req.body || {};

    if (!isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: "Valid email is required." });
    }
    if (!ALLOWED_PURPOSES.has(purpose)) {
      return res.status(400).json({ ok: false, error: "Invalid OTP purpose." });
    }

    // If there is an active OTP, enforce resend limit
    const active = await getActiveOtpRow(email, purpose);
    if (active) {
      if (active.resend_count >= active.max_resends) {
        return res.status(429).json({
          ok: false,
          error: "Resend limit reached. Please try again later.",
        });
      }

      // increment resend_count (no new OTP, reuse same valid OTP is not possible because we don't store raw)
      // So we CREATE A NEW OTP but also mark old as consumed to prevent multiple valid OTPs.
      await query(`UPDATE auth_otp SET consumed_at = now() WHERE otp_id = $1`, [active.otp_id]);
    }

    const otp = generateOtp(OTP_LEN);
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + OTP_EXPIRES_MIN * 60 * 1000);

    const insertSql = `
      INSERT INTO auth_otp (email, purpose, otp_hash, expires_at, max_attempts, max_resends)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING otp_id, expires_at
    `;
    const ins = await query(insertSql, [
      email,
      purpose,
      otpHash,
      expiresAt.toISOString(),
      OTP_MAX_ATTEMPTS,
      OTP_MAX_RESENDS,
    ]);

    // Choose template based on purpose
    // (You already have LOGIN_OTP template with {{otp}})
    const templateCode =
      purpose === PURPOSE.VERIFY_EMAIL
        ? "VERIFY_EMAIL"
        : purpose === PURPOSE.PASSWORD_RESET
        ? "PASSWORD_RESET"
        : "LOGIN_OTP";

    // Send email using your DB template
    await sendTemplateEmail({
      templateCode,
      to: email,
      vars: {
        name: name || "there",
        otp,
        expiresMinutes: OTP_EXPIRES_MIN,
      },
    });

    return res.json({
      ok: true,
      message: "Your OTP has been sent to your email. Please check your inbox (and spam).",
      expiresMinutes: OTP_EXPIRES_MIN,
    });
  } catch (err) {
    console.error("[/auth/otp/request] failed:", err);
    return res.status(500).json({ ok: false, error: "Failed to send OTP. Please try again." });
  }
});

/**
 * POST /api/auth/otp/verify
 * Body: { email, purpose, otp }
 * - Validates OTP (hash compare)
 * - Increments attempts
 * - If success: consumes OTP (archives)
 */
router.post("/auth/otp/verify", async (req, res) => {
  try {
    const { email, purpose, otp } = req.body || {};

    if (!isValidEmail(email) || !ALLOWED_PURPOSES.has(purpose) || !otp) {
      return res
        .status(400)
        .json({ ok: false, error: "email, purpose and otp are required." });
    }

    const row = await getActiveOtpRow(email, purpose);
    if (!row) {
      return res.status(400).json({ ok: false, error: "OTP not found or expired." });
    }

    // attempt guard
    if (row.attempts >= row.max_attempts) {
      await query(`UPDATE auth_otp SET consumed_at = now() WHERE otp_id = $1`, [row.otp_id]);
      return res
        .status(400)
        .json({ ok: false, error: "OTP expired. Please request a new OTP." });
    }

    const ok = await bcrypt.compare(String(otp), row.otp_hash);

    if (!ok) {
      await query(`UPDATE auth_otp SET attempts = attempts + 1 WHERE otp_id = $1`, [row.otp_id]);
      return res.status(400).json({ ok: false, error: "Invalid OTP." });
    }

    // ✅ success -> consume (archive)
    await query(`UPDATE auth_otp SET consumed_at = now() WHERE otp_id = $1`, [row.otp_id]);

    // ✅ NEW: if this OTP is for email verification, flip the flag in app_userlogin
    let emailVerifiedUpdated = false;

    if (purpose === "VERIFY_EMAIL") {
      const upd = await query(
        `
        UPDATE app_userlogin
           SET email_verified = true
             
         WHERE lower(email) = lower($1)
           AND (email_verified IS NULL OR email_verified = false)
         RETURNING email_verified
        `,
        [email]
      );

      emailVerifiedUpdated = (upd?.rowCount || 0) > 0;
    }

    return res.json({
      ok: true,
      message:
        purpose === "VERIFY_EMAIL"
          ? "Email verified successfully."
          : "OTP verified successfully.",
      purpose,
      email,
      email_verified: purpose === "VERIFY_EMAIL" ? true : undefined,
      email_verified_updated: purpose === "VERIFY_EMAIL" ? emailVerifiedUpdated : undefined,
    });
  } catch (err) {
    console.error("[/auth/otp/verify] failed:", err);
    return res.status(500).json({ ok: false, error: "Failed to verify OTP." });
  }
});


export default router;
