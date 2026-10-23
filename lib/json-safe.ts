/**
 * Recursively converts any `bigint` to a string so the result can pass
 * through `JSON.stringify` (which `NextResponse.json` uses internally and
 * throws on a raw BigInt — "Do not know how to serialize a BigInt").
 *
 * `ContentFile.sizeBytes` (and any other BigInt Prisma column) is the
 * concrete case this exists for: any route that returns a ContentItem/
 * TechnologyListing with its `files` relation included must wrap the
 * response body in this before calling NextResponse.json, since Prisma
 * returns BigInt columns as native JS `bigint`, not `number`.
 */
export function toJsonSafe<T>(value: T): T {
  if (typeof value === 'bigint') {
    return value.toString() as unknown as T;
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toJsonSafe(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    result[key] = toJsonSafe(val);
  }
  return result as T;
}
