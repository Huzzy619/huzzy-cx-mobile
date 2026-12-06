/**
 * Error shape and message extraction. Ported from huzzy-cx/src/lib/api.ts @ 8429c77
 * (ApiError, errorMessage, humanizeField). Field-level mapping for forms comes in M02 (MOB-CMP-62).
 */
export class ApiError extends Error {
  status: number;
  /** The parsed error body, for routes that explain themselves (e.g. a 409 publish gate). */
  body: unknown;
  /** Server request id when present, shown as a support code (MOB-CMP-43). */
  requestId: string | null;

  constructor(status: number, message: string, body: unknown = null, requestId: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.requestId = requestId;
  }
}

function humanizeField(field: string) {
  const text = field.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The best human sentence in an API error body; `fallback` when there is none. */
export function errorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const record = body as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message) return record.message;
  if (typeof record.detail === 'string' && record.detail) return record.detail;
  // Ninja validation errors arrive as `detail: [{ loc, msg }]`.
  if (Array.isArray(record.detail)) {
    const messages = record.detail
      .map((item) => {
        if (!item || typeof item !== 'object') return '';
        const { msg, loc } = item as { msg?: unknown; loc?: unknown };
        if (typeof msg !== 'string') return '';
        const field = Array.isArray(loc) ? String(loc[loc.length - 1] ?? '') : '';
        const clean = msg.replace(/^value is not a valid email address:\s*/i, '').replace(/^Value error,\s*/i, '');
        return field && !['body', 'payload'].includes(field) ? `${humanizeField(field)}: ${clean}` : clean;
      })
      .filter(Boolean);
    if (messages.length) return messages.join(' ');
  }
  return fallback;
}

const STATUS_FALLBACK: Record<number, string> = {
  401: 'Your session has ended. Sign in again.',
  403: "You don't have access to this.",
  404: "We couldn't find that.",
  426: 'A newer version of Kora is required.',
  429: 'Too many attempts. Try again shortly.',
};

export function fallbackFor(status: number): string {
  if (STATUS_FALLBACK[status]) return STATUS_FALLBACK[status];
  return status >= 500 ? 'Something went wrong on our side. Try again.' : 'Request failed.';
}
