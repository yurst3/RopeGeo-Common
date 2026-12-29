import { describe, it, expect } from '@jest/globals';
import { UpdateProfileParams } from '../../../../../src/models/api/auth/params/updateProfileParams';

describe('UpdateProfileParams', () => {
    it('accepts pronouns, selectedBadgeId, or both', () => {
        expect(new UpdateProfileParams(null, undefined).toRequestBody()).toEqual({ pronouns: null });
        expect(new UpdateProfileParams(undefined, 'reporter1').toRequestBody()).toEqual({
            selectedBadgeId: 'reporter1',
        });
        expect(new UpdateProfileParams('He/Him', 'none').toRequestBody()).toEqual({
            pronouns: 'He/Him',
            selectedBadgeId: 'none',
        });
    });

    it('parses object and JSON bodies and omits absent fields', () => {
        expect(UpdateProfileParams.fromRequestBody({ pronouns: 'She/Her' }).toRequestBody()).toEqual({
            pronouns: 'She/Her',
        });
        expect(
            UpdateProfileParams.fromRequestBody('{"selectedBadgeId":"none"}').selectedBadgeId,
        ).toBe('none');
        expect(UpdateProfileParams.fromRequestBody({ pronouns: null }).pronouns).toBeNull();
    });

    it('requires at least one field and rejects invalid values', () => {
        expect(() => new UpdateProfileParams(undefined, undefined)).toThrow(
            'pronouns and/or selectedBadgeId',
        );
        expect(() => UpdateProfileParams.fromRequestBody({})).toThrow(
            'pronouns and/or selectedBadgeId',
        );
        expect(() => UpdateProfileParams.fromRequestBody({ pronouns: 'Xe/Xem' })).toThrow('Pronouns');
        expect(() => UpdateProfileParams.fromRequestBody({ selectedBadgeId: 'gold' })).toThrow();
        expect(() => UpdateProfileParams.fromRequestBody(null)).toThrow(
            'UpdateProfileParams must be an object',
        );
    });
});
