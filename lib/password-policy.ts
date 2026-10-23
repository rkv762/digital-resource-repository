// FR-1.7: minimum 12 characters, mixing letters, numbers and symbols.
const MIN_LENGTH = 12;
const LETTER_RE = /[A-Za-z]/;
const NUMBER_RE = /[0-9]/;
const SYMBOL_RE = /[^A-Za-z0-9]/;

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
}

export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const errors: string[] = [];

  if (password.length < MIN_LENGTH) {
    errors.push(`Password must be at least ${MIN_LENGTH} characters long.`);
  }
  if (!LETTER_RE.test(password)) {
    errors.push('Password must contain at least one letter.');
  }
  if (!NUMBER_RE.test(password)) {
    errors.push('Password must contain at least one number.');
  }
  if (!SYMBOL_RE.test(password)) {
    errors.push('Password must contain at least one symbol.');
  }

  return { valid: errors.length === 0, errors };
}
