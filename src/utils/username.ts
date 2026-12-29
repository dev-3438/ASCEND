export interface UsernameValidation {
  normalized: string;
  error: string | null;
}

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

/** Single source of truth for username rules (profile + onboarding). */
export function validateUsername(raw: string): UsernameValidation {
  const normalized = raw.trim();
  if (normalized.length < USERNAME_MIN_LENGTH) {
    return { normalized, error: `Username must be at least ${USERNAME_MIN_LENGTH} characters.` };
  }
  if (normalized.length > USERNAME_MAX_LENGTH) {
    return { normalized, error: `Username must be at most ${USERNAME_MAX_LENGTH} characters.` };
  }
  if (!/^[A-Za-z0-9_]+$/.test(normalized)) {
    return { normalized, error: 'Use letters, numbers and underscores only.' };
  }
  if (!/[A-Za-z]/.test(normalized)) {
    return { normalized, error: 'Username must include at least one letter.' };
  }
  if (normalized.startsWith('_') || normalized.endsWith('_')) {
    return { normalized, error: 'Username cannot start or end with an underscore.' };
  }
  return { normalized, error: null };
}

export function isValidUsername(raw: string): boolean {
  return validateUsername(raw).error === null;
}
