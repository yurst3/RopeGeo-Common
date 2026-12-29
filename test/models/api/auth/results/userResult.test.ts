import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import { UserResult } from '../../../../../src/models/api/auth/results/userResult';
import { User } from '../../../../../src/models/user/user';
import { sampleUser } from '../fixtures';

describe('UserResult', () => {
    it('round-trips a User through the response body', () => {
        const user = sampleUser();
        const result = new UserResult(user);
        expect(result.resultType).toBe(ResultType.User);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.User,
            result: user.toJSON(),
        });
        const parsed = UserResult.fromResult(user.toJSON());
        expect(parsed.result).toBeInstanceOf(User);
        expect(parsed.result.displayName).toBe('User 1');
        expect(parsed.result.toJSON()).toEqual(user.toJSON());
    });

    it('parses through Result.fromResponseBody after parser registration', () => {
        const parsed = Result.fromResponseBody(new UserResult(sampleUser()).toResponseBody());
        expect(parsed).toBeInstanceOf(UserResult);
        expect(parsed.result).toBeInstanceOf(User);
    });

    it('rejects incomplete user payloads', () => {
        expect(() => UserResult.fromResult(null)).toThrow('User must be an object');
        expect(() => UserResult.fromResult({ id: sampleUser().id })).toThrow();
    });
});
