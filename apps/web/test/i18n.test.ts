import { describe, expect, it } from 'vitest';
import { webDictionaries } from '@/lib/i18n';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, path));
    } else {
      expect(typeof v, `Expected string at ${path}`).toBe('string');
      expect((v as string).trim().length, `Empty translation at ${path}`).toBeGreaterThan(0);
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('Web i18n dictionaries', () => {
  it('has identical translation keys and non-empty strings in EN and CS', () => {
    const enKeys = collectKeys(webDictionaries.en as unknown as Record<string, unknown>);
    const csKeys = collectKeys(webDictionaries.cs as unknown as Record<string, unknown>);
    expect(csKeys).toEqual(enKeys);
  });
});
