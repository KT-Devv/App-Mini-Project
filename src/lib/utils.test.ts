import { describe, expect, it } from 'vitest';
import { displayName, formatBytes, greeting, initials } from './utils';

describe('utils', () => {
  it('formats bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB');
  });

  it('builds initials', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('kofi')).toBe('K');
    expect(initials('jane.doe@x.com')).toBe('JD');
    expect(initials(null)).toBe('?');
  });

  it('picks a greeting by hour', () => {
    expect(greeting(new Date(2026, 0, 1, 8))).toBe('Good morning');
    expect(greeting(new Date(2026, 0, 1, 14))).toBe('Good afternoon');
    expect(greeting(new Date(2026, 0, 1, 20))).toBe('Good evening');
  });

  it('falls back to the email name', () => {
    expect(displayName({ username: '', email: 'sam@uni.edu' })).toBe('sam');
    expect(displayName({ username: 'Sam' })).toBe('Sam');
    expect(displayName(null)).toBe('Unknown user');
  });
});
