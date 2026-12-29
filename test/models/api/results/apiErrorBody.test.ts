import { describe, it, expect } from '@jest/globals';
import { ApiErrorBody } from '../../../../src/models/api/results/apiErrorBody';

describe('ApiErrorBody', () => {
    it('round-trips message and code', () => {
        const body = new ApiErrorBody('Nope', 'badRequest');
        expect(body.toJSON()).toEqual({ message: 'Nope', code: 'badRequest' });
        expect(ApiErrorBody.fromJSON(body.toJSON()).code).toBe('badRequest');
        expect(ApiErrorBody.fromResponseBody({ message: 'Nope', code: 'badRequest' }).message).toBe(
            'Nope',
        );
    });

    it('parses JSON error text and returns null for plain or incomplete text', () => {
        expect(
            ApiErrorBody.tryFromResponseText(JSON.stringify({ message: 'Nope', code: 'unauthorized' }))
                ?.code,
        ).toBe('unauthorized');
        expect(ApiErrorBody.tryFromResponseText('')).toBeNull();
        expect(ApiErrorBody.tryFromResponseText('plain')).toBeNull();
        expect(ApiErrorBody.tryFromResponseText(JSON.stringify({ message: 'Nope' }))).toBeNull();
    });

    it('rejects empty message or code and non-objects', () => {
        expect(() => new ApiErrorBody('  ', 'badRequest')).toThrow('message must be a non-empty string');
        expect(() => new ApiErrorBody('Nope', '')).toThrow('code must be a non-empty string');
        expect(() => ApiErrorBody.fromJSON(null)).toThrow('ApiErrorBody must be an object');
        expect(() => ApiErrorBody.fromJSON({ message: 'Nope' })).toThrow('code');
    });
});
