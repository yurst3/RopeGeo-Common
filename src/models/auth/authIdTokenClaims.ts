import { parseEmail, parseCognitoSub, requireObject } from './fieldValidation';
import { parseRole, ROLE_CLAIM, type Role } from './roles';

export type AuthIdTokenClaimsJson = {
    sub: string;
    email: string;
    role: Role;
};

function decodeBase64Url(encoded: string): string {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4);
    const binary = atob(base64);
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** Reads JWT claims without verifying the signature. */
export function decodeJwtPayload(token: string): Record<string, unknown> {
    if (typeof token !== 'string' || token.trim() === '') {
        throw new Error('ID token must be a non-empty string');
    }
    const parts = token.split('.');
    if (parts.length !== 3 || parts[1] == null || parts[1] === '') {
        throw new Error('ID token must be a JWT with three parts');
    }
    let payload: unknown;
    try {
        payload = JSON.parse(decodeBase64Url(parts[1]));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`ID token payload is invalid: ${message}`);
    }
    return requireObject(payload, 'ID token payload');
}

export class AuthIdTokenClaims {
    constructor(
        public readonly sub: string,
        public readonly email: string,
        public readonly role: Role,
    ) {
        parseCognitoSub(sub);
        parseEmail(email);
        parseRole(role);
    }

    toJSON(): AuthIdTokenClaimsJson {
        return { sub: this.sub, email: this.email, role: this.role };
    }

    static fromJSON(value: unknown): AuthIdTokenClaims {
        const obj = requireObject(value, 'AuthIdTokenClaims');
        return new AuthIdTokenClaims(
            parseCognitoSub(obj.sub),
            parseEmail(obj.email),
            parseRole(obj[ROLE_CLAIM] ?? obj.role),
        );
    }

    static fromIdToken(idToken: string): AuthIdTokenClaims {
        return AuthIdTokenClaims.fromJSON(decodeJwtPayload(idToken));
    }
}
