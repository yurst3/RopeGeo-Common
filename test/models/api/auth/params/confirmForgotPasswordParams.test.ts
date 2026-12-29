import { describe, it, expect } from '@jest/globals';
import { ConfirmForgotPasswordParams } from '../../../../../src/models/api/auth/params/confirmForgotPasswordParams';
import { PASSWORD } from '../fixtures';

describe('ConfirmForgotPasswordParams', () => {
    it('round-trips email, code, and new password', () => {
        const params = new ConfirmForgotPasswordParams(' a@b.co ', ' 123456 ', PASSWORD);
        expect(params.toRequestBody()).toEqual({
            email: 'a@b.co',
            code: '123456',
            newPassword: PASSWORD,
        });
        expect(
            ConfirmForgotPasswordParams.fromRequestBody(params.toRequestBody()).newPassword,
        ).toBe(PASSWORD);
    });

    it('parses a JSON string body', () => {
        expect(
            ConfirmForgotPasswordParams.fromRequestBody(
                JSON.stringify({ email: 'a@b.co', code: '123456', newPassword: PASSWORD }),
            ).code,
        ).toBe('123456');
    });

    it('rejects invalid email, code, password, and non-object bodies', () => {
        expect(
            () => new ConfirmForgotPasswordParams('bad', '123456', PASSWORD),
        ).toThrow('valid email');
        expect(
            () => ConfirmForgotPasswordParams.fromRequestBody({
                email: 'a@b.co',
                code: 'abcdef',
                newPassword: PASSWORD,
            }),
        ).toThrow('6-digit');
        expect(
            () => new ConfirmForgotPasswordParams('a@b.co', '123456', 'weak'),
        ).toThrow();
        expect(() => ConfirmForgotPasswordParams.fromRequestBody(null)).toThrow(
            'ConfirmForgotPasswordParams must be an object',
        );
    });
});
