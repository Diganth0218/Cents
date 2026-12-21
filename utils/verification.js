const crypto = require("crypto");
const nodemailer = require("nodemailer");

const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";
const ALL_CHARS = UPPERCASE + LOWERCASE + DIGITS;

function randomChar(chars) {
  return chars[crypto.randomInt(chars.length)];
}

// 6-character code mixing uppercase, lowercase and digits.
function generateVerificationCode() {
  const chars = [
    randomChar(UPPERCASE),
    randomChar(LOWERCASE),
    randomChar(DIGITS),
    randomChar(ALL_CHARS),
    randomChar(ALL_CHARS),
    randomChar(ALL_CHARS)
  ];

  // Fisher-Yates shuffle so the guaranteed characters are not predictable.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

function hashVerificationCode(email, code) {
  return crypto
    .createHash("sha256")
    .update(`${String(email).toLowerCase()}:${code}`)
    .digest("hex");
}

// Fingerprint of the code itself (peppered with the server secret), used
// for the database-level unique index that guarantees no two active
// codes are ever the same, even under simultaneous requests.
function codeFingerprint(code) {
  const pepper = process.env.JWT_SECRET || "cents";
  return crypto
    .createHash("sha256")
    .update(`${pepper}:${code}`)
    .digest("hex");
}

function buildEmailHtml(code, purpose) {
  const heading = purpose === "add-email"
    ? "Confirm your new email"
    : "Verify your email";

  return `
    <div style="font-family: Arial, sans-serif; color: #24352c; max-width: 480px; margin: 0 auto; padding: 24px;">
      <h2 style="color: #234b3c; margin-bottom: 8px;">cents<span style="color:#8aa08d;">.</span></h2>
      <p style="font-size: 16px; margin: 0 0 8px;">${heading}</p>
      <p style="color: #68716A; font-size: 14px; line-height: 1.6;">
        Enter the code below to continue. It expires in 90 seconds.
        If you did not request this, you can ignore this email.
      </p>
      <p style="font-size: 30px; font-weight: 700; letter-spacing: 8px; text-align: center; color: #234b3c; background: #EDF2EC; border-radius: 10px; padding: 16px; margin: 20px 0;">
        ${code}
      </p>
      <p style="color: #68716A; font-size: 13px;">Spend thoughtfully. Save confidently.</p>
    </div>`;
}

const transporters = new Map();

function smtpConfigFromEnv(prefix) {
  const host = process.env[`${prefix}HOST`];
  if (!host) return null;

  const port = Number(process.env[`${prefix}PORT`]) || 587;

  return {
    host,
    port,
    secure: process.env[`${prefix}SECURE`] === "true" || port === 465,
    user: process.env[`${prefix}USER`] || "",
    pass: process.env[`${prefix}PASS`] || ""
  };
}

function getTransporter(config) {
  const key = `${config.host}:${config.port}:${config.user}`;

  if (!transporters.has(key)) {
    transporters.set(key, nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user
        ? { user: config.user, pass: config.pass }
        : undefined,
      connectionTimeout: 20000,
      greetingTimeout: 20000,
      socketTimeout: 30000
    }));
  }

  return transporters.get(key);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Runs fn with retries (exponential backoff) for transient failures.
async function withRetries(fn) {
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        console.warn(
          `Email send attempt ${attempt} failed (${error.code || error.message}); retrying...`
        );
        await sleep(500 * attempt * attempt);
      }
    }
  }

  throw lastError;
}

function parseSender(fromValue) {
  const raw = String(fromValue || "").trim();
  const match = raw.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^"|"$/g, "") || "Cents",
      email: match[2].trim()
    };
  }
  return { name: "Cents", email: raw };
}

// Sends via Brevo's HTTPS API (port 443). This is the path that works on
// hosts that block outbound SMTP — e.g. Render free web services block
// ports 25/465/587, so SMTP connections there always time out.
async function sendViaBrevoApi(mail) {
  const endpoint =
    process.env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      sender: parseSender(mail.from),
      to: [{ email: mail.to }],
      subject: mail.subject,
      textContent: mail.text,
      htmlContent: mail.html
    }),
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    const error = new Error(
      `Brevo API ${response.status}: ${bodyText.slice(0, 300)}`
    );
    error.code = `BREVO_API_${response.status}`;
    throw error;
  }

  return response.json().catch(() => ({}));
}

// Sends the code by email via the configured SMTP provider(s).
// Primary provider from SMTP_*; optional fallback from SMTP2_* is tried
// if the primary fails after retries. In production (NODE_ENV=production)
// no provider configured is a hard error and codes are never logged;
// the console fallback below only runs in local development.
async function sendVerificationCodeEmail(email, code, purpose) {
  const subject = purpose === "add-email"
    ? "Cents — confirm your new email"
    : "Cents — verify your email";

  const mail = {
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject,
    text: `Your Cents verification code is: ${code}\n\nIt expires in 90 seconds. If you did not request this, ignore this email.`,
    html: buildEmailHtml(code, purpose)
  };

  // 1) Brevo HTTPS API first (works on hosts that block SMTP ports).
  if (process.env.BREVO_API_KEY) {
    try {
      await withRetries(() => sendViaBrevoApi(mail));
      return { delivered: true, devMode: false };
    } catch (error) {
      console.error(
        `Email send via Brevo API failed: ${error.code || error.message}`
      );
      // Fall through to SMTP if configured; otherwise report the failure.
      if (!smtpConfigFromEnv("SMTP_") && !smtpConfigFromEnv("SMTP2_")) {
        throw error;
      }
    }
  }

  // 2) SMTP providers (primary, then optional fallback).
  const primary = smtpConfigFromEnv("SMTP_");

  if (!primary) {
    if (process.env.NODE_ENV === "production") {
      const error = new Error("SMTP is not configured on the server.");
      error.code = "SMTP_NOT_CONFIGURED";
      throw error;
    }
    console.log(
      `[Cents mail] To: ${email} | Purpose: ${purpose} | Code: ${code} (SMTP not configured — dev mode)`
    );
    return { delivered: false, devMode: true };
  }

  const configs = [primary, smtpConfigFromEnv("SMTP2_")].filter(Boolean);

  let lastError = null;

  for (const config of configs) {
    try {
      await withRetries(() => getTransporter(config).sendMail(mail));
      return { delivered: true, devMode: false };
    } catch (error) {
      lastError = error;
      console.error(
        `Email send via ${config.host}:${config.port} failed: ${error.code || error.message}`
      );
    }
  }

  throw lastError || new Error("No email provider available.");
}

module.exports = {
  generateVerificationCode,
  hashVerificationCode,
  codeFingerprint,
  sendVerificationCodeEmail
};
