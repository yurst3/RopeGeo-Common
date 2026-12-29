import { describe, it, expect } from '@jest/globals';
import {
    isLoginProvider,
    isSocialLoginProvider,
    parseLoginProvider,
    parseSocialLoginProvider,
} from '../../../src/models/auth/loginProvider';

describe('loginProvider', () => {
    it('accepts email and social providers for login', () => {
        expect(isLoginProvider('email')).toBe(true);
        expect(isLoginProvider('apple')).toBe(true);
        expect(parseLoginProvider('google')).toBe('google');
        expect(parseLoginProvider('facebook')).toBe('facebook');
    });

    it('accepts only Apple, Google, and Facebook as social providers', () => {
        expect(isSocialLoginProvider('apple')).toBe(true);
        expect(isSocialLoginProvider('email')).toBe(false);
        expect(parseSocialLoginProvider('google')).toBe('google');
        expect(() => parseSocialLoginProvider('email')).toThrow('Social login provider');
    });

    it('rejects unknown providers', () => {
        expect(isLoginProvider('twitter')).toBe(false);
        expect(() => parseLoginProvider('twitter')).toThrow('Login provider');
        expect(() => parseSocialLoginProvider('twitter')).toThrow('Social login provider');
    });
});
