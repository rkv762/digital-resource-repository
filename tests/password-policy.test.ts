import { describe, expect, it } from 'vitest';
import { validatePasswordPolicy } from '../lib/password-policy';

describe('password policy (FR-1.7)', () => {
  it('accepts a password with 12+ chars, a letter, a number and a symbol', () => {
    expect(validatePasswordPolicy('Correct-Horse9!').valid).toBe(true);
  });

  it('rejects a password shorter than 12 characters', () => {
    const result = validatePasswordPolicy('Ab1!');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('12 characters'))).toBe(true);
  });

  it('rejects a password missing a symbol', () => {
    const result = validatePasswordPolicy('LettersAndNumbers123');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('symbol'))).toBe(true);
  });

  it('rejects a password missing a number', () => {
    const result = validatePasswordPolicy('OnlyLettersAndSymbol!!');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('number'))).toBe(true);
  });

  it('rejects a password missing a letter', () => {
    const result = validatePasswordPolicy('123456789012!!');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('letter'))).toBe(true);
  });

  it('reports every violated rule at once', () => {
    const result = validatePasswordPolicy('abc');
    expect(result.errors.length).toBeGreaterThan(1);
  });
});
