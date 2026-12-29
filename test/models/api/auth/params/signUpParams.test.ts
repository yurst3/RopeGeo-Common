import { describe, it, expect } from '@jest/globals';
import { SignUpParams } from '../../../../../src/models/api/auth/params/signUpParams';
import { PASSWORD } from '../fixtures';

describe('SignUpParams', () => {
    it('trims email and round-trips the request body', () => {
        const params = new SignUpParams({ email: ' a@b.co ', password: PASSWORD });
        expect(params.email).toBe('a@b.co');
        expect(params.toRequestBody()).toEqual({ email: 'a@b.co', password: PASSWORD });
        expect(SignUpParams.fromRequestBody(params.toRequestBody()).toRequestBody()).toEqual(
            params.toRequestBody(),
        );
    });

    it('parses a JSON string body', () => {
        const params = SignUpParams.fromRequestBody(
            JSON.stringify({ email: 'a@b.co', password: PASSWORD }),
        );
        expect(params.email).toBe('a@b.co');
        expect(params.password).toBe(PASSWORD);
    });

    it('rejects invalid email, weak password, and non-object bodies', () => {
        expect(() => new SignUpParams({ email: 'nope', password: PASSWORD })).toThrow('valid email');
        expect(() => SignUpParams.fromRequestBody({ email: 'a@b.co', password: 'weak' })).toThrow();
        expect(() => SignUpParams.fromRequestBody(null)).toThrow('SignUpParams must be an object');
        expect(() => SignUpParams.fromRequestBody('{')).toThrow('SignUpParams must be valid JSON');
    });
});
