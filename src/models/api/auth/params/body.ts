import { requireObject } from '../../../auth/fieldValidation';

export function parseRequestBody(body: unknown, label: string): Record<string, unknown> {
    if (typeof body === 'string') {
        try {
            return requireObject(JSON.parse(body) as unknown, label);
        } catch (err) {
            if (err instanceof SyntaxError) {
                throw new Error(`${label} must be valid JSON`);
            }
            throw err;
        }
    }
    return requireObject(body, label);
}

export function optionalField(
    obj: Record<string, unknown>,
    key: string,
): unknown {
    return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}
