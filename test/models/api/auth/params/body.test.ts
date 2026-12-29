import { describe, it, expect } from '@jest/globals';
import { optionalField, parseRequestBody } from '../../../../../src/models/api/auth/params/body';

describe('parseRequestBody', () => {
    it('returns a plain object body', () => {
        expect(parseRequestBody({ email: 'a@b.co' }, 'LoginParams')).toEqual({ email: 'a@b.co' });
    });

    it('parses a JSON string body', () => {
        expect(parseRequestBody('{"email":"a@b.co"}', 'LoginParams')).toEqual({ email: 'a@b.co' });
    });

    it('rejects invalid JSON, arrays, and non-objects', () => {
        expect(() => parseRequestBody('{', 'LoginParams')).toThrow('LoginParams must be valid JSON');
        expect(() => parseRequestBody('[]', 'LoginParams')).toThrow('LoginParams must be an object');
        expect(() => parseRequestBody(null, 'LoginParams')).toThrow('LoginParams must be an object');
        expect(() => parseRequestBody(['email'], 'LoginParams')).toThrow('LoginParams must be an object');
    });
});

describe('optionalField', () => {
    it('returns the value when the key is present, including null', () => {
        expect(optionalField({ pronouns: null }, 'pronouns')).toBeNull();
        expect(optionalField({ selectedBadgeId: 'none' }, 'selectedBadgeId')).toBe('none');
    });

    it('returns undefined when the key is absent', () => {
        expect(optionalField({}, 'pronouns')).toBeUndefined();
    });
});
