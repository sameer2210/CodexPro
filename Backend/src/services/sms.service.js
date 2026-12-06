const E164_REGEX = /^\+[1-9]\d{6,14}$/;

let customSmsTransport = null;

/**
 * Override SMS delivery transport (intended for automated tests or custom adapters).
 * Pass null to restore default provider behavior.
 */
export function setSmsTransportForTests(transportFn) {
  customSmsTransport = transportFn;
}

/**
 * Normalize and validate a phone number to strict E.164 format (e.g. +919876543210).
 * Returns null if the input cannot be normalized to valid E.164.
 */
export function normalizeE164Phone(rawPhone, defaultCountryCode = "") {
  if (typeof rawPhone !== "string" && typeof rawPhone !== "number") {
    return null;
  }

  let cleaned = String(rawPhone).trim();
  if (!cleaned) return null;

  // Preserve leading '+' if present, strip spaces, dashes, dots, parentheses
  const hasPlus = cleaned.startsWith("+");
  const digitsOnly = cleaned.replace(/[^\d]/g, "");
  if (!digitsOnly) return null;

  let candidate;
  if (hasPlus) {
    candidate = `+${digitsOnly}`;
  } else if (defaultCountryCode) {
    const ccDigits = String(defaultCountryCode).replace(/[^\d]/g, "");
    if (!ccDigits) return null;
    const localDigits = digitsOnly.replace(/^0+/, "");
    candidate = `+${ccDigits}${localDigits}`;
  } else {
    candidate = `+${digitsOnly}`;
  }

  if (!E164_REGEX.test(candidate)) {
    return null;
  }

  return candidate;
}

/**
 * Mask a phone number for safe operational logging (e.g. +91******3210).
 */
export function maskPhoneNumber(e164Phone) {
  if (!e164Phone || e164Phone.length < 6) return "***";
  return `${e164Phone.slice(0, 3)}******${e164Phone.slice(-4)}`;
}

/**
 * Reusable SMS provider interface for Mobile OTP delivery.
 * Note: Resend does not support SMS delivery. Configure SMS_PROVIDER="webhook"
 * with SMS_WEBHOOK_URL (and optional SMS_WEBHOOK_TOKEN) or plug in a provider
 * adapter implementing this contract.
 */
export async function sendMobileOTP({
  phoneNumber,
  otp,
  expiryMinutes = 10,
}) {
  const normalizedPhone = normalizeE164Phone(phoneNumber);
  if (!normalizedPhone) {
    return {
      delivered: false,
      provider: "none",
      reason: "INVALID_PHONE_NUMBER",
    };
  }

  if (customSmsTransport) {
    return customSmsTransport({
      phoneNumber: normalizedPhone,
      otp,
      expiryMinutes,
    });
  }

  const provider = (process.env.SMS_PROVIDER || "none").trim().toLowerCase();

  if (provider === "webhook") {
    const webhookUrl = process.env.SMS_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      console.warn("[SMS] SMS_PROVIDER=webhook but SMS_WEBHOOK_URL is unset.");
      return {
        delivered: false,
        provider: "webhook",
        reason: "SMS_PROVIDER_NOT_CONFIGURED",
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const headers = {
        "Content-Type": "application/json",
      };
      if (process.env.SMS_WEBHOOK_TOKEN?.trim()) {
        headers.Authorization = `Bearer ${process.env.SMS_WEBHOOK_TOKEN.trim()}`;
      }

      const response = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: normalizedPhone,
          message: `Your CodeX verification code is ${otp}. Valid for ${expiryMinutes} minutes.`,
          purpose: "otp_verification",
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        console.error(
          `[SMS] Webhook delivery failed for ${maskPhoneNumber(normalizedPhone)}: HTTP ${response.status}`,
        );
        return {
          delivered: false,
          provider: "webhook",
          reason: "SMS_DELIVERY_FAILED",
          error: `HTTP ${response.status}`,
        };
      }

      const payload = await response.json().catch(() => ({}));
      return {
        delivered: true,
        provider: "webhook",
        messageId: payload?.id || payload?.messageId || null,
      };
    } catch (err) {
      console.error(
        `[SMS] Webhook request error for ${maskPhoneNumber(normalizedPhone)}:`,
        err.message,
      );
      return {
        delivered: false,
        provider: "webhook",
        reason: "SMS_REQUEST_ERROR",
        error: err.message,
      };
    }
  }

  console.warn(
    `[SMS] SMS provider is not configured (SMS_PROVIDER=${provider}); OTP SMS not sent to ${maskPhoneNumber(normalizedPhone)}.`,
  );
  return {
    delivered: false,
    provider,
    reason: "SMS_PROVIDER_NOT_CONFIGURED",
  };
}
