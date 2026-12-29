import { describe, it, expect } from '@jest/globals';
import { AuthSession } from '../../../src/models/auth/authSession';

const VALID = {
    idToken: 'id',
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: '2026-01-01T00:00:00.000Z',
};

describe('AuthSession', () => {
    it('round-trips JSON and reports expiry', () => {
        const session = AuthSession.fromJSON(VALID);
        expect(session.toJSON()).toEqual(VALID);
        expect(AuthSession.fromResult(VALID).accessToken).toBe('access');
        expect(session.isExpired(Date.parse('2025-12-31T23:59:59.000Z'))).toBe(false);
        expect(session.isExpired(Date.parse('2026-01-01T00:00:00.000Z'))).toBe(true);
        expect(session.isExpired()).toBe(true);
    });

    it('normalizes expiresAt through fromJSON', () => {
        expect(AuthSession.fromJSON({ ...VALID, expiresAt: '2026-01-01' }).expiresAt).toBe(
            new Date(Date.parse('2026-01-01')).toISOString(),
        );
    });

    it('rejects empty tokens, invalid timestamps, and non-objects', () => {
        expect(() => AuthSession.fromJSON(null)).toThrow('AuthSession must be an object');
        expect(() => new AuthSession('  ', 'access', 'refresh', VALID.expiresAt)).toThrow('idToken');
        expect(() => AuthSession.fromJSON({ ...VALID, accessToken: '' })).toThrow('accessToken');
        expect(() => AuthSession.fromJSON({ ...VALID, refreshToken: 1 })).toThrow('refreshToken');
        expect(() => AuthSession.fromJSON({ ...VALID, expiresAt: '' })).toThrow(
            'expiresAt must be an ISO-8601 timestamp string',
        );
        expect(() => AuthSession.fromJSON({ ...VALID, expiresAt: 'not-a-date' })).toThrow(
            'ISO-8601 timestamp',
        );
    });
});
