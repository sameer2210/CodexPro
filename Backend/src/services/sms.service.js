import dns from "dns/promises";
import http from "http";
import https from "https";
import net from "net";

const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const MAX_WEBHOOK_RESPONSE_BYTES = 64 * 1024; // 64 KB
const DEFAULT_DNS_TIMEOUT_MS = 3000;
const DEFAULT_WEBHOOK_TIMEOUT_MS = 15000;

let customSmsTransport = null;
let customDnsLookup = null;
let customHttpRequest = null;

/**
 * Override SMS delivery transport (intended for automated tests or custom adapters).
 * Pass null to restore default provider behavior.
 */
export function setSmsTransportForTests(transportFn) {
  customSmsTransport = transportFn;
}

export function setSmsDnsLookupForTests(lookupFn) {
  customDnsLookup = lookupFn;
}

export function setSmsHttpRequestForTests(requestFn) {
  customHttpRequest = requestFn;
}

/**
 * Normalize and validate a phone number to strict E.164 format (e.g. +919876543210).
 * Returns null if the input cannot be normalized to valid E.164.
 */
export function normalizeE164Phone(rawPhone, defaultCountryCode = "") {
  if (typeof rawPhone !== "string" && typeof rawPhone !== "number") {
    return null;
  }

  const cleaned = String(rawPhone).trim();
  if (!cleaned) return null;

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

function ipv4ToUint32(ipv4) {
  const parts = ipv4.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return null;
  }
  return (
    ((parts[0] << 24) >>> 0) +
    ((parts[1] << 16) >>> 0) +
    ((parts[2] << 8) >>> 0) +
    (parts[3] >>> 0)
  );
}

function isNonPublicIpv4(ipv4) {
  const ipNum = ipv4ToUint32(ipv4);
  if (ipNum === null) return true;

  const blockedCidrs = [
    [0x00000000, 0xff000000], // 0.0.0.0/8 (unspecified)
    [0x0a000000, 0xff000000], // 10.0.0.0/8 (RFC1918)
    [0x64400000, 0xffc00000], // 100.64.0.0/10 (CGNAT)
    [0x7f000000, 0xff000000], // 127.0.0.0/8 (loopback)
    [0xa9fe0000, 0xffff0000], // 169.254.0.0/16 (link-local & cloud metadata)
    [0xac100000, 0xfff00000], // 172.16.0.0/12 (RFC1918)
    [0xc0000000, 0xffffff00], // 192.0.0.0/24 (IETF protocol)
    [0xc0000200, 0xffffff00], // 192.0.2.0/24 (TEST-NET-1)
    [0xc0a80000, 0xffff0000], // 192.168.0.0/16 (RFC1918)
    [0xc6120000, 0xfffe0000], // 198.18.0.0/15 (benchmarking)
    [0xc6336400, 0xffffff00], // 198.51.100.0/24 (TEST-NET-2)
    [0xcb007100, 0xffffff00], // 203.0.113.0/24 (TEST-NET-3)
    [0xe0000000, 0xf0000000], // 224.0.0.0/4 (multicast)
    [0xf0000000, 0xf0000000], // 240.0.0.0/4 (reserved / broadcast)
  ];

  return blockedCidrs.some(([network, mask]) => ((ipNum & mask) >>> 0) === network);
}

function expandIpv6ToWords(rawIpv6) {
  const addr = String(rawIpv6 || "").split("%")[0].toLowerCase();
  if (!addr) return null;

  const halves = addr.split("::");
  if (halves.length > 2) return null;

  const parseSegment = (seg) => {
    if (!seg) return [];
    const tokens = seg.split(":");
    const words = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        if (i !== tokens.length - 1) return null;
        const v4 = ipv4ToUint32(tok);
        if (v4 === null) return null;
        words.push((v4 >>> 16) & 0xffff, v4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(tok)) return null;
        words.push(parseInt(tok, 16));
      }
    }
    return words;
  };

  const left = parseSegment(halves[0]);
  if (!left) return null;

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseSegment(halves[1]);
  if (!right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...Array(missing).fill(0), ...right];
}

export function isPrivateOrNonPublicIp(rawIp) {
  const cleaned = String(rawIp || "").replace(/^\[|\]$/g, "").trim();
  const family = net.isIP(cleaned);
  if (family === 4) {
    return isNonPublicIpv4(cleaned);
  }
  if (family === 6) {
    const words = expandIpv6ToWords(cleaned);
    if (!words) return true;

    const allZeroExceptLast = words.slice(0, 7).every((w) => w === 0);
    if (allZeroExceptLast && (words[7] === 0 || words[7] === 1)) {
      return true; // :: (unspecified) or ::1 (loopback)
    }

    // IPv4-mapped IPv6 ::ffff:0:0/96
    const isV4Mapped =
      words[0] === 0 &&
      words[1] === 0 &&
      words[2] === 0 &&
      words[3] === 0 &&
      words[4] === 0 &&
      words[5] === 0xffff;
    if (isV4Mapped) {
      const v4 = `${(words[6] >> 8) & 0xff}.${words[6] & 0xff}.${(words[7] >> 8) & 0xff}.${words[7] & 0xff}`;
      return isNonPublicIpv4(v4);
    }

    // NAT64 64:ff9b::/96
    if (words[0] === 0x0064 && words[1] === 0xff9b && words[2] === 0 && words[3] === 0 && words[4] === 0 && words[5] === 0) {
      return true;
    }

    if ((words[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 (ULA)
    if ((words[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 (link-local)
    if ((words[0] & 0xff00) === 0xff00) return true; // ff00::/8 (multicast)

    return false;
  }
  return true;
}

function isBlockedHostnameLiteral(hostname) {
  const host = String(hostname || "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".arpa")
  ) {
    return true;
  }
  if (net.isIP(host)) {
    return isPrivateOrNonPublicIp(host);
  }
  return false;
}

export function validateSmsWebhookUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { valid: false, reason: "SMS_PROVIDER_NOT_CONFIGURED" };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: "SMS_WEBHOOK_INVALID" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "SMS_WEBHOOK_CREDENTIALS_FORBIDDEN" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: "SMS_WEBHOOK_INVALID" };
  }
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    return { valid: false, reason: "SMS_WEBHOOK_HTTPS_REQUIRED" };
  }

  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return { valid: false, reason: "SMS_WEBHOOK_INVALID_PORT" };
    }
    if (process.env.NODE_ENV === "production" && portNum !== 443) {
      return { valid: false, reason: "SMS_WEBHOOK_INVALID_PORT" };
    }
    if (portNum < 1024 && portNum !== 80 && portNum !== 443) {
      return { valid: false, reason: "SMS_WEBHOOK_INVALID_PORT" };
    }
  }

  if (isBlockedHostnameLiteral(parsed.hostname)) {
    return { valid: false, reason: "SMS_WEBHOOK_BLOCKED_HOST" };
  }

  return { valid: true, url: parsed.toString(), parsed };
}

async function resolvePinnedAddress(hostname) {
  const cleanHost = String(hostname || "").replace(/^\[|\]$/g, "");
  const ipFamily = net.isIP(cleanHost);
  if (ipFamily) {
    if (isPrivateOrNonPublicIp(cleanHost)) {
      return { ok: false, reason: "SMS_WEBHOOK_BLOCKED_HOST" };
    }
    return { ok: true, address: cleanHost, family: ipFamily };
  }

  const lookupFn =
    customDnsLookup || ((host) => dns.lookup(host, { all: true }));
  const dnsTimeoutMs =
    Number(process.env.SMS_DNS_TIMEOUT_MS) || DEFAULT_DNS_TIMEOUT_MS;

  let timer;
  try {
    const records = await Promise.race([
      lookupFn(cleanHost),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error("DNS resolution timed out");
          err.code = "SMS_DNS_TIMEOUT";
          reject(err);
        }, dnsTimeoutMs);
      }),
    ]);

    if (!Array.isArray(records) || records.length === 0) {
      return { ok: false, reason: "SMS_DNS_RESOLUTION_FAILED" };
    }

    for (const rec of records) {
      if (!rec?.address || isPrivateOrNonPublicIp(rec.address)) {
        return { ok: false, reason: "SMS_WEBHOOK_BLOCKED_HOST" };
      }
    }

    return {
      ok: true,
      address: records[0].address,
      family: records[0].family || net.isIP(records[0].address) || 4,
    };
  } catch (err) {
    return {
      ok: false,
      reason:
        err?.code === "SMS_DNS_TIMEOUT"
          ? "SMS_DNS_TIMEOUT"
          : "SMS_DNS_RESOLUTION_FAILED",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sendPinnedWebhookRequest({ parsed, pinned, headers, body, timeoutMs }) {
  const requester =
    customHttpRequest ||
    (parsed.protocol === "https:" ? https.request : http.request);

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };

    const req = requester(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: "POST",
        headers: {
          ...headers,
          "Content-Length": Buffer.byteLength(body),
        },
        servername: parsed.hostname,
        // Pin connection to the exact already-validated IP (prevents DNS rebinding)
        lookup: (_host, opts, cb) => {
          if (typeof opts === "function") {
            return opts(null, pinned.address, pinned.family);
          }
          if (opts?.all) {
            return cb(null, [{ address: pinned.address, family: pinned.family }]);
          }
          return cb(null, pinned.address, pinned.family);
        },
      },
      (res) => {
        const statusCode = res.statusCode || 0;
        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          return finish(resolve, {
            statusCode,
            redirectBlocked: true,
            bodyText: "",
          });
        }

        const chunks = [];
        let totalBytes = 0;

        res.on("data", (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_WEBHOOK_RESPONSE_BYTES) {
            res.destroy();
            return finish(resolve, {
              statusCode,
              oversized: true,
              bodyText: "",
            });
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          finish(resolve, {
            statusCode,
            bodyText: Buffer.concat(chunks).toString("utf8"),
          });
        });

        res.on("error", (err) => finish(reject, err));
      },
    );

    req.setTimeout(timeoutMs, () => {
      const err = new Error("SMS webhook request timed out");
      err.code = "SMS_TIMEOUT";
      req.destroy(err);
    });

    req.on("error", (err) => finish(reject, err));
    req.write(body);
    req.end();
  });
}

function isConfirmedWebhookPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return false;
  }
  if (payload.success === false || payload.delivered === false || payload.error) {
    return false;
  }
  return (
    payload.success === true ||
    payload.delivered === true ||
    typeof payload.messageId === "string" ||
    typeof payload.id === "string"
  );
}

/**
 * Reusable SMS provider interface for Mobile OTP delivery.
 * Note: Resend does not support SMS delivery. Configure SMS_PROVIDER="webhook"
 * with an HTTPS SMS_WEBHOOK_URL (and optional SMS_WEBHOOK_TOKEN) or plug in a
 * provider adapter implementing this contract.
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
    const urlCheck = validateSmsWebhookUrl(webhookUrl);
    if (!urlCheck.valid) {
      console.warn(`[SMS] Webhook configuration rejected (${urlCheck.reason}).`);
      return {
        delivered: false,
        provider: "webhook",
        reason: urlCheck.reason,
      };
    }

    const pinned = await resolvePinnedAddress(urlCheck.parsed.hostname);
    if (!pinned.ok) {
      console.warn(`[SMS] Webhook DNS/IP validation failed (${pinned.reason}).`);
      return {
        delivered: false,
        provider: "webhook",
        reason: pinned.reason,
      };
    }

    const timeoutMs =
      Number(process.env.SMS_WEBHOOK_TIMEOUT_MS) || DEFAULT_WEBHOOK_TIMEOUT_MS;
    const headers = {
      "Content-Type": "application/json",
    };
    if (process.env.SMS_WEBHOOK_TOKEN?.trim()) {
      headers.Authorization = `Bearer ${process.env.SMS_WEBHOOK_TOKEN.trim()}`;
    }

    const body = JSON.stringify({
      to: normalizedPhone,
      message: `Your CodeX verification code is ${otp}. Valid for ${expiryMinutes} minutes.`,
      purpose: "otp_verification",
    });

    try {
      const result = await sendPinnedWebhookRequest({
        parsed: urlCheck.parsed,
        pinned,
        headers,
        body,
        timeoutMs,
      });

      if (result.redirectBlocked) {
        return {
          delivered: false,
          provider: "webhook",
          reason: "SMS_REDIRECT_BLOCKED",
        };
      }
      if (result.oversized) {
        return {
          delivered: false,
          provider: "webhook",
          reason: "SMS_RESPONSE_TOO_LARGE",
        };
      }
      if (result.statusCode < 200 || result.statusCode >= 300) {
        console.error(
          `[SMS] Webhook delivery failed for ${maskPhoneNumber(normalizedPhone)}: HTTP ${result.statusCode}`,
        );
        return {
          delivered: false,
          provider: "webhook",
          reason: "SMS_DELIVERY_FAILED",
          error: `HTTP ${result.statusCode}`,
        };
      }

      let payload;
      try {
        payload = JSON.parse(result.bodyText);
      } catch {
        return {
          delivered: false,
          provider: "webhook",
          reason: "SMS_INVALID_RESPONSE",
        };
      }

      if (!isConfirmedWebhookPayload(payload)) {
        return {
          delivered: false,
          provider: "webhook",
          reason: "SMS_DELIVERY_UNCONFIRMED",
        };
      }

      return {
        delivered: true,
        provider: "webhook",
        messageId: payload.messageId || payload.id || null,
      };
    } catch (err) {
      const isTimeout = err?.code === "SMS_TIMEOUT" || err?.name === "AbortError";
      console.error(
        `[SMS] Webhook ${isTimeout ? "timeout" : "request error"} for ${maskPhoneNumber(normalizedPhone)}:`,
        err.message,
      );
      return {
        delivered: false,
        provider: "webhook",
        reason: isTimeout ? "SMS_TIMEOUT" : "SMS_REQUEST_ERROR",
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
