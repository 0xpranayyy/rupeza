/**
 * Every synthetic address ends in this handle. It is not an NPCI-registered
 * handle, so a simulated address can never collide with a real person's.
 */
export const TEST_HANDLE = 'rupezatest';

const VPA_PATTERN = /^[a-z0-9][a-z0-9._-]{1,254}@[a-z][a-z0-9]{1,63}$/;
const LOCAL_PART = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function normalizeVpa(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidVpa(input: string): boolean {
  return VPA_PATTERN.test(normalizeVpa(input));
}

export function isTestVpa(input: string): boolean {
  return isValidVpa(input) && normalizeVpa(input).endsWith(`@${TEST_HANDLE}`);
}

export function isValidVpaName(input: string): boolean {
  return LOCAL_PART.test(normalizeVpa(input));
}
