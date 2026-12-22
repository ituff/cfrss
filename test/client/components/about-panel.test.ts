/**
 * AboutPanel — unit tests.
 * The Workers test pool has no DOM, so a minimal DOM stub is installed before
 * importing the component (same approach as tts-config-panel.test.ts).
 * Covers: version rows + update badge, static links, QR image, and the
 * degraded render when /api/about fails.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

class StubEl {
  tagName: string;
  className = '';
  textContent = '';
  src = '';
  alt = '';
  width = 0;
  height = 0;
  loading = '';
  href = '';
  target = '';
  rel = '';
  children: StubEl[] = [];

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  appendChild(child: StubEl): StubEl {
    this.children.push(child);
    return child;
  }

  replaceChildren(...nodes: StubEl[]): void {
    this.children = [...nodes];
  }

  find(pred: (el: StubEl) => boolean): StubEl | null {
    if (pred(this)) return this;
    for (const c of this.children) {
      const hit = c.find(pred);
      if (hit) return hit;
    }
    return null;
  }

  findAll(pred: (el: StubEl) => boolean): StubEl[] {
    const out: StubEl[] = [];
    if (pred(this)) out.push(this);
    for (const c of this.children) out.push(...c.findAll(pred));
    return out;
  }
}

type AboutPayload = {
  currentVersion: string;
  latest: { version: string; url: string; publishedAt: string | null } | null;
  updateAvailable: boolean | null;
};

let aboutResponse: AboutPayload;
let failAbout = false;

const doc = {
  createElement: (tag: string) => new StubEl(tag),
};

function installDom(): void {
  const stubFetch = (url: string) => {
    if (url === '/api/about') {
      if (failAbout) return Promise.resolve({ ok: false, status: 500, json: async () => ({ message: 'down' }) });
      return Promise.resolve({ ok: true, status: 200, json: async () => aboutResponse });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
  };

  (globalThis as unknown as { document: typeof doc }).document = doc;
  (globalThis as unknown as { window: unknown }).window = { fetch: stubFetch };
  (globalThis as unknown as { fetch: typeof stubFetch }).fetch = stubFetch;
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
}

async function loadPanel(): Promise<
  typeof import('../../../src/client/components/settings/AboutPanel')['AboutPanel']
> {
  const i18n = await import('../../../src/client/services/i18n');
  i18n.initI18n('zh');
  const mod = await import('../../../src/client/components/settings/AboutPanel');
  return mod.AboutPanel;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('AboutPanel', () => {
  beforeEach(() => {
    vi.resetModules();
    failAbout = false;
    aboutResponse = {
      currentVersion: '0.2.0',
      latest: { version: '0.3.0', url: 'https://github.com/ituff/cfrss/releases/tag/v0.3.0', publishedAt: null },
      updateAvailable: true,
    };
    installDom();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders installed version, latest version with update badge, author, links and QR', async () => {
    const AboutPanel = await loadPanel();
    const panel = new AboutPanel();
    const el = panel.getElement() as unknown as StubEl;
    await flush();

    const keys = el.findAll((e) => e.className.includes('about-panel__key')).map((e) => e.textContent);
    expect(keys).toEqual(['当前版本', 'GitHub 最新版本', '作者', '项目地址', '开源协议']);

    const values = el.findAll((e) => e.className.includes('about-panel__value')).map((e) => e.textContent);
    expect(values[0]).toBe('0.2.0');

    const latestLink = el.findAll((e) => e.tagName === 'A').find((a) => a.textContent === '0.3.0');
    expect(latestLink?.href).toBe('https://github.com/ituff/cfrss/releases/tag/v0.3.0');
    expect(latestLink?.target).toBe('_blank');
    expect(latestLink?.rel).toBe('noopener noreferrer');

    const badge = el.find((e) => e.className.includes('about-panel__badge--new'));
    expect(badge?.textContent).toBe('有新版本可用');

    const links = el.findAll((e) => e.tagName === 'A');
    expect(links.some((a) => a.href === 'https://github.com/ituff/cfrss' && a.textContent === 'github.com/ituff/cfrss')).toBe(true);
    expect(links.some((a) => a.href.endsWith('/blob/main/LICENSE') && a.textContent === 'GPL-3.0')).toBe(true);

    const qr = el.find((e) => e.tagName === 'IMG');
    expect(qr?.src).toBe('/images/wechat-qrcode.jpg');
    expect(qr?.alt).toContain('ONE生产力');
    expect(el.find((e) => e.className.includes('about-panel__wechat-title'))?.textContent).toBe('公众号：ONE生产力');
    const authorRow = el
      .findAll((e) => e.className.includes('about-panel__row'))
      .find((r) => r.findAll((c) => c.className.includes('about-panel__key')).some((k) => k.textContent === '作者'));
    const authorValue = authorRow?.findAll((c) => c.className.includes('about-panel__value'))[0];
    expect(authorValue?.textContent).toContain('猫叔');

    panel.destroy();
  });

  it('shows the up-to-date badge when versions match', async () => {
    aboutResponse = {
      currentVersion: '0.2.0',
      latest: { version: '0.2.0', url: 'https://github.com/ituff/cfrss', publishedAt: null },
      updateAvailable: false,
    };
    const AboutPanel = await loadPanel();
    const el = new AboutPanel().getElement() as unknown as StubEl;
    await flush();

    const badge = el.find((e) => e.className.includes('about-panel__badge--ok'));
    expect(badge?.textContent).toBe('已是最新');
    expect(el.find((e) => e.className.includes('about-panel__badge--new'))).toBeNull();
  });

  it('still renders author, links and QR when /api/about fails', async () => {
    failAbout = true;
    const AboutPanel = await loadPanel();
    const el = new AboutPanel().getElement() as unknown as StubEl;
    await flush();

    const hints = el.findAll((e) => e.className.includes('about-panel__hint')).map((h) => h.textContent);
    expect(hints).toContain('暂时无法获取版本信息');
    expect(el.findAll((e) => e.className.includes('about-panel__key')).length).toBe(3);
    expect(el.find((e) => e.tagName === 'IMG')?.src).toBe('/images/wechat-qrcode.jpg');
  });
});
