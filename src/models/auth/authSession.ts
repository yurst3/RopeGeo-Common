import { parseNonEmptyString, requireObject } from './fieldValidation';

export type AuthSessionJson = {
    idToken: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: string;
};

function parseExpiresAt(value: unknown): string {
    if (typeof value !== 'string' || value.trim() === '') {
        throw new Error('expiresAt must be an ISO-8601 timestamp string');
    }
    const ms = Date.parse(value);
    if (Number.isNaN(ms)) {
        throw new Error(`expiresAt must be an ISO-8601 timestamp, got: ${JSON.stringify(value)}`);
    }
    return new Date(ms).toISOString();
}

export class AuthSession {
    constructor(
        public readonly idToken: string,
        public readonly accessToken: string,
        public readonly refreshToken: string,
        public readonly expiresAt: string,
    ) {
        parseNonEmptyString(idToken, 'idToken');
        parseNonEmptyString(accessToken, 'accessToken');
        parseNonEmptyString(refreshToken, 'refreshToken');
        parseExpiresAt(expiresAt);
    }

    isExpired(nowMs: number = Date.now()): boolean {
        return Date.parse(this.expiresAt) <= nowMs;
    }

    toJSON(): AuthSessionJson {
        return {
            idToken: this.idToken,
            accessToken: this.accessToken,
            refreshToken: this.refreshToken,
            expiresAt: this.expiresAt,
        };
    }

    static fromJSON(value: unknown): AuthSession {
        const obj = requireObject(value, 'AuthSession');
        return new AuthSession(
            parseNonEmptyString(obj.idToken, 'idToken'),
            parseNonEmptyString(obj.accessToken, 'accessToken'),
            parseNonEmptyString(obj.refreshToken, 'refreshToken'),
            parseExpiresAt(obj.expiresAt),
        );
    }

    static fromResult(value: unknown): AuthSession {
        return AuthSession.fromJSON(value);
    }
}
