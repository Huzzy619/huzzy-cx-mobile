import createClient, { type Middleware } from 'openapi-fetch';

import { ApiError, errorMessage, fallbackFor } from '@/api/errors';
import type { paths } from '@/api/schema';

/**
 * The one typed API client (MOB-ARCH-20). Types come from the generated `schema.d.ts`; never
 * hand-write request or response types (MOB-DEC-20).
 *
 * Middleware: client + device headers, correlation id, bearer token, one retry after a single-flight
 * refresh on 401 (MOB-SEC-07), and 426 → update-required (MOB-BE-03).
 */
export type UpgradeInfo = { min_version: string; store_url: string };

export type ApiClientOptions = {
  baseUrl: string;
  clientHeader: string;
  /** Extra headers on every request (device id and name). */
  extraHeaders?: () => Record<string, string>;
  /** Current access token, if any. */
  getAccessToken?: () => string | null;
  /** Active organisation for tenant routes (`/api/v1/{organisation_id}/…`), like web's tenantPath. */
  getOrganisationId?: () => string | null;
  /** Single-flight refresh; resolves true when a new access token is available. */
  refresh?: () => Promise<boolean>;
  onUpgradeRequired?: (info: UpgradeInfo) => void;
  fetch?: typeof globalThis.fetch;
};

export function correlationId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Auth endpoints never trigger a refresh-and-retry (a 401 there is the answer). */
const NO_RETRY = /\/api\/v1\/auth\/(login|refresh|logout|mfa\/|password\/|register|invitations)/;
const TENANT_SEGMENT = /\/api\/v1\/(?:\{organisation_id\}|%7Borganisation_id%7D)\//;

/** Fills the tenant segment the schema leaves as a literal `{organisation_id}`. */
export function withTenant(request: Request, organisationId: string | null | undefined): Request {
  if (!TENANT_SEGMENT.test(request.url)) return request;
  if (!organisationId) throw new Error('No active organisation for a tenant route.');
  const url = request.url.replace(TENANT_SEGMENT, `/api/v1/${encodeURIComponent(organisationId)}/`);
  return new Request(url, request);
}

/** Statuses whose Response must have no body. */
const NULL_BODY_STATUSES = [101, 204, 205, 304];

/** openapi-fetch only accepts a replacement response that is an instance of the global Response. */
async function asGlobalResponse(
  response: Pick<Response, 'status' | 'statusText' | 'headers' | 'arrayBuffer'>,
): Promise<Response> {
  if (response instanceof Response) return response;
  const body = NULL_BODY_STATUSES.includes(response.status) ? null : await response.arrayBuffer();
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

export function createApiClient(options: ApiClientOptions) {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  const client = createClient<paths>({ baseUrl: options.baseUrl, fetch: fetchImpl });
  const pending = new Map<string, Request>();

  const withAuth = (request: Request) => {
    const token = options.getAccessToken?.();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    else request.headers.delete('Authorization');
    return request;
  };

  const middleware: Middleware = {
    onRequest({ request: original, id }) {
      const request = withTenant(original, options.getOrganisationId?.());
      request.headers.set('X-Kora-Client', options.clientHeader);
      request.headers.set('X-Correlation-Id', correlationId());
      request.headers.set('Accept', 'application/json');
      for (const [key, value] of Object.entries(options.extraHeaders?.() ?? {})) request.headers.set(key, value);
      withAuth(request);
      // Keep a replayable copy in case this request needs one retry after a refresh.
      if (options.refresh && !NO_RETRY.test(request.url)) pending.set(id, request.clone());
      return request;
    },
    async onResponse({ request, response, id }) {
      const replay = pending.get(id);
      pending.delete(id);
      if (response.status === 426) {
        const body = (await response
          .clone()
          .json()
          .catch(() => null)) as UpgradeInfo | null;
        if (body) options.onUpgradeRequired?.({ min_version: body.min_version, store_url: body.store_url });
        return undefined;
      }
      // Returning nothing keeps the response as it is. Returning it would fail openapi-fetch's
      // `instanceof Response` check, because the device's fetch doesn't produce the global Response.
      if (response.status !== 401 || !replay || !options.refresh) return undefined;
      const refreshed = await options.refresh();
      if (!refreshed) return undefined;
      const retry = withAuth(replay);
      retry.headers.set('X-Correlation-Id', request.headers.get('X-Correlation-Id') ?? correlationId());
      return asGlobalResponse(await fetchImpl(retry));
    },
    onError({ id }) {
      pending.delete(id);
    },
  };

  client.use(middleware);
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * Unwraps an openapi-fetch result: returns `data`, or throws an ApiError with a human message.
 * Usage: `const me = unwrap(await api.GET('/api/v1/auth/me'))`.
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  const { data, error, response } = result;
  if (response.ok && data !== undefined) return data;
  if (response.ok && response.status === 204) return undefined as T;
  throw new ApiError(
    response.status,
    errorMessage(error, fallbackFor(response.status)),
    error ?? null,
    response.headers.get('X-Correlation-Id'),
  );
}
