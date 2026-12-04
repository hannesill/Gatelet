import { describe, it, expect } from 'vitest';
import { applyResponsePolicy } from '../../src/mcp/response-filter.js';

describe('applyResponsePolicy', () => {
  // ── Field filtering: denied_fields ─────────────────────────────────

  it('denied_fields removes listed top-level fields from an object', () => {
    const result = applyResponsePolicy(
      { title: 'Meeting', attendees: ['a@b.com'], description: 'Notes', start: '10:00' },
      { denied_fields: ['attendees', 'description'] },
    );
    expect(result).toEqual({ title: 'Meeting', start: '10:00' });
  });

  it('denied_fields with empty array keeps all fields', () => {
    const data = { title: 'Meeting', attendees: ['a@b.com'] };
    const result = applyResponsePolicy(data, { denied_fields: [] });
    expect(result).toEqual(data);
  });

  it('denied_fields recurses into nested objects', () => {
    const data = { outer: { attendees: ['a@b.com'], title: 'Inner' }, title: 'Outer' };
    const result = applyResponsePolicy(data, { denied_fields: ['attendees'] });
    // 'attendees' is removed at all levels
    expect(result).toEqual({ outer: { title: 'Inner' }, title: 'Outer' });
  });

  // ── Field filtering: allowed_fields ────────────────────────────────

  it('allowed_fields keeps only listed top-level fields', () => {
    const result = applyResponsePolicy(
      { title: 'Meeting', attendees: ['a@b.com'], description: 'Notes', start: '10:00' },
      { allowed_fields: ['title', 'start'] },
    );
    expect(result).toEqual({ title: 'Meeting', start: '10:00' });
  });

  it('allowed_fields with empty array removes all fields', () => {
    const result = applyResponsePolicy(
      { title: 'Meeting', start: '10:00' },
      { allowed_fields: [] },
    );
    expect(result).toEqual({});
  });

  it('allowed_fields recurses into nested objects applying same filter at every level', () => {
    const data = {
      event: { title: 'Meeting', secret: 'abc', nested: { title: 'Inner', secret: 'def' } },
      title: 'Outer',
      secret: 'top-level',
    };
    const result = applyResponsePolicy(data, { allowed_fields: ['title', 'event'] });
    // allowed_fields applies the SAME field list at every nesting level.
    // Inside 'event', only 'title' and 'event' are kept -- 'secret' and 'nested' are stripped.
    // This is flat field-name filtering, not path-based filtering.
    expect(result).toEqual({
      event: { title: 'Meeting' },
      title: 'Outer',
    });
  });

  // ── Field filtering: arrays ────────────────────────────────────────

  it('applies field filtering to each element of an array result', () => {
    const data = [
      { title: 'Event 1', secret: 'abc', start: '10:00' },
      { title: 'Event 2', secret: 'def', start: '11:00' },
    ];
    const result = applyResponsePolicy(data, { denied_fields: ['secret'] });
    expect(result).toEqual([
      { title: 'Event 1', start: '10:00' },
      { title: 'Event 2', start: '11:00' },
    ]);
  });

  // ── Primitives pass through ────────────────────────────────────────

  it('primitives pass through field filtering unchanged', () => {
    expect(applyResponsePolicy('hello', { denied_fields: ['x'] })).toBe('hello');
    expect(applyResponsePolicy(42, { allowed_fields: ['x'] })).toBe(42);
    expect(applyResponsePolicy(null, { denied_fields: ['x'] })).toBe(null);
    expect(applyResponsePolicy(true, { allowed_fields: ['x'] })).toBe(true);
  });

  // ── No config returns result unchanged ─────────────────────────────

  it('returns result unchanged when no policy fields are configured', () => {
    const data = { title: 'Meeting', attendees: ['a@b.com'] };
    const result = applyResponsePolicy(data, {});
    expect(result).toEqual(data);
  });

  // ── Redact patterns ────────────────────────────────────────────────

  it('redacts phone numbers in top-level string values', () => {
    const result = applyResponsePolicy(
      { name: 'John', phone: 'Call me at 555-123-4567' },
      { redact_patterns: [{ pattern: '\\b\\d{3}[-.]?\\d{3}[-.]?\\d{4}\\b', replace: '[PHONE]' }] },
    );
    expect(result).toEqual({ name: 'John', phone: 'Call me at [PHONE]' });
  });

  it('redacts patterns in nested object string values (recursive)', () => {
    const data = {
      event: {
        organizer: {
          contact: 'Reach me at 555-123-4567',
        },
      },
    };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '\\b\\d{3}[-.]?\\d{3}[-.]?\\d{4}\\b', replace: '[PHONE]' }],
    });
    expect(result).toEqual({
      event: { organizer: { contact: 'Reach me at [PHONE]' } },
    });
  });

  it('redacts patterns in strings inside arrays', () => {
    const data = {
      messages: [
        { text: 'Call 555-111-2222' },
        { text: 'No phone here' },
        { text: 'Also 555-333-4444' },
      ],
    };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{3}-\\d{4}\\b', replace: '[PHONE]' }],
    });
    expect(result).toEqual({
      messages: [
        { text: 'Call [PHONE]' },
        { text: 'No phone here' },
        { text: 'Also [PHONE]' },
      ],
    });
  });

  it('applies multiple patterns in sequence', () => {
    const result = applyResponsePolicy(
      { info: 'Phone: 555-123-4567, Email: user@example.com' },
      {
        redact_patterns: [
          { pattern: '\\b\\d{3}-\\d{3}-\\d{4}\\b', replace: '[PHONE]' },
          { pattern: '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}', replace: '[EMAIL]' },
        ],
      },
    );
    expect(result).toEqual({ info: 'Phone: [PHONE], Email: [EMAIL]' });
  });

  it('non-matching text is unchanged', () => {
    const data = { text: 'Nothing sensitive here' };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{2}-\\d{4}\\b', replace: '[SSN]' }],
    });
    expect(result).toEqual(data);
  });

  it('non-string values (numbers, booleans, null) are unchanged by redaction', () => {
    const data = { count: 42, active: true, ref: null, name: 'test 555-123-4567' };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{3}-\\d{4}\\b', replace: '[PHONE]' }],
    });
    expect(result).toEqual({ count: 42, active: true, ref: null, name: 'test [PHONE]' });
  });

  it('empty redact_patterns array does nothing', () => {
    const data = { text: 'Hello 555-123-4567' };
    const result = applyResponsePolicy(data, { redact_patterns: [] });
    expect(result).toEqual(data);
  });

  it('invalid regex is silently skipped (defense-in-depth)', () => {
    const data = { text: 'Hello world' };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '[invalid(', replace: 'X' }],
    });
    expect(result).toEqual({ text: 'Hello world' });
  });

  it('redact_patterns applies case-insensitively (gi flags)', () => {
    const data = { text: 'SSN: 123-45-6789 and ssn: 987-65-4321' };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{2}-\\d{4}\\b', replace: '[SSN]' }],
    });
    expect(result).toEqual({ text: 'SSN: [SSN] and ssn: [SSN]' });
  });

  it('redact_patterns replaces all occurrences in a single string (global flag)', () => {
    const data = { text: 'Call 555-111-2222 or 555-333-4444' };
    const result = applyResponsePolicy(data, {
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{3}-\\d{4}\\b', replace: '[PHONE]' }],
    });
    expect(result).toEqual({ text: 'Call [PHONE] or [PHONE]' });
  });

  // ── Combined behavior ──────────────────────────────────────────────

  it('field filtering + redact patterns together', () => {
    const data = {
      title: 'Meeting with John',
      attendees: ['john@example.com'],
      description: 'Call 555-123-4567 for details',
      location: 'Room 42',
    };
    const result = applyResponsePolicy(data, {
      denied_fields: ['attendees'],
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{3}-\\d{4}\\b', replace: '[PHONE]' }],
    });
    expect(result).toEqual({
      title: 'Meeting with John',
      description: 'Call [PHONE] for details',
      location: 'Room 42',
    });
  });

  it('array of objects with denied_fields and redact_patterns', () => {
    const data = [
      { title: 'Event 1', secret: 'abc', note: 'Call 555-111-2222' },
      { title: 'Event 2', secret: 'def', note: 'No phone' },
    ];
    const result = applyResponsePolicy(data, {
      denied_fields: ['secret'],
      redact_patterns: [{ pattern: '\\b\\d{3}-\\d{3}-\\d{4}\\b', replace: '[PHONE]' }],
    });
    expect(result).toEqual([
      { title: 'Event 1', note: 'Call [PHONE]' },
      { title: 'Event 2', note: 'No phone' },
    ]);
  });
});
