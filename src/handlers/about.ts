/**
 * About endpoint — the installed app version plus the newest version
 * published on GitHub.
 *
 * The installed version comes from `package.json` bundled at build time, so
 * it works even when the `version_metadata` binding is absent (one-click
 * deploys deliberately omit that binding). The GitHub side is queried
 * server-side so the browser never hits the API rate limit directly:
 *
 *   1. `releases/latest` — the intended source once releases are cut.
 *   2. `tags?per_page=1` — first tag if a release was not created.
 *   3. `package.json` on `main` — the public repo's declared version, so the
 *      check still works before the first release exists.
 *
 * Any upstream failure degrades to `latest: null`; the panel still renders
 * the author, project link and QR code.
 */

import type { Context } from 'hono';
import type { Env } from '../types';
import pkg from '../../package.json';
import { isNewerVersion, normalizeVersion } from '../utils/version';

export const PROJECT_URL = 'https://github.com/ituff/cfrss';

const LATEST_RELEASE_URL = 'https://api.github.com/repos/ituff/cfrss/releases/latest';
const LATEST_TAG_URL = 'https://api.github.com/repos/ituff/cfrss/tags?per_page=1';
const MAIN_PACKAGE_URL = 'https://raw.githubusercontent.com/ituff/cfrss/main/package.json';

/** Upstream responses are cached at the edge for an hour to stay well under GitHub's limit. */
const UPSTREAM_CACHE_TTL_SECONDS = 3600;
const UPSTREAM_TIMEOUT_MS = 5000;

export interface LatestVersionInfo {
  /** Normalized version, e.g. "0.2.0" (no leading `v`). */
  version: string;
  /** Where a user can read about / download that version. */
  url: string;
  /** ISO 8601 publish time when the source provides one. */
  publishedAt: string | null;
}

export interface AboutInfo {
  /** Version declared in the deployed repository's package.json. */
  currentVersion: string;
  /** Newest version found on GitHub, or null when it cannot be determined. */
  latest: LatestVersionInfo | null;
  /** True when latest is numerically newer than current; null when unknown. */
  updateAvailable: boolean | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'cfrss',
      },
      cf: { cacheTtl: UPSTREAM_CACHE_TTL_SECONDS, cacheEverything: true },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    } as RequestInit);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchLatestVersion(): Promise<LatestVersionInfo | null> {
  const release = asRecord(await fetchJson(LATEST_RELEASE_URL));
  const releaseTag = asString(release?.tag_name);
  if (release && releaseTag) {
    return {
      version: normalizeVersion(releaseTag),
      url: asString(release.html_url) ?? `${PROJECT_URL}/releases/latest`,
      publishedAt: asString(release.published_at),
    };
  }

  const tags = await fetchJson(LATEST_TAG_URL);
  if (Array.isArray(tags)) {
    const tag = asString(asRecord(tags[0])?.name);
    if (tag) {
      return {
        version: normalizeVersion(tag),
        url: `${PROJECT_URL}/releases/tag/${encodeURIComponent(tag)}`,
        publishedAt: null,
      };
    }
  }

  const mainPackage = asRecord(await fetchJson(MAIN_PACKAGE_URL));
  const mainVersion = asString(mainPackage?.version);
  if (mainVersion) {
    return {
      version: normalizeVersion(mainVersion),
      url: PROJECT_URL,
      publishedAt: null,
    };
  }

  return null;
}

/** GET /api/about */
export async function handleGetAbout(c: Context<{ Bindings: Env }>) {
  const currentVersion = normalizeVersion(pkg.version);
  const latest = await fetchLatestVersion();

  const info: AboutInfo = {
    currentVersion,
    latest,
    updateAvailable: latest ? isNewerVersion(latest.version, currentVersion) : null,
  };

  return c.json(info);
}
