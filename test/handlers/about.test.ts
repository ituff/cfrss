/**
 * About endpoint tests.
 *
 * The handler queries GitHub server-side and falls back through three sources
 * (latest release → first tag → package.json on main) before giving up. These
 * tests pin each fallback plus the "upstream down" path, because the About
 * panel must never fail just because GitHub is unreachable.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { env } from 'cloudflare:test';
import app from '../../src/index';
import pkg from '../../package.json';
import { setupTestDatabase } from '../setup';
import type { Env } from '../../src/types';

const TEST_ENV: Env = {
  DB: null as unknown as D1Database,
  ENCRYPTION_KEY: 'test-encryption-key-32bytes-long!',
  AUTH_TOKEN: 'test-auth-token',
};

const CURRENT_VERSION = pkg.version.replace(/^v/i, '');

function makeRequest(path: string, withAuth = true): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (withAuth) headers.Authorization = 'Bearer test-auth-token';
  return new Request(`http://localhost${path}`, { method: 'GET', headers });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Stub fetch by URL: every URL not listed returns 404. */
function stubFetch(routes: Record<string, () => Response | Promise<Response>>) {
  const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const key = Object.keys(routes).find((needle) => url.includes(needle));
    return key ? routes[key]() : jsonResponse({ message: 'Not Found' }, 404);
  });
  vi.stubGlobal('fetch', mockFetch);
  return mockFetch;
}

describe('About API', () => {
  beforeEach(async () => {
    TEST_ENV.DB = env.DB;
    await setupTestDatabase(env.DB);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports the installed version and the latest GitHub release', async () => {
    const mockFetch = stubFetch({
      '/releases/latest': () =>
        jsonResponse({
          tag_name: 'v9.9.9',
          html_url: 'https://github.com/ituff/cfrss/releases/tag/v9.9.9',
          published_at: '2026-12-20T08:00:00Z',
        }),
    });

    const res = await app.fetch(makeRequest('/api/about'), TEST_ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      currentVersion: CURRENT_VERSION,
      latest: {
        version: '9.9.9',
        url: 'https://github.com/ituff/cfrss/releases/tag/v9.9.9',
        publishedAt: '2026-12-20T08:00:00Z',
      },
      updateAvailable: true,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('reports no update when the release matches the installed version', async () => {
    stubFetch({
      '/releases/latest': () =>
        jsonResponse({ tag_name: `v${CURRENT_VERSION}`, html_url: 'https://example.com/release' }),
    });

    const res = await app.fetch(makeRequest('/api/about'), TEST_ENV);
    const body = (await res.json()) as { updateAvailable: boolean | null };
    expect(body.updateAvailable).toBe(false);
  });

  it('falls back to the first tag when no release exists yet', async () => {
    const mockFetch = stubFetch({
      '/tags': () => jsonResponse([{ name: 'v0.3.0' }]),
    });

    const res = await app.fetch(makeRequest('/api/about'), TEST_ENV);
    expect(await res.json()).toEqual({
      currentVersion: CURRENT_VERSION,
      latest: {
        version: '0.3.0',
        url: 'https://github.com/ituff/cfrss/releases/tag/v0.3.0',
        publishedAt: null,
      },
      updateAvailable: true,
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('falls back to package.json on main when there is no release or tag', async () => {
    const mockFetch = stubFetch({
      'raw.githubusercontent.com/ituff/cfrss/main/package.json': () =>
        jsonResponse({ name: 'cfrss', version: '0.3.0' }),
    });

    const res = await app.fetch(makeRequest('/api/about'), TEST_ENV);
    expect(await res.json()).toEqual({
      currentVersion: CURRENT_VERSION,
      latest: {
        version: '0.3.0',
        url: 'https://github.com/ituff/cfrss',
        publishedAt: null,
      },
      updateAvailable: true,
    });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('degrades to latest: null when GitHub is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    const res = await app.fetch(makeRequest('/api/about'), TEST_ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      currentVersion: CURRENT_VERSION,
      latest: null,
      updateAvailable: null,
    });
  });

  it('does not claim an update when the tag is not a numeric version', async () => {
    stubFetch({
      '/releases/latest': () => jsonResponse({ tag_name: 'nightly' }),
    });

    const res = await app.fetch(makeRequest('/api/about'), TEST_ENV);
    const body = (await res.json()) as { latest: { version: string }; updateAvailable: boolean | null };
    expect(body.latest.version).toBe('nightly');
    expect(body.updateAvailable).toBeNull();
  });

  it('requires authentication', async () => {
    const res = await app.fetch(makeRequest('/api/about', false), TEST_ENV);
    expect(res.status).toBe(401);
  });
});
