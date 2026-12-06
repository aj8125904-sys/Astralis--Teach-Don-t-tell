/**
 * Shared authentication & credential validation policy for ASTRALIS.
 * Used identically on client forms and Express API routes.
 */

export const MIN_PASSWORD_LENGTH = 4;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Strict email validation:
 * - Single "@" separating local and domain parts
 * - Valid local part without leading/trailing or consecutive dots
 * - Domain with at least one dot, valid host labels, and alphabetic TLD >= 2 chars
 */
export function isValidEmailAddress(rawEmail: string): boolean {
  const email = rawEmail.trim();
  if (!email || email.length > 160 || /\s/.test(email)) return false;

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (local.length === 0 || local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;

  if (domain.length < 4 || domain.length > 253) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;

  const tld = labels[labels.length - 1];
  if (!/^[a-zA-Z]{2,24}$/.test(tld)) return false;

  for (const label of labels) {
    if (label.length === 0 || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
    if (!/^[a-zA-Z0-9-]+$/.test(label)) return false;
  }

  return true;
}

export function validatePasswordInput(rawPassword: string): { valid: boolean; error?: string } {
  if (!rawPassword || rawPassword.trim().length === 0) {
    return { valid: false, error: 'Enter a password to protect your learner account.' };
  }
  if (rawPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  if (rawPassword.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true };
}

export function validateAuthCredentials(params: {
  mode: 'register' | 'login';
  displayName?: string;
  email: string;
  password: string;
}): {
  valid: boolean;
  nameError?: string;
  emailError?: string;
  passwordError?: string;
} {
  let nameError: string | undefined;
  let emailError: string | undefined;
  let passwordError: string | undefined;

  if (params.mode === 'register') {
    const cleanName = (params.displayName || '').trim();
    if (cleanName.length < 2) {
      nameError = 'Enter your full learner name (at least 2 characters).';
    } else if (cleanName.length > 80) {
      nameError = 'Learner name must be 80 characters or fewer.';
    }
  }

  if (!params.email.trim()) {
    emailError = 'Enter your valid email address.';
  } else if (!isValidEmailAddress(params.email)) {
    emailError = 'Please enter a valid email address (for example, name@gmail.com).';
  }

  const pwdCheck = validatePasswordInput(params.password);
  if (!pwdCheck.valid) {
    passwordError = pwdCheck.error;
  }

  return {
    valid: !nameError && !emailError && !passwordError,
    nameError,
    emailError,
    passwordError,
  };
}
