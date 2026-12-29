import { describe, it, expect } from '@jest/globals';
import { UpdateDisplayNameParams } from '../../../../../src/models/api/auth/params/updateDisplayNameParams';

describe('UpdateDisplayNameParams', () => {
    it('trims the display name and round-trips the request body', () => {
        const params = new UpdateDisplayNameParams(' User 2 ');
        expect(params.displayName).toBe('User 2');
        expect(params.toRequestBody()).toEqual({ displayName: 'User 2' });
        expect(UpdateDisplayNameParams.fromRequestBody({ displayName: 'User 2' }).displayName).toBe(
            'User 2',
        );
    });

    it('parses a JSON string body', () => {
        expect(
            UpdateDisplayNameParams.fromRequestBody('{"displayName":"User 2"}').displayName,
        ).toBe('User 2');
    });

    it('rejects empty names and non-object bodies', () => {
        expect(() => new UpdateDisplayNameParams('  ')).toThrow('non-empty');
        expect(() => UpdateDisplayNameParams.fromRequestBody({ displayName: 2 })).toThrow(
            'displayName must be a string',
        );
        expect(() => UpdateDisplayNameParams.fromRequestBody(null)).toThrow(
            'UpdateDisplayNameParams must be an object',
        );
    });
});
