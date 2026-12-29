import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import { SessionInfo, SessionInfoResult } from '../../../../../src/models/api/auth/results/sessionInfoResult';
import { USER_ID } from '../fixtures';

describe('SessionInfo', () => {
    it('normalizes expiresAt to ISO-8601 and round-trips JSON', () => {
        const info = new SessionInfo(USER_ID, '2026-01-01T00:00:00.000Z');
        expect(info.toJSON()).toEqual({
            sub: USER_ID,
            expiresAt: '2026-01-01T00:00:00.000Z',
        });
        expect(SessionInfo.fromJSON(info.toJSON()).sub).toBe(USER_ID);
        expect(SessionInfo.fromJSON({ sub: USER_ID, expiresAt: '2026-01-01' }).expiresAt).toBe(
            new Date(Date.parse('2026-01-01')).toISOString(),
        );
    });

    it('rejects invalid subs, timestamps, and non-objects', () => {
        expect(() => new SessionInfo('bad', '2026-01-01T00:00:00.000Z')).toThrow('Cognito sub UUID');
        expect(() => new SessionInfo(USER_ID, '')).toThrow('ISO-8601 timestamp string');
        expect(() => new SessionInfo(USER_ID, 'not-a-date')).toThrow('ISO-8601 timestamp');
        expect(() => SessionInfo.fromJSON(null)).toThrow('SessionInfo must be an object');
    });
});

describe('SessionInfoResult', () => {
    it('round-trips the response body and Result parser', () => {
        const info = new SessionInfo(USER_ID, '2026-01-01T00:00:00.000Z');
        const result = new SessionInfoResult(info);
        expect(result.resultType).toBe(ResultType.SessionInfo);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.SessionInfo,
            result: info.toJSON(),
        });
        expect(SessionInfoResult.fromResult(info.toJSON()).result.sub).toBe(USER_ID);
        expect(Result.fromResponseBody(result.toResponseBody())).toBeInstanceOf(SessionInfoResult);
    });
});
