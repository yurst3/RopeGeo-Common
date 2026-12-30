import { describe, it, expect } from '@jest/globals';
import { SocialTokenParams } from '../../../../../src/models/api/auth/params/socialTokenParams';

const VALID = {
    provider: 'apple' as const,
    code: 'abc',
    codeVerifier: 'verifier',
    redirectUri: 'ropegeo://auth/callback',
};

describe('SocialTokenParams', () => {
    it('accepts Apple and Google and round-trips the request body', () => {
        for (const provider of ['apple', 'google'] as const) {
            const params = new SocialTokenParams(
                provider,
                VALID.code,
                VALID.codeVerifier,
                VALID.redirectUri,
            );
            expect(params.toRequestBody()).toEqual({ ...VALID, provider });
        }
        expect(SocialTokenParams.fromRequestBody(VALID).provider).toBe('apple');
    });

    it('parses a JSON string body', () => {
        expect(SocialTokenParams.fromRequestBody(JSON.stringify(VALID)).codeVerifier).toBe(
            'verifier',
        );
    });

    it('rejects email as a social provider and empty PKCE fields', () => {
        expect(
            () => SocialTokenParams.fromRequestBody({ ...VALID, provider: 'email' }),
        ).toThrow('Social login provider');
        expect(
            () => SocialTokenParams.fromRequestBody({ ...VALID, provider: 'facebook' }),
        ).toThrow('Social login provider');
        expect(() => new SocialTokenParams('apple', '  ', 'verifier', VALID.redirectUri)).toThrow(
            'code must be a non-empty string',
        );
        expect(
            () => SocialTokenParams.fromRequestBody({ ...VALID, codeVerifier: '' }),
        ).toThrow('codeVerifier must be a non-empty string');
        expect(
            () => SocialTokenParams.fromRequestBody({ ...VALID, redirectUri: 1 }),
        ).toThrow('redirectUri must be a string');
        expect(() => SocialTokenParams.fromRequestBody(null)).toThrow(
            'SocialTokenParams must be an object',
        );
    });
});
