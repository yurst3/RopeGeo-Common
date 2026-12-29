import { describe, it, expect } from '@jest/globals';
import { EmailParams } from '../../../../../src/models/api/auth/params/emailParams';

describe('EmailParams', () => {
    it('trims email and round-trips the request body', () => {
        const params = new EmailParams(' a@b.co ');
        expect(params.email).toBe('a@b.co');
        expect(params.toRequestBody()).toEqual({ email: 'a@b.co' });
        expect(EmailParams.fromRequestBody({ email: 'a@b.co' }).email).toBe('a@b.co');
    });

    it('parses a JSON string body', () => {
        expect(EmailParams.fromRequestBody('{"email":"a@b.co"}').toRequestBody()).toEqual({
            email: 'a@b.co',
        });
    });

    it('rejects invalid email and non-object bodies', () => {
        expect(() => new EmailParams('')).toThrow('valid email');
        expect(() => EmailParams.fromRequestBody({ email: 1 })).toThrow('Email must be a string');
        expect(() => EmailParams.fromRequestBody(null)).toThrow('EmailParams must be an object');
    });
});
