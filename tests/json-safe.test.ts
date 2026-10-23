import { describe, expect, it } from 'vitest';
import { toJsonSafe } from '../lib/json-safe';

// Regression test: a ContentItem with its `files` relation included (any
// route under app/api/content, app/api/items, app/api/gallery) crashed with
// a 500 the moment a real ContentFile row existed, because
// `ContentFile.sizeBytes` is a Prisma BigInt column and NextResponse.json's
// underlying JSON.stringify throws on a raw bigint. Every DRAFT-only item
// (no files yet) masked this until the first real upload reached a
// workflow queue.
describe('toJsonSafe', () => {
  it('converts a top-level bigint to a string', () => {
    expect(toJsonSafe(123n)).toBe('123');
  });

  it('converts a bigint nested inside an object', () => {
    expect(toJsonSafe({ sizeBytes: 456n, name: 'x' })).toEqual({ sizeBytes: '456', name: 'x' });
  });

  it('converts a bigint nested inside an array of objects (the files relation shape)', () => {
    const input = { id: '1', files: [{ id: 'f1', sizeBytes: 789n }, { id: 'f2', sizeBytes: 0n }] };
    expect(toJsonSafe(input)).toEqual({ id: '1', files: [{ id: 'f1', sizeBytes: '789' }, { id: 'f2', sizeBytes: '0' }] });
  });

  it('leaves Dates, null, and ordinary values untouched', () => {
    const date = new Date('2026-01-01T00:00:00.000Z');
    expect(toJsonSafe({ date, n: null, s: 'x', num: 5 })).toEqual({ date, n: null, s: 'x', num: 5 });
  });

  it('round-trips through JSON.stringify without throwing (the actual failure mode)', () => {
    const input = { items: [{ id: '1', files: [{ sizeBytes: 999999999999n }] }] };
    expect(() => JSON.stringify(toJsonSafe(input))).not.toThrow();
  });
});
