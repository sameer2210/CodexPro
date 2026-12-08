import nodemailer from "nodemailer";

const RESEND_API_URL = "https://api.resend.com/emails";

let customEmailTransport = null;

/**
 * Override email delivery transport (intended for automated tests).
 * Pass null to restore default Resend/SMTP behavior.
 */
export function setEmailTransportForTests(transportFn) {
  customEmailTransport = transportFn;
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const from = process.env.SMTP_FROM || process.env.EMAIL_FROM || user;

  if (!user || !pass) return null;

  if (host) {
    return {
      from,
      transportOptions: {
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      },
    };
  }

  return {
    from,
    transportOptions: {
      service: "gmail",
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    },
  };
}

async function sendViaResend({ to, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    process.env.EMAIL_FROM?.trim();

  if (!apiKey || !from) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
        text,
      }),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errorMessage =
        payload?.message || payload?.error || `HTTP ${response.status}`;
      console.error("[Email] Resend delivery failed:", errorMessage);
      return {
        delivered: false,
        provider: "resend",
        reason: "RESEND_DELIVERY_FAILED",
        error: errorMessage,
      };
    }

    return {
      delivered: true,
      provider: "resend",
      messageId: payload?.id || null,
    };
  } catch (err) {
    const isTimeout = err?.name === "AbortError";
    console.error(
      isTimeout ? "[Email] Resend request timed out" : "[Email] Resend request error:",
      err.message,
    );
    return {
      delivered: false,
      provider: "resend",
      reason: isTimeout ? "RESEND_TIMEOUT" : "RESEND_REQUEST_ERROR",
      error: err.message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function sendViaSmtp({ to, subject, text, html }) {
  const smtpConfig = getSmtpConfig();
  if (!smtpConfig) {
    return null;
  }

  try {
    const transporter = nodemailer.createTransport(smtpConfig.transportOptions);
    const info = await transporter.sendMail({
      from: smtpConfig.from,
      to,
      subject,
      text,
      html,
    });
    return {
      delivered: true,
      provider: "smtp",
      messageId: info?.messageId || null,
    };
  } catch (err) {
    console.error("[Email] SMTP delivery failed:", err.message);
    return {
      delivered: false,
      provider: "smtp",
      reason: "SMTP_DELIVERY_FAILED",
      error: err.message,
    };
  }
}

/**
 * Send a verification or login OTP email via Resend (primary) or SMTP (fallback).
 * Never logs OTP values or API keys.
 */
export async function sendVerificationEmail({
  to,
  otp,
  purpose = "verification",
  expiryMinutes = 10,
}) {
  const subject =
    purpose === "login"
      ? "Your CodeX Sign-In Verification Code"
      : "Your CodeX Email Verification Code";

  const text = `Your CodeX verification code is ${otp}. It expires in ${expiryMinutes} minutes. If you did not request this code, you can safely ignore this email.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #111827;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">CodeX Verification Code</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #374151;">
        Use the one-time verification code below to continue. This code expires in <strong>${expiryMinutes} minutes</strong>.
      </p>
      <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 16px; background: #f3f4f6; border-radius: 8px; text-align: center; color: #111827;">
        ${otp}
      </div>
      <p style="margin: 16px 0 0; font-size: 12px; color: #6b7280;">
        If you did not request this code, you can safely ignore this email.
      </p>
    </div>
  `.trim();

  if (customEmailTransport) {
    return customEmailTransport({ to, otp, purpose, expiryMinutes, subject, text, html });
  }

  const resendResult = await sendViaResend({ to, subject, text, html });
  if (resendResult !== null) {
    return resendResult;
  }

  const smtpResult = await sendViaSmtp({ to, subject, text, html });
  if (smtpResult !== null) {
    return smtpResult;
  }

  console.warn(
    "[Email] Neither Resend (RESEND_API_KEY + RESEND_FROM_EMAIL) nor SMTP is configured; email was not sent.",
  );
  return {
    delivered: false,
    provider: "none",
    reason: "EMAIL_PROVIDER_NOT_CONFIGURED",
  };
}
