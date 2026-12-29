import { describe, it, expect } from '@jest/globals';
import { ConfirmSignUpParams } from '../../../../../src/models/api/auth/params/confirmSignUpParams';

describe('ConfirmSignUpParams', () => {
    it('trims email and code and round-trips the request body', () => {
        const params = new ConfirmSignUpParams(' a@b.co ', ' 123456 ');
        expect(params.toRequestBody()).toEqual({ email: 'a@b.co', code: '123456' });
        expect(
            ConfirmSignUpParams.fromRequestBody(params.toRequestBody()).code,
        ).toBe('123456');
    });

    it('parses a JSON string body', () => {
        expect(
            ConfirmSignUpParams.fromRequestBody(
                JSON.stringify({ email: 'a@b.co', code: '123456' }),
            ).email,
        ).toBe('a@b.co');
    });

    it('rejects a short code, invalid email, and non-object bodies', () => {
        expect(() => new ConfirmSignUpParams('a@b.co', '12')).toThrow('6-digit');
        expect(() => ConfirmSignUpParams.fromRequestBody({ email: 'bad', code: '123456' })).toThrow(
            'valid email',
        );
        expect(() => ConfirmSignUpParams.fromRequestBody('[]')).toThrow(
            'ConfirmSignUpParams must be an object',
        );
    });
});
