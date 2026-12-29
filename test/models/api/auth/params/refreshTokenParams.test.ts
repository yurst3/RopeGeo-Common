import { describe, it, expect } from '@jest/globals';
import { RefreshTokenParams } from '../../../../../src/models/api/auth/params/refreshTokenParams';

describe('RefreshTokenParams', () => {
    it('trims the refresh token and round-trips the request body', () => {
        const params = new RefreshTokenParams(' refresh ');
        expect(params.refreshToken).toBe('refresh');
        expect(params.toRequestBody()).toEqual({ refreshToken: 'refresh' });
        expect(RefreshTokenParams.fromRequestBody({ refreshToken: 'r' }).refreshToken).toBe('r');
    });

    it('parses a JSON string body', () => {
        expect(RefreshTokenParams.fromRequestBody('{"refreshToken":"r"}').refreshToken).toBe('r');
    });

    it('rejects empty tokens and non-object bodies', () => {
        expect(() => new RefreshTokenParams('  ')).toThrow('non-empty');
        expect(() => RefreshTokenParams.fromRequestBody({ refreshToken: 1 })).toThrow(
            'refreshToken must be a string',
        );
        expect(() => RefreshTokenParams.fromRequestBody(null)).toThrow(
            'RefreshTokenParams must be an object',
        );
    });
});
