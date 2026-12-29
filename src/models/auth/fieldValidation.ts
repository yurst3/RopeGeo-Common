/** Cognito user pool default: 8+ chars with upper, lower, number, and symbol. */
export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONFIRMATION_CODE_REGEX = /^\d{6}$/;
const COGNITO_SUB_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COGNITO_SYMBOL_REGEX = /[\^$*.[\]{}()?"!@#%&/\\,><':;|_~`+=-]/;

export function parseEmail(value: unknown): string {
    if (typeof value !== 'string') {
        throw new Error(`Email must be a string, got: ${typeof value}`);
    }
    const email = value.trim();
    if (email === '' || !EMAIL_REGEX.test(email)) {
        throw new Error(`Email must be a valid email address, got: ${JSON.stringify(value)}`);
    }
    return email;
}

export function parsePassword(value: unknown): string {
    if (typeof value !== 'string') {
        throw new Error(`Password must be a string, got: ${typeof value}`);
    }
    if (value.length < PASSWORD_MIN_LENGTH) {
        throw new Error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    }
    if (!/[A-Z]/.test(value)) {
        throw new Error('Password must contain an uppercase letter');
    }
    if (!/[a-z]/.test(value)) {
        throw new Error('Password must contain a lowercase letter');
    }
    if (!/[0-9]/.test(value)) {
        throw new Error('Password must contain a number');
    }
    if (!COGNITO_SYMBOL_REGEX.test(value)) {
        throw new Error('Password must contain a symbol');
    }
    return value;
}

export function parseConfirmationCode(value: unknown): string {
    if (typeof value !== 'string') {
        throw new Error(`Confirmation code must be a string, got: ${typeof value}`);
    }
    const code = value.trim();
    if (!CONFIRMATION_CODE_REGEX.test(code)) {
        throw new Error('Confirmation code must be a 6-digit code');
    }
    return code;
}

export function parseCognitoSub(value: unknown): string {
    if (typeof value !== 'string') {
        throw new Error(`User id must be a string, got: ${typeof value}`);
    }
    const sub = value.trim();
    if (!COGNITO_SUB_REGEX.test(sub)) {
        throw new Error(`User id must be a Cognito sub UUID, got: ${JSON.stringify(value)}`);
    }
    return sub;
}

export function parseNonEmptyString(value: unknown, label: string): string {
    if (typeof value !== 'string') {
        throw new Error(`${label} must be a string, got: ${typeof value}`);
    }
    const trimmed = value.trim();
    if (trimmed === '') {
        throw new Error(`${label} must be a non-empty string`);
    }
    return trimmed;
}

export function requireObject(value: unknown, label: string): Record<string, unknown> {
    if (value == null || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${label} must be an object`);
    }
    return value as Record<string, unknown>;
}
