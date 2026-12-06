/**
 * Removes PII from anything we send to Sentry or analytics (MOB-ARCH-41, MOB-SEC-40):
 * emails, phone numbers, card / account-like digit runs, bearer and refresh tokens.
 * Pure so it is unit-tested without the SDK.
 */
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER = /\b(Bearer)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
// 7+ digits with optional separators: phone numbers, BVNs, account and card numbers.
const DIGIT_RUN = /\+?\d(?:[\s-]?\d){6,}/g;

const SENSITIVE_KEYS =
  /^(authorization|cookie|set-cookie|password|current_password|new_password|secret|otpauth_uri|token|access_token|refresh_token|temp_token|code|otp|email|phone|phone_number|full_name|name)$/i;

export function scrubText(text: string): string {
  return text
    .replace(BEARER, '$1 [token]')
    .replace(JWT, '[token]')
    .replace(EMAIL, '[email]')
    .replace(DIGIT_RUN, '[number]');
}

export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[depth]';
  if (typeof value === 'string') return scrubText(value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEYS.test(key) ? '[redacted]' : scrubValue(inner, depth + 1);
    }
    return out;
  }
  return value;
}
