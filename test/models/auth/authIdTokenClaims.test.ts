import { describe, it, expect, jest } from '@jest/globals';
import {
    AuthIdTokenClaims,
    decodeJwtPayload,
} from '../../../src/models/auth/authIdTokenClaims';

const SUB = '550e8400-e29b-41d4-a716-446655440000';

function jwt(payload: unknown): string {
    const encode = (value: unknown) =>
        Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8').toString(
            'base64url',
        );
    return `${encode({ alg: 'none' })}.${encode(payload)}.sig`;
}

describe('AuthIdTokenClaims', () => {
    it('decodes ID token claims without verifying the signature', () => {
        const claims = AuthIdTokenClaims.fromIdToken(
            jwt({ sub: SUB, email: 'user@example.com', role: 'admin' }),
        );
        expect(claims.toJSON()).toEqual({
            sub: SUB,
            email: 'user@example.com',
            role: 'admin',
        });
        expect(AuthIdTokenClaims.fromJSON(claims.toJSON()).role).toBe('admin');
    });

    it('reads the role claim from a decoded payload', () => {
        expect(decodeJwtPayload(jwt({ sub: SUB, email: 'user@example.com', role: 'user' })).role).toBe(
            'user',
        );
    });

    it('rejects empty tokens, malformed JWTs, and invalid claims', () => {
        expect(() => decodeJwtPayload('')).toThrow('non-empty string');
        expect(() => decodeJwtPayload(1 as unknown as string)).toThrow('non-empty string');
        expect(() => AuthIdTokenClaims.fromIdToken('not-a-jwt')).toThrow('three parts');
        expect(() => decodeJwtPayload('aaa..sig')).toThrow('three parts');
        expect(() => decodeJwtPayload(jwt('not-json'))).toThrow('payload is invalid');
        const parseSpy = jest.spyOn(JSON, 'parse').mockImplementation(() => {
            throw 'bad-payload';
        });
        try {
            expect(() => decodeJwtPayload(jwt({ sub: SUB }))).toThrow('payload is invalid: bad-payload');
        } finally {
            parseSpy.mockRestore();
        }
        expect(() => decodeJwtPayload(jwt(['not', 'an', 'object']))).toThrow(
            'ID token payload must be an object',
        );
        expect(() =>
            AuthIdTokenClaims.fromJSON({ sub: SUB, email: 'bad', role: 'user' }),
        ).toThrow('valid email');
        expect(() =>
            AuthIdTokenClaims.fromJSON({ sub: 'bad', email: 'user@example.com', role: 'user' }),
        ).toThrow('Cognito sub UUID');
        expect(() =>
            AuthIdTokenClaims.fromJSON({
                sub: SUB,
                email: 'user@example.com',
                role: 'owner',
            }),
        ).toThrow('Role must be');
        expect(() =>
            AuthIdTokenClaims.fromJSON({
                sub: SUB,
                email: 'user@example.com',
            }),
        ).toThrow('Role must be');
        expect(() => AuthIdTokenClaims.fromJSON(null)).toThrow('AuthIdTokenClaims must be an object');
    });
});
