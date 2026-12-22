/**
 * AboutPanel — author, project link, WeChat official account QR code and a
 * version check against the newest version published on GitHub.
 *
 * Data comes from `GET /api/about`: the installed version is read from the
 * deployed repository's package.json, the GitHub lookup happens server-side.
 * Author / link / QR are static and render even when the request fails.
 */

import { t, onLanguageChange } from '../../services/i18n.js';
import { getAboutInfo, type AboutInfo } from '../../services/api.js';

const PROJECT_URL = 'https://github.com/ituff/cfrss';
const LICENSE_URL = `${PROJECT_URL}/blob/main/LICENSE`;
const QRCODE_URL = '/images/wechat-qrcode.jpg';

type LoadState = 'loading' | 'ready' | 'error';

export class AboutPanel {
  private element: HTMLElement;
  private unsubscribe: (() => void) | null = null;
  private state: LoadState = 'loading';
  private info: AboutInfo | null = null;
  private destroyed = false;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'about-panel';

    this.unsubscribe = onLanguageChange(() => this.render());
    this.render();
    void this.load();
  }

  getElement(): HTMLElement {
    return this.element;
  }

  destroy(): void {
    this.destroyed = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private async load(): Promise<void> {
    try {
      const info = await getAboutInfo();
      if (this.destroyed) return;
      this.info = info;
      this.state = 'ready';
    } catch {
      if (this.destroyed) return;
      this.state = 'error';
    }
    this.render();
  }

  private render(): void {
    if (this.destroyed) return;

    this.element.replaceChildren();
    this.element.appendChild(this.hint(t('about_tagline')));

    if (this.state === 'loading') {
      this.element.appendChild(this.hint(t('loading')));
      return;
    }

    if (this.state === 'error' || !this.info) {
      this.element.appendChild(this.hint(t('about_load_failed')));
    } else {
      this.renderVersions(this.info);
    }

    this.element.appendChild(this.row(t('about_author'), t('about_author_name')));
    this.element.appendChild(this.row(t('about_project'), this.link(PROJECT_URL, t('about_project_link'))));
    this.element.appendChild(this.row(t('about_license'), this.link(LICENSE_URL, t('about_license_name'))));
    this.element.appendChild(this.renderWechat());
  }

  private renderVersions(info: AboutInfo): void {
    const current = this.row(t('about_current_version'), info.currentVersion, true);
    this.element.appendChild(current);

    if (!info.latest) {
      this.element.appendChild(this.row(t('about_latest_version'), t('about_version_unknown')));
      return;
    }

    const value = document.createElement('span');
    value.className = 'about-panel__value';
    value.appendChild(this.link(info.latest.url, info.latest.version));

    if (info.updateAvailable === true) {
      value.appendChild(this.badge(t('about_update_available'), 'about-panel__badge--new'));
    } else if (info.updateAvailable === false) {
      value.appendChild(this.badge(t('about_up_to_date'), 'about-panel__badge--ok'));
    }

    const rowEl = document.createElement('div');
    rowEl.className = 'about-panel__row';
    const keyEl = document.createElement('span');
    keyEl.className = 'about-panel__key';
    keyEl.textContent = t('about_latest_version');
    rowEl.appendChild(keyEl);
    rowEl.appendChild(value);
    this.element.appendChild(rowEl);
  }

  private renderWechat(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'about-panel__wechat';

    const qr = document.createElement('img');
    qr.className = 'about-panel__qrcode';
    qr.src = QRCODE_URL;
    qr.alt = t('about_wechat_alt');
    qr.width = 132;
    qr.height = 132;
    qr.loading = 'lazy';

    const text = document.createElement('div');
    text.className = 'about-panel__wechat-text';

    const title = document.createElement('div');
    title.className = 'about-panel__wechat-title';
    title.textContent = t('about_wechat_title');

    const desc = document.createElement('div');
    desc.className = 'about-panel__wechat-desc';
    desc.textContent = t('about_wechat_desc');

    text.appendChild(title);
    text.appendChild(desc);
    wrap.appendChild(qr);
    wrap.appendChild(text);
    return wrap;
  }

  private row(key: string, value: string | HTMLElement, mono = false): HTMLElement {
    const rowEl = document.createElement('div');
    rowEl.className = 'about-panel__row';

    const keyEl = document.createElement('span');
    keyEl.className = 'about-panel__key';
    keyEl.textContent = key;

    const valueEl = document.createElement('span');
    valueEl.className = mono ? 'about-panel__value about-panel__value--mono' : 'about-panel__value';
    if (typeof value === 'string') {
      valueEl.textContent = value;
    } else {
      valueEl.appendChild(value);
    }

    rowEl.appendChild(keyEl);
    rowEl.appendChild(valueEl);
    return rowEl;
  }

  private link(href: string, label: string): HTMLAnchorElement {
    const anchor = document.createElement('a');
    anchor.className = 'about-panel__link';
    anchor.href = href;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = label;
    return anchor;
  }

  private badge(label: string, modifier: string): HTMLElement {
    const badge = document.createElement('span');
    badge.className = `about-panel__badge ${modifier}`;
    badge.textContent = label;
    return badge;
  }

  private hint(text: string): HTMLElement {
    const hint = document.createElement('p');
    hint.className = 'about-panel__hint';
    hint.textContent = text;
    return hint;
  }
}
