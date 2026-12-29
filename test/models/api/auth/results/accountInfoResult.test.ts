import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import { AccountInfoResult } from '../../../../../src/models/api/auth/results/accountInfoResult';
import { AccountInfo } from '../../../../../src/models/user/accountInfo';
import { sampleAccount } from '../fixtures';

describe('AccountInfoResult', () => {
    it('round-trips AccountInfo through the response body', () => {
        const account = sampleAccount();
        const result = new AccountInfoResult(account);
        expect(result.resultType).toBe(ResultType.AccountInfo);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.AccountInfo,
            result: account.toJSON(),
        });
        const parsed = AccountInfoResult.fromResult(account.toJSON());
        expect(parsed.result).toBeInstanceOf(AccountInfo);
        expect(parsed.result.emailVerified).toBe(true);
        expect(parsed.result.linkedProviders).toEqual(['email', 'apple']);
    });

    it('parses through Result.fromResponseBody after parser registration', () => {
        const parsed = Result.fromResponseBody(new AccountInfoResult(sampleAccount()).toResponseBody());
        expect(parsed).toBeInstanceOf(AccountInfoResult);
    });

    it('rejects incomplete account payloads', () => {
        expect(() => AccountInfoResult.fromResult(null)).toThrow('AccountInfo must be an object');
        expect(() =>
            AccountInfoResult.fromResult({ email: 'user@example.com', emailVerified: true }),
        ).toThrow('linkedProviders must be an array');
    });
});
