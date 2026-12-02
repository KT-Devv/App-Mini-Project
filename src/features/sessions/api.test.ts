import { describe, expect, it } from 'vitest';
import { sessionHostId, sessionStatus } from './api';

const now = new Date('2026-12-02T12:00:00Z').getTime();

describe('sessionStatus', () => {
  it('is live when active with no start time or a past one', () => {
    expect(sessionStatus({ is_active: true, scheduled_for: null }, now)).toBe('live');
    expect(sessionStatus({ is_active: true, scheduled_for: '2026-12-02T11:00:00Z' }, now)).toBe('live');
  });
  it('is scheduled when the start time is in the future', () => {
    expect(sessionStatus({ is_active: true, scheduled_for: '2026-12-03T09:00:00Z' }, now)).toBe('scheduled');
  });
  it('is ended when inactive', () => {
    expect(sessionStatus({ is_active: false, scheduled_for: null }, now)).toBe('ended');
  });
  it('prefers host_id over created_by', () => {
    expect(sessionHostId({ host_id: 'h', created_by: 'c' })).toBe('h');
    expect(sessionHostId({ host_id: null, created_by: 'c' })).toBe('c');
  });
});
