import { describe, expect, it } from 'vitest';
import { isAssistantReadable } from './stream';

describe('isAssistantReadable', () => {
  it.each(['image/png', 'image/jpeg', 'application/pdf', 'text/plain', 'text/markdown', 'application/json'])('accepts %s', (t) => {
    expect(isAssistantReadable(t)).toBe(true);
  });
  it.each(['application/zip', 'video/mp4', 'image/svg+xml', 'application/vnd.ms-powerpoint'])('rejects %s', (t) => {
    expect(isAssistantReadable(t)).toBe(false);
  });
});
