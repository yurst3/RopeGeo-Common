import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import { AdminUserResult } from '../../../../../src/models/api/auth/results/adminUserResult';
import { AdminUser } from '../../../../../src/models/user/adminUser';
import { sampleAdminUser } from '../fixtures';

describe('AdminUserResult', () => {
    it('round-trips AdminUser through the response body', () => {
        const admin = sampleAdminUser();
        const result = new AdminUserResult(admin);
        expect(result.resultType).toBe(ResultType.AdminUser);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.AdminUser,
            result: admin.toJSON(),
        });
        const parsed = AdminUserResult.fromResult(admin.toJSON());
        expect(parsed.result).toBeInstanceOf(AdminUser);
        expect(parsed.result.disabled).toBe(true);
        expect(parsed.result.user.displayName).toBe('User 1');
        expect(parsed.result.account.email).toBe('user@example.com');
    });

    it('parses through Result.fromResponseBody after parser registration', () => {
        const parsed = Result.fromResponseBody(new AdminUserResult(sampleAdminUser()).toResponseBody());
        expect(parsed).toBeInstanceOf(AdminUserResult);
    });

    it('rejects incomplete admin payloads', () => {
        expect(() => AdminUserResult.fromResult(null)).toThrow('AdminUser must be an object');
        expect(() => AdminUserResult.fromResult({ disabled: true })).toThrow();
    });
});
