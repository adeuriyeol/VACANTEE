import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import { homeController } from './vacanTEE_DS2/Controllers/HomeController.ts';
import {
  DEPARTMENTS,
  getDurations,
  getOpenSlots,
  parseTimeInputToMinutes,
} from './vacanTEE_DS2/Data/ClinicMockData.ts';
import { CombinatoricsEngine } from './vacanTEE_DS2/Engines/CombinatoricsEngine.ts';
import { QueueRecurrenceEngine } from './vacanTEE_DS2/Engines/QueueRecurrenceEngine.ts';
import type { ClinicSlot } from './vacanTEE_DS2/Models/ClinicSlot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const AUTH_STORE_FILE = path.resolve(__dirname, '../.data/patient-accounts.json');

interface StoredPatientAccount {
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface PasswordResetRecord {
  email: string;
  codeHash: string;
  tokenHash: string;
  expiresAt: number;
  attempts: number;
}

const patientAccounts = new Map<string, StoredPatientAccount>();
const resetRecords = new Map<string, PasswordResetRecord>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function loadPatientStoreFromDisk(): void {
  try {
    if (!fs.existsSync(AUTH_STORE_FILE)) return;
    const raw = fs.readFileSync(AUTH_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (
        item &&
        typeof item.email === 'string' &&
        typeof item.name === 'string' &&
        typeof item.passwordHash === 'string' &&
        item.passwordHash.includes(':')
      ) {
        patientAccounts.set(item.email.toLowerCase(), {
          name: item.name,
          email: item.email,
          passwordHash: item.passwordHash,
          createdAt:
            typeof item.createdAt === 'string'
              ? item.createdAt
              : new Date().toISOString(),
        });
      }
    }
  } catch (err) {
    console.error('Failed to load patient auth store:', err);
  }
}

function savePatientStoreToDisk(): void {
  try {
    const dir = path.dirname(AUTH_STORE_FILE);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      AUTH_STORE_FILE,
      JSON.stringify(Array.from(patientAccounts.values()), null, 2),
      'utf8',
    );
  } catch (err) {
    console.error('Failed to persist patient auth store:', err);
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.trim() || 'Patient';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateLimitBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    rateLimitBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function resolveAppOrigin(req: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall through to safe request host check
    }
  }
  const rawHost = String(req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';
  const proto = req.get('x-forwarded-proto') === 'https' || req.secure ? 'https' : 'http';
  return `${proto}://${safeHost}`;
}

function cleanEnvValue(name: string): string {
  let val = (process.env[name] || '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (
    !val ||
    /^(MY_|YOUR_|REPLACE_|PLACEHOLDER|CHANGE_ME|<.+>)/i.test(val)
  ) {
    return '';
  }
  return val;
}

function hasResendConfig(): boolean {
  return Boolean(cleanEnvValue('RESEND_API_KEY'));
}

function hasSmtpConfig(): boolean {
  return Boolean(
    cleanEnvValue('SMTP_HOST') &&
      cleanEnvValue('SMTP_USER') &&
      cleanEnvValue('SMTP_PASS'),
  );
}

function isEmailTransportConfigured(): boolean {
  return hasResendConfig() || hasSmtpConfig();
}

async function sendPasswordResetEmail(params: {
  to: string;
  recipientName: string;
  code: string;
  resetUrl: string;
}): Promise<{ ok: boolean; smtpConfigured: boolean; statusCode?: number; error?: string }> {
  const { to, recipientName, code, resetUrl } = params;
  const fromAddress =
    cleanEnvValue('SMTP_FROM') ||
    cleanEnvValue('SMTP_USER') ||
    'vacanTEE Clinic <onboarding@resend.dev>';

  const subject = 'vacanTEE — Your Password Reset Verification Code';
  const text = [
    `Hello ${recipientName},`,
    '',
    'We received a request to reset your vacanTEE Patient Portal password.',
    '',
    `Verification Code: ${code}`,
    `Direct Reset Link: ${resetUrl}`,
    '',
    'This code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const safeName = escapeHtmlText(recipientName);
  const safeCode = escapeHtmlText(code);
  const safeUrl = escapeHtmlText(resetUrl);

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f4f8ff;color:#0f172a;border-radius:20px;">
      <div style="background:#ffffff;border:1px solid #dbeafe;border-radius:18px;padding:28px;">
        <div style="font-size:20px;font-weight:700;margin-bottom:8px;">vacan<span style="color:#0A7AFF;">TEE</span></div>
        <h2 style="font-size:18px;margin:0 0 12px;">Password Reset Request</h2>
        <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px;">
          Hello ${safeName}, use the 6-digit verification code below or click the button to set a new password for your patient account.
        </p>
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:14px;padding:16px;text-align:center;margin-bottom:20px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;color:#2563eb;text-transform:uppercase;margin-bottom:6px;">Verification Code</div>
          <div style="font-size:30px;font-weight:800;letter-spacing:0.22em;color:#0f172a;">${safeCode}</div>
        </div>
        <div style="text-align:center;margin-bottom:20px;">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#0A7AFF;color:#ffffff;text-decoration:none;border-radius:999px;font-size:14px;font-weight:600;">
            Reset Password
          </a>
        </div>
        <p style="font-size:12px;color:#64748b;line-height:1.5;margin:0;">
          This verification code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.
        </p>
      </div>
    </div>
  `.trim();

  const resendKey = cleanEnvValue('RESEND_API_KEY');
  let resendFailureMessage: string | null = null;
  let resendInvalidKey = false;

  if (resendKey) {
    if (!resendKey.startsWith('re_') && hasSmtpConfig()) {
      console.warn('RESEND_API_KEY does not look like a Resend token; falling back to SMTP.');
    } else {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [to],
            subject,
            html,
            text,
          }),
        });

        if (resp.ok) {
          return { ok: true, smtpConfigured: true };
        }

        const errText = await resp.text();
        console.warn(`Resend API rejected request (${resp.status}): ${errText}`);
        if (resp.status === 401) {
          resendInvalidKey = true;
          resendFailureMessage =
            'Your configured RESEND_API_KEY was rejected (401 invalid API key). Update RESEND_API_KEY with a valid re_... key in Settings -> Secrets, or configure SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.';
        } else {
          resendFailureMessage =
            'Could not deliver the reset email via Resend. Verify your sender address (SMTP_FROM) and RESEND_API_KEY in Settings -> Secrets.';
        }
      } catch {
        resendFailureMessage =
          'Network error reaching Resend. Check your server connectivity or configure SMTP credentials.';
      }
    }
  }

  if (hasSmtpConfig()) {
    const smtpHost = cleanEnvValue('SMTP_HOST');
    const smtpPort = parseInt(cleanEnvValue('SMTP_PORT') || '587', 10) || 587;
    const smtpUser = cleanEnvValue('SMTP_USER');
    const smtpPass = cleanEnvValue('SMTP_PASS');

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: fromAddress,
        to,
        subject,
        text,
        html,
      });
      return { ok: true, smtpConfigured: true };
    } catch (smtpErr) {
      const msg = smtpErr instanceof Error ? smtpErr.message : 'SMTP error';
      console.warn(`SMTP email delivery failed: ${msg}`);
      return {
        ok: false,
        smtpConfigured: true,
        statusCode: 502,
        error:
          'Could not deliver the reset email via SMTP. Verify SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (use an App Password for Gmail).',
      };
    }
  }

  return {
    ok: false,
    smtpConfigured: !resendInvalidKey,
    statusCode: resendInvalidKey ? 400 : 502,
    error:
      resendFailureMessage ||
      'Outbound email delivery is not configured yet on this server.',
  };
}

async function startServer() {
  loadPatientStoreFromDisk();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  // ASP.NET UseStaticFiles() equivalent: serve vacanTEE_DS2/wwwroot at both "/" and "/wwwroot"
  const wwwrootDir = path.resolve(__dirname, 'vacanTEE_DS2/wwwroot');
  if (fs.existsSync(wwwrootDir)) {
    app.use(express.static(wwwrootDir));
    app.use('/wwwroot', express.static(wwwrootDir));
  }

  const engine1 = new CombinatoricsEngine();
  const engine2 = new QueueRecurrenceEngine();

  // API: Clinic metadata (equivalent of HomeController.Index data)
  app.get('/api/clinic-data', (_req, res) => {
    const indexMeta = homeController.index();
    res.json({
      title: indexMeta.title,
      departments: Object.values(DEPARTMENTS),
      slots: getOpenSlots(),
    });
  });

  // API: Auth & Password Reset Email Flow
  app.get('/api/auth/email-status', (_req, res) => {
    res.json({
      configured: isEmailTransportConfigured(),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const body = req.body ?? {};
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const rawName = typeof body.name === 'string' ? body.name.trim() : '';

    if (!isValidEmail(rawEmail)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (rawPassword.length < 4) {
      return res
        .status(400)
        .json({ ok: false, error: 'Password must be at least 4 characters long.' });
    }

    const key = rawEmail.toLowerCase();
    if (patientAccounts.has(key)) {
      return res.status(409).json({
        ok: false,
        error: 'An account with this email already exists. Please switch to Log in.',
      });
    }

    const account: StoredPatientAccount = {
      name: rawName || deriveNameFromEmail(rawEmail),
      email: rawEmail,
      passwordHash: hashPassword(rawPassword),
      createdAt: new Date().toISOString(),
    };
    patientAccounts.set(key, account);
    savePatientStoreToDisk();

    return res.status(201).json({
      ok: true,
      user: {
        name: account.name,
        email: account.email,
        role: 'Patient',
      },
    });
  });

  app.post('/api/auth/sync-legacy', (req, res) => {
    const body = req.body ?? {};
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const rawName = typeof body.name === 'string' ? body.name.trim() : '';

    if (!isValidEmail(rawEmail) || rawPassword.length < 4) {
      return res.status(400).json({ ok: false });
    }

    const key = rawEmail.toLowerCase();
    if (!patientAccounts.has(key)) {
      patientAccounts.set(key, {
        name: rawName || deriveNameFromEmail(rawEmail),
        email: rawEmail,
        passwordHash: hashPassword(rawPassword),
        createdAt: new Date().toISOString(),
      });
      savePatientStoreToDisk();
    }
    return res.json({ ok: true });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body ?? {};
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(rawEmail)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (!rawPassword) {
      return res.status(400).json({ ok: false, error: 'Please enter your password.' });
    }

    const key = rawEmail.toLowerCase();
    const matched = patientAccounts.get(key);
    if (!matched) {
      return res.status(401).json({
        ok: false,
        notFound: true,
        error:
          patientAccounts.size === 0
            ? `No patient accounts exist yet for ${rawEmail}. Please create an account first.`
            : `No patient account found for ${rawEmail}. Please create an account first.`,
      });
    }

    if (!verifyPassword(rawPassword, matched.passwordHash)) {
      return res.status(401).json({
        ok: false,
        error: 'Incorrect password. Please try again.',
      });
    }

    return res.json({
      ok: true,
      user: {
        name: matched.name,
        email: matched.email,
        role: 'Patient',
      },
    });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const body = req.body ?? {};
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const clientIp = req.ip || 'unknown';

    if (!isValidEmail(rawEmail)) {
      return res.status(400).json({
        ok: false,
        emailSent: false,
        smtpConfigured: isEmailTransportConfigured(),
        error: 'Please enter a valid email address to receive your reset code.',
      });
    }

    const key = rawEmail.toLowerCase();
    const ipAllowed = checkRateLimit(`fp-ip:${clientIp}`, 10, 15 * 60_000);
    const emailAllowed = checkRateLimit(`fp-email:${key}`, 5, 15 * 60_000);
    if (!ipAllowed || !emailAllowed) {
      return res.status(429).json({
        ok: false,
        emailSent: false,
        smtpConfigured: isEmailTransportConfigured(),
        error: 'Too many reset requests. Please wait a few minutes and try again.',
      });
    }

    if (!isEmailTransportConfigured()) {
      return res.status(503).json({
        ok: false,
        emailSent: false,
        smtpConfigured: false,
        error:
          'Outbound email delivery is not configured yet on this server. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY) in Settings -> Secrets so vacanTEE can email reset codes.',
      });
    }

    const account = patientAccounts.get(key);
    if (account) {
      const code = String(crypto.randomInt(100000, 1000000));
      const token = crypto.randomBytes(32).toString('hex');
      resetRecords.set(key, {
        email: account.email,
        codeHash: sha256Hex(code),
        tokenHash: sha256Hex(token),
        expiresAt: Date.now() + 15 * 60_000,
        attempts: 0,
      });

      const appOrigin = resolveAppOrigin(req);
      const resetUrl = `${appOrigin}/?resetToken=${encodeURIComponent(token)}&email=${encodeURIComponent(account.email)}`;

      const delivery = await sendPasswordResetEmail({
        to: account.email,
        recipientName: account.name,
        code,
        resetUrl,
      });

      if (!delivery.ok) {
        resetRecords.delete(key);
        return res.status(delivery.statusCode || 502).json({
          ok: false,
          emailSent: false,
          smtpConfigured: delivery.smtpConfigured,
          error:
            delivery.error ||
            'Could not deliver the reset email. Please check your SMTP/Resend credentials and sender address.',
        });
      }
    }

    return res.json({
      ok: true,
      emailSent: true,
      smtpConfigured: true,
      message: `If an account is registered for ${rawEmail}, a 6-digit verification code and reset link have been emailed to you.`,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const body = req.body ?? {};
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const clientIp = req.ip || 'unknown';

    if (!checkRateLimit(`rp-ip:${clientIp}`, 12, 15 * 60_000)) {
      return res.status(429).json({
        ok: false,
        error: 'Too many password reset attempts. Please wait a few minutes.',
      });
    }

    if (!isValidEmail(rawEmail)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (!code && !token) {
      return res.status(400).json({
        ok: false,
        error: 'Enter the 6-digit verification code from your email.',
      });
    }
    if (newPassword.length < 4) {
      return res.status(400).json({
        ok: false,
        error: 'New password must be at least 4 characters long.',
      });
    }

    const key = rawEmail.toLowerCase();
    const record = resetRecords.get(key);
    const account = patientAccounts.get(key);

    if (!record || !account || record.expiresAt <= Date.now()) {
      resetRecords.delete(key);
      return res.status(400).json({
        ok: false,
        error: 'Verification code or reset link is invalid or expired. Request a new email.',
      });
    }

    if (record.attempts >= 5) {
      resetRecords.delete(key);
      return res.status(429).json({
        ok: false,
        error: 'Too many invalid attempts. Please request a new reset code.',
      });
    }

    const codeMatches = code
      ? timingSafeHexEqual(sha256Hex(code), record.codeHash)
      : false;
    const tokenMatches = token
      ? timingSafeHexEqual(sha256Hex(token), record.tokenHash)
      : false;

    if (!codeMatches && !tokenMatches) {
      record.attempts += 1;
      if (record.attempts >= 5) {
        resetRecords.delete(key);
      }
      return res.status(400).json({
        ok: false,
        error: 'Invalid verification code. Please check your inbox and try again.',
      });
    }

    account.passwordHash = hashPassword(newPassword);
    patientAccounts.set(key, account);
    savePatientStoreToDisk();
    resetRecords.delete(key);

    return res.json({
      ok: true,
      message: 'Your password has been reset. You can now log in with your new password.',
    });
  });

  // MVC Route parity: /Home and /Home/Index serve the main SPA view
  app.get(['/Home', '/Home/Index'], (_req, res) => {
    res.redirect('/');
  });

  // API & MVC-style Privacy route (equivalent of HomeController.Privacy)
  app.get('/api/privacy', (_req, res) => {
    res.json(homeController.privacy());
  });

  app.get('/Home/Privacy', (req, res) => {
    const privacyViewPath = path.resolve(
      __dirname,
      'vacanTEE_DS2/Views/Home/Privacy.html',
    );
    if (
      req.accepts(['html', 'json']) === 'html' &&
      fs.existsSync(privacyViewPath)
    ) {
      return res.sendFile(privacyViewPath);
    }
    return res.json(homeController.privacy());
  });

  // API: Compute Engine 1 (Combinatorics) + Engine 2 (Recursive Wait & Induction)
  app.post('/api/schedule', (req, res) => {
    const body = req.body ?? {};
    const requiredDepts: string[] = Array.isArray(body.requiredDepts)
      ? body.requiredDepts.filter((d: unknown) => typeof d === 'string')
      : [];

    let arrivalMins: number =
      typeof body.arrivalMins === 'number' && Number.isFinite(body.arrivalMins)
        ? Math.trunc(body.arrivalMins)
        : -1;

    if (arrivalMins < 0 && typeof body.arrivalTime === 'string') {
      arrivalMins = parseTimeInputToMinutes(body.arrivalTime);
    }

    if (arrivalMins < 0 || arrivalMins >= 24 * 60) {
      return res.status(400).json({
        ...homeController.error(
          crypto.randomUUID(),
          'Invalid arrival time. Provide arrivalMins (0..1439) or HH:mm.',
        ),
        error: 'Invalid arrival time. Provide arrivalMins (0..1439) or HH:mm.',
      });
    }

    const activeSlots: ClinicSlot[] = Array.isArray(body.customSlots)
      ? body.customSlots
      : getOpenSlots();

    const durations = getDurations();
    for (const slot of activeSlots) {
      if (
        slot &&
        typeof slot.deptCode === 'string' &&
        typeof slot.durationMins === 'number'
      ) {
        durations[slot.deptCode] = slot.durationMins;
      }
    }

    const e1Result = engine1.run(activeSlots, requiredDepts, arrivalMins);
    const e2Result = engine2.run(e1Result, arrivalMins, durations);

    return res.json({
      arrivalMins,
      requiredDepts,
      engine1: e1Result,
      engine2: e2Result,
    });
  });

  // API: Evaluate all r! department orderings to find the sequence with minimum wait
  app.post('/api/optimize-order', (req, res) => {
    const body = req.body ?? {};
    const depts: string[] = Array.isArray(body.requiredDepts)
      ? body.requiredDepts.filter((d: unknown) => typeof d === 'string')
      : [];

    const arrivalMins: number =
      typeof body.arrivalMins === 'number' && Number.isFinite(body.arrivalMins)
        ? Math.trunc(body.arrivalMins)
        : 480;

    if (depts.length === 0 || depts.length > 5) {
      return res.status(400).json({
        ...homeController.error(
          crypto.randomUUID(),
          'Provide between 1 and 5 departments to optimize order.',
        ),
        error: 'Provide between 1 and 5 departments to optimize order.',
      });
    }

    const activeSlots: ClinicSlot[] = Array.isArray(body.customSlots)
      ? body.customSlots
      : getOpenSlots();

    const durations = getDurations();
    for (const slot of activeSlots) {
      if (
        slot &&
        typeof slot.deptCode === 'string' &&
        typeof slot.durationMins === 'number'
      ) {
        durations[slot.deptCode] = slot.durationMins;
      }
    }

    const orderPerms: string[][] = [];
    const used = new Array<boolean>(depts.length).fill(false);
    const current: string[] = [];
    const build = () => {
      if (current.length === depts.length) {
        orderPerms.push([...current]);
        return;
      }
      for (let i = 0; i < depts.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        current.push(depts[i]);
        build();
        used[i] = false;
        current.pop();
      }
    };
    build();

    let bestOrder = depts;
    let bestE1 = engine1.run(activeSlots, depts, arrivalMins);
    let bestE2 = engine2.run(bestE1, arrivalMins, durations);
    let bestFinish =
      bestE2.status === 'SUCCESS'
        ? (bestE2.evaluatedSchedules[0]?.finishMins ?? Number.POSITIVE_INFINITY)
        : Number.POSITIVE_INFINITY;

    for (const order of orderPerms) {
      const e1 = engine1.run(activeSlots, order, arrivalMins);
      if (e1.status !== 'SUCCESS' || e1.validCount === 0) continue;
      const e2 = engine2.run(e1, arrivalMins, durations);
      if (e2.status !== 'SUCCESS') continue;

      const finish =
        e2.evaluatedSchedules[0]?.finishMins ?? Number.POSITIVE_INFINITY;
      if (
        bestE2.status !== 'SUCCESS' ||
        e2.totalWaitMins < bestE2.totalWaitMins ||
        (e2.totalWaitMins === bestE2.totalWaitMins && finish < bestFinish)
      ) {
        bestOrder = order;
        bestE1 = e1;
        bestE2 = e2;
        bestFinish = finish;
      }
    }

    return res.json({
      bestDepts: bestOrder,
      engine1: bestE1,
      engine2: bestE2,
      testedOrdersCount: orderPerms.length,
    });
  });

  // API: JSON summary of HomeController.Test()
  app.get('/api/tests', (_req, res) => {
    res.json(homeController.test());
  });

  // MVC Route parity: plain-text output matching vacanTEE_DS2 /Home/Test
  app.get('/Home/Test', (_req, res) => {
    res.type('text/plain').send(homeController.test().plainTextReport);
  });

  // MVC Route parity: ErrorViewModel endpoint & HTML view
  app.get(['/api/error', '/Home/Error'], (req, res) => {
    const model = homeController.error(
      crypto.randomUUID(),
      'An error occurred while processing your request.',
    );
    const errorViewPath = path.resolve(
      __dirname,
      'vacanTEE_DS2/Views/Shared/Error.html',
    );
    if (
      req.path === '/Home/Error' &&
      req.accepts(['html', 'json']) === 'html' &&
      fs.existsSync(errorViewPath)
    ) {
      const html = fs
        .readFileSync(errorViewPath, 'utf8')
        .replace('{{REQUEST_ID}}', model.requestId ?? 'N/A')
        .replace('{{MESSAGE}}', model.message ?? '');
      return res.status(500).type('html').send(html);
    }
    return res.status(500).json(model);
  });

  const distPath = path.resolve(__dirname, '../dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`vacanTEE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
