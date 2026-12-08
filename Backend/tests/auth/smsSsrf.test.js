import { EventEmitter } from 'events';
import {
  isPrivateOrNonPublicIp,
  sendMobileOTP,
  setSmsDnsLookupForTests,
  setSmsHttpRequestForTests,
  validateSmsWebhookUrl,
} from '../../src/services/sms.service.js';

function createMockRequester({ statusCode = 200, body = '{"success":true,"messageId":"m1"}', delayMs = 0, captureLookup = null }) {
  return (options, onResponse) => {
    const req = new EventEmitter();
    req.setTimeout = (ms, cb) => {
      req._timeoutMs = ms;
      req._onTimeout = cb;
    };
    req.destroy = (err) => {
      if (err) req.emit('error', err);
    };
    req.write = () => {};
    req.end = () => {
      if (captureLookup && typeof options.lookup === 'function') {
        options.lookup(options.hostname, {}, (err, addr, fam) => {
          captureLookup({ err, addr, fam, servername: options.servername });
        });
      }
      setTimeout(() => {
        if (delayMs > (req._timeoutMs || 15000) && req._onTimeout) {
          req._onTimeout();
          return;
        }
        const res = new EventEmitter();
        res.statusCode = statusCode;
        res.resume = () => {};
        res.destroy = () => {};
        onResponse(res);
        if (body !== null) {
          res.emit('data', Buffer.from(body));
        }
        res.emit('end');
      }, Math.min(delayMs, 20));
    };
    return req;
  };
}

describe('SMS Webhook SSRF & Response Validation Security Tests', () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedProvider = process.env.SMS_PROVIDER;
  const savedWebhookUrl = process.env.SMS_WEBHOOK_URL;
  const savedTimeout = process.env.SMS_WEBHOOK_TIMEOUT_MS;
  const savedDnsTimeout = process.env.SMS_DNS_TIMEOUT_MS;

  afterEach(() => {
    setSmsDnsLookupForTests(null);
    setSmsHttpRequestForTests(null);
    process.env.NODE_ENV = savedNodeEnv;
    if (savedProvider === undefined) delete process.env.SMS_PROVIDER;
    else process.env.SMS_PROVIDER = savedProvider;
    if (savedWebhookUrl === undefined) delete process.env.SMS_WEBHOOK_URL;
    else process.env.SMS_WEBHOOK_URL = savedWebhookUrl;
    if (savedTimeout === undefined) delete process.env.SMS_WEBHOOK_TIMEOUT_MS;
    else process.env.SMS_WEBHOOK_TIMEOUT_MS = savedTimeout;
    if (savedDnsTimeout === undefined) delete process.env.SMS_DNS_TIMEOUT_MS;
    else process.env.SMS_DNS_TIMEOUT_MS = savedDnsTimeout;
  });

  it('blocks all non-public IPv4, IPv6, and IPv4-mapped IPv6 addresses', () => {
    const blockedIps = [
      '127.0.0.1',
      '127.0.0.2',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.1',
      '172.31.255.254',
      '192.168.1.1',
      '169.254.169.254',
      '0.0.0.0',
      '100.64.0.1',
      '224.0.0.1',
      '::1',
      '::',
      'fc00::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:169.254.169.254',
      '::ffff:10.0.0.1',
    ];
    for (const ip of blockedIps) {
      expect(isPrivateOrNonPublicIp(ip)).toBe(true);
    }

    expect(isPrivateOrNonPublicIp('8.8.8.8')).toBe(false);
    expect(isPrivateOrNonPublicIp('2606:4700:4700::1111')).toBe(false);
  });

  it('validates webhook URL protocol, credentials, ports, and production HTTPS', () => {
    expect(validateSmsWebhookUrl('not-a-url').valid).toBe(false);
    expect(validateSmsWebhookUrl('https://user:pass@sms.example.com/send').reason).toBe(
      'SMS_WEBHOOK_CREDENTIALS_FORBIDDEN',
    );
    expect(validateSmsWebhookUrl('https://sms.example.com:22/send').reason).toBe(
      'SMS_WEBHOOK_INVALID_PORT',
    );
    expect(validateSmsWebhookUrl('https://[::ffff:127.0.0.1]/send').reason).toBe(
      'SMS_WEBHOOK_BLOCKED_HOST',
    );

    process.env.NODE_ENV = 'production';
    expect(validateSmsWebhookUrl('http://sms.example.com/send').reason).toBe(
      'SMS_WEBHOOK_HTTPS_REQUIRED',
    );
    expect(validateSmsWebhookUrl('https://sms.example.com/send').valid).toBe(true);
  });

  it('blocks private/mixed DNS results, DNS failures, and DNS timeouts', async () => {
    process.env.SMS_PROVIDER = 'webhook';
    process.env.SMS_WEBHOOK_URL = 'https://sms.example.com/send';

    // Public hostname resolving to private IPv4
    setSmsDnsLookupForTests(async () => [{ address: '127.0.0.2', family: 4 }]);
    const res1 = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(res1.delivered).toBe(false);
    expect(res1.reason).toBe('SMS_WEBHOOK_BLOCKED_HOST');

    // Public hostname resolving to private IPv6
    setSmsDnsLookupForTests(async () => [{ address: 'fd00::1', family: 6 }]);
    const res2 = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(res2.delivered).toBe(false);
    expect(res2.reason).toBe('SMS_WEBHOOK_BLOCKED_HOST');

    // Mixed public + private DNS answers must be rejected
    setSmsDnsLookupForTests(async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '169.254.169.254', family: 4 },
    ]);
    const res3 = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(res3.delivered).toBe(false);
    expect(res3.reason).toBe('SMS_WEBHOOK_BLOCKED_HOST');

    // DNS lookup failure
    setSmsDnsLookupForTests(async () => {
      throw new Error('ENOTFOUND');
    });
    const res4 = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(res4.delivered).toBe(false);
    expect(res4.reason).toBe('SMS_DNS_RESOLUTION_FAILED');

    // Slow DNS timeout
    process.env.SMS_DNS_TIMEOUT_MS = '20';
    setSmsDnsLookupForTests(
      () => new Promise((resolve) => setTimeout(() => resolve([{ address: '93.184.216.34', family: 4 }]), 100)),
    );
    const res5 = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(res5.delivered).toBe(false);
    expect(res5.reason).toBe('SMS_DNS_TIMEOUT');
  });

  it('pins validated IP against DNS rebinding, blocks redirects, rejects oversized/unconfirmed responses, and accepts valid HTTPS provider', async () => {
    process.env.SMS_PROVIDER = 'webhook';
    process.env.SMS_WEBHOOK_URL = 'https://sms.example.com/send';
    setSmsDnsLookupForTests(async () => [{ address: '93.184.216.34', family: 4 }]);

    // Redirect blocked (302)
    setSmsHttpRequestForTests(createMockRequester({ statusCode: 302, body: '' }));
    const redirRes = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(redirRes.delivered).toBe(false);
    expect(redirRes.reason).toBe('SMS_REDIRECT_BLOCKED');

    // Oversized body (>64KB)
    setSmsHttpRequestForTests(
      createMockRequester({ statusCode: 200, body: 'x'.repeat(70 * 1024) }),
    );
    const bigRes = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(bigRes.delivered).toBe(false);
    expect(bigRes.reason).toBe('SMS_RESPONSE_TOO_LARGE');

    // Malformed JSON on 200
    setSmsHttpRequestForTests(createMockRequester({ statusCode: 200, body: 'OK' }));
    const badJson = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(badJson.delivered).toBe(false);
    expect(badJson.reason).toBe('SMS_INVALID_RESPONSE');

    // Arbitrary 200 {} without confirmation
    setSmsHttpRequestForTests(createMockRequester({ statusCode: 200, body: '{}' }));
    const unconfirmed = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(unconfirmed.delivered).toBe(false);
    expect(unconfirmed.reason).toBe('SMS_DELIVERY_UNCONFIRMED');

    // Valid response + verifies pinned lookup IP & TLS servername
    let capturedPin = null;
    setSmsHttpRequestForTests(
      createMockRequester({
        statusCode: 200,
        body: '{"success":true,"messageId":"sms_ok_1"}',
        captureLookup: (pin) => {
          capturedPin = pin;
        },
      }),
    );
    const okRes = await sendMobileOTP({ phoneNumber: '+919876543210', otp: '123456' });
    expect(okRes.delivered).toBe(true);
    expect(okRes.messageId).toBe('msg_1'.replace('msg_1', 'sms_ok_1'));
    expect(capturedPin).toEqual({
      err: null,
      addr: '93.184.216.34',
      fam: 4,
      servername: 'sms.example.com',
    });
  });
});
