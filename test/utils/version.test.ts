import { describe, it, expect } from 'vitest';
import {
  compareVersions,
  isNewerVersion,
  normalizeVersion,
  parseVersionParts,
} from '../../src/utils/version';

describe('version helpers', () => {
  it('normalizes leading v and whitespace', () => {
    expect(normalizeVersion(' v1.2.3 ')).toBe('1.2.3');
    expect(normalizeVersion('V2026.12.22')).toBe('2026.12.22');
    expect(normalizeVersion('0.2.0')).toBe('0.2.0');
  });

  it('parses dotted numeric versions and ignores pre-release/build metadata', () => {
    expect(parseVersionParts('1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersionParts('v2026.12.22')).toEqual([2026, 12, 22]);
    expect(parseVersionParts('1.2.3-rc1')).toEqual([1, 2, 3]);
    expect(parseVersionParts('1.2.3+build.5')).toEqual([1, 2, 3]);
  });

  it('returns null for non-numeric versions', () => {
    expect(parseVersionParts('latest')).toBeNull();
    expect(parseVersionParts('v1.2.x')).toBeNull();
    expect(parseVersionParts('')).toBeNull();
    expect(compareVersions('main', '1.0.0')).toBeNull();
    expect(isNewerVersion('nightly', '1.0.0')).toBeNull();
  });

  it('compares numerically rather than lexicographically', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('0.9.0', '0.10.0')).toBe(-1);
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);
    expect(compareVersions('v1.2.3', '1.2.3')).toBe(0);
  });

  it('treats missing trailing parts as zero', () => {
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.2.0', '1.2')).toBe(0);
    expect(compareVersions('1.2.1', '1.2')).toBe(1);
  });

  it('reports whether latest is newer than current', () => {
    expect(isNewerVersion('0.3.0', '0.2.0')).toBe(true);
    expect(isNewerVersion('0.2.0', '0.2.0')).toBe(false);
    expect(isNewerVersion('0.1.9', '0.2.0')).toBe(false);
  });
});
