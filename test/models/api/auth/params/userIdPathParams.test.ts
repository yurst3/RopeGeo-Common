import { describe, it, expect } from '@jest/globals';
import { UserIdPathParams } from '../../../../../src/models/api/auth/params/userIdPathParams';
import { USER_ID } from '../fixtures';

describe('UserIdPathParams', () => {
    it('accepts a Cognito sub and reads it from path params', () => {
        expect(new UserIdPathParams(USER_ID).userId).toBe(USER_ID);
        expect(UserIdPathParams.fromPathParams({ userId: ` ${USER_ID} ` }).userId).toBe(USER_ID);
    });

    it('rejects a missing or invalid user id', () => {
        expect(() => UserIdPathParams.fromPathParams({})).toThrow('User id must be a string');
        expect(() => new UserIdPathParams('not-a-uuid')).toThrow('Cognito sub UUID');
        expect(() => UserIdPathParams.fromPathParams({ userId: '123' })).toThrow('Cognito sub UUID');
    });
});
