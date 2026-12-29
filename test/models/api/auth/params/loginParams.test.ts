import { describe, it, expect } from '@jest/globals';
import { LoginParams } from '../../../../../src/models/api/auth/params/loginParams';
import { PASSWORD } from '../fixtures';

describe('LoginParams', () => {
    it('trims email and round-trips the request body', () => {
        const params = new LoginParams({ email: ' a@b.co ', password: PASSWORD });
        expect(params.toRequestBody()).toEqual({ email: 'a@b.co', password: PASSWORD });
        expect(LoginParams.fromRequestBody(params.toRequestBody()).password).toBe(PASSWORD);
    });

    it('parses a JSON string body', () => {
        expect(
            LoginParams.fromRequestBody(JSON.stringify({ email: 'a@b.co', password: PASSWORD })).email,
        ).toBe('a@b.co');
    });

    it('rejects invalid email, weak password, and non-object bodies', () => {
        expect(() => LoginParams.fromRequestBody({ email: 'bad', password: PASSWORD })).toThrow(
            'valid email',
        );
        expect(() => new LoginParams({ email: 'a@b.co', password: 'Abcdefg1' })).toThrow('symbol');
        expect(() => LoginParams.fromRequestBody([])).toThrow('LoginParams must be an object');
    });
});
