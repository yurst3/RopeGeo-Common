import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import { AuthSessionResult } from '../../../../../src/models/api/auth/results/authSessionResult';
import { AuthSession } from '../../../../../src/models/auth/authSession';

function sampleSession(): AuthSession {
    return new AuthSession('id', 'access', 'refresh', '2026-01-01T00:00:00.000Z');
}

describe('AuthSessionResult', () => {
    it('wraps a session and round-trips the response body', () => {
        const session = sampleSession();
        const result = new AuthSessionResult(session);
        expect(result.resultType).toBe(ResultType.AuthSession);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.AuthSession,
            result: session.toJSON(),
        });
        const parsed = AuthSessionResult.fromResult(session.toJSON());
        expect(parsed.result).toBeInstanceOf(AuthSession);
        expect(parsed.result.accessToken).toBe('access');
    });

    it('parses through Result.fromResponseBody after parser registration', () => {
        const body = new AuthSessionResult(sampleSession()).toResponseBody();
        const parsed = Result.fromResponseBody(body);
        expect(parsed).toBeInstanceOf(AuthSessionResult);
        expect(parsed.result).toBeInstanceOf(AuthSession);
    });

    it('rejects incomplete session payloads', () => {
        expect(() => AuthSessionResult.fromResult(null)).toThrow('AuthSession must be an object');
        expect(() => AuthSessionResult.fromResult({ idToken: 'id' })).toThrow('accessToken');
        expect(() =>
            AuthSessionResult.fromResult({
                idToken: 'id',
                accessToken: 'access',
                refreshToken: 'refresh',
                expiresAt: 'not-a-date',
            }),
        ).toThrow('ISO-8601');
    });
});
