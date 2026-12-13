import { createApiClient, unwrap } from '@/api/client';
import { ApiError, errorMessage } from '@/api/errors';

function fakeFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  const calls: Request[] = [];
  const fetch = jest.fn(async (input: Request) => {
    calls.push(input);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

describe('createApiClient', () => {
  it('sends the client header, a correlation id and the bearer token', async () => {
    const { fetch, calls } = fakeFetch(200, { organisation_id: 'org-1', role: 'agent' });
    const client = createApiClient({
      baseUrl: 'http://api.test',
      clientHeader: 'mobile/0.1.0 (ios)',
      getAccessToken: () => 'tok',
      fetch,
    });

    const me = unwrap(await client.GET('/api/v1/auth/me'));

    expect(me.role).toBe('agent');
    const request = calls[0];
    expect(request.url).toBe('http://api.test/api/v1/auth/me');
    expect(request.headers.get('X-Kora-Client')).toBe('mobile/0.1.0 (ios)');
    expect(request.headers.get('X-Correlation-Id')).toMatch(/^m-/);
    expect(request.headers.get('Authorization')).toBe('Bearer tok');
  });

  it('omits Authorization without a token', async () => {
    const { fetch, calls } = fakeFetch(200, {});
    const client = createApiClient({ baseUrl: 'http://api.test', clientHeader: 'x', fetch });
    await client.GET('/api/v1/auth/me');
    expect(calls[0].headers.get('Authorization')).toBeNull();
  });

  it('throws an ApiError with the server message and request id', async () => {
    const { fetch } = fakeFetch(403, { message: 'Not allowed here.' }, { 'X-Correlation-Id': 'req-9' });
    const client = createApiClient({ baseUrl: 'http://api.test', clientHeader: 'x', fetch });

    let caught: unknown;
    try {
      unwrap(await client.GET('/api/v1/auth/me'));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(403);
    expect((caught as ApiError).message).toBe('Not allowed here.');
    expect((caught as ApiError).requestId).toBe('req-9');
  });

  it('falls back to a status sentence when the body has no message', async () => {
    const { fetch } = fakeFetch(500, {});
    const client = createApiClient({ baseUrl: 'http://api.test', clientHeader: 'x', fetch });
    expect.assertions(1);
    try {
      unwrap(await client.GET('/api/v1/auth/me'));
    } catch (error) {
      expect((error as ApiError).message).toBe('Something went wrong on our side. Try again.');
    }
  });
});

describe('errorMessage', () => {
  it('joins Ninja validation errors with field names', () => {
    const body = {
      detail: [
        { loc: ['body', 'payload', 'email'], msg: 'value is not a valid email address: bad' },
        { loc: ['body', 'payload'], msg: 'Value error, Password too short' },
      ],
    };
    expect(errorMessage(body, 'x')).toBe('Email: bad Password too short');
  });
});

describe('tenant routes', () => {
  it('fills /api/v1/{organisation_id}/ with the active organisation', async () => {
    const calls: Request[] = [];
    const fetch = jest.fn(async (input: Request) => {
      calls.push(input);
      return new Response(JSON.stringify({ name: 'Acme' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof globalThis.fetch;
    const client = createApiClient({
      baseUrl: 'http://api.test',
      clientHeader: 'x',
      getOrganisationId: () => 'org-7',
      fetch,
    });
    await client.GET('/api/v1/{organisation_id}/organisations/me');
    expect(calls[0].url).toBe('http://api.test/api/v1/org-7/organisations/me');
  });

  // On the device, fetch's responses are not instances of the global Response (React Native's
  // fetch polyfill), and openapi-fetch rejects a middleware result that fails `instanceof Response`.
  describe('with a fetch whose responses are not the global Response', () => {
    const foreignJson = (status: number, body: unknown) => asForeign(json(status, body));

    it('returns the data of an ordinary request', async () => {
      const fetch = jest.fn(async () => foreignJson(200, { role: 'owner' })) as unknown as typeof globalThis.fetch;
      const client = createApiClient({ baseUrl: 'http://api.test', clientHeader: 'x', fetch });

      const me = unwrap(await client.GET('/api/v1/auth/me'));

      expect(me.role).toBe('owner');
    });

    it('returns the retried data after a refresh', async () => {
      let token = 'old';
      const fetch = jest.fn(async (input: Request) =>
        input.headers.get('Authorization') === 'Bearer new'
          ? foreignJson(200, { role: 'owner' })
          : foreignJson(401, { detail: 'expired' }),
      ) as unknown as typeof globalThis.fetch;
      const client = createApiClient({
        baseUrl: 'http://api.test',
        clientHeader: 'x',
        getAccessToken: () => token,
        refresh: async () => {
          token = 'new';
          return true;
        },
        fetch,
      });

      const me = unwrap(await client.GET('/api/v1/auth/me'));

      expect(me.role).toBe('owner');
    });
  });
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Behaves like the response but is not an instance of the global Response. */
function asForeign(response: Response): Response {
  const foreign = new Proxy(
    {},
    {
      get: (_target, key) => {
        const value = Reflect.get(response, key, response);
        return typeof value === 'function' ? value.bind(response) : value;
      },
    },
  ) as Response;
  expect(foreign instanceof Response).toBe(false);
  return foreign;
}
