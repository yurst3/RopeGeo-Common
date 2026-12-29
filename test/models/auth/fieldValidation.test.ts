import { describe, it, expect } from '@jest/globals';
import {
    parseCognitoSub,
    parseConfirmationCode,
    parseEmail,
    parseNonEmptyString,
    parsePassword,
    requireObject,
} from '../../../src/models/auth/fieldValidation';

const SUB = '550e8400-e29b-41d4-a716-446655440000';

describe('fieldValidation', () => {
    it('parses and trims email, confirmation codes, subs, and non-empty strings', () => {
        expect(parseEmail('  a@b.co ')).toBe('a@b.co');
        expect(parseConfirmationCode(' 123456 ')).toBe('123456');
        expect(parseCognitoSub(` ${SUB} `)).toBe(SUB);
        expect(parseNonEmptyString('  token  ', 'refreshToken')).toBe('token');
        expect(requireObject({ ok: true }, 'Body')).toEqual({ ok: true });
    });

    it('enforces Cognito password rules', () => {
        expect(parsePassword('Abcdef1!')).toBe('Abcdef1!');
        expect(() => parsePassword(1)).toThrow('Password must be a string');
        expect(() => parsePassword('Ab1!')).toThrow('at least 8');
        expect(() => parsePassword('abcdef1!')).toThrow('uppercase');
        expect(() => parsePassword('ABCDEF1!')).toThrow('lowercase');
        expect(() => parsePassword('Abcdefg!')).toThrow('number');
        expect(() => parsePassword('Abcdefg1')).toThrow('symbol');
    });

    it('rejects invalid emails, codes, subs, strings, and objects', () => {
        expect(() => parseEmail(1)).toThrow('Email must be a string');
        expect(() => parseEmail('nope')).toThrow('valid email');
        expect(() => parseConfirmationCode(123456)).toThrow('Confirmation code must be a string');
        expect(() => parseConfirmationCode('12')).toThrow('6-digit');
        expect(() => parseCognitoSub(1)).toThrow('User id must be a string');
        expect(() => parseCognitoSub('not-a-uuid')).toThrow('Cognito sub UUID');
        expect(() => parseNonEmptyString(1, 'code')).toThrow('code must be a string');
        expect(() => parseNonEmptyString('  ', 'code')).toThrow('non-empty');
        expect(() => requireObject(null, 'Body')).toThrow('Body must be an object');
        expect(() => requireObject([], 'Body')).toThrow('Body must be an object');
    });
});
