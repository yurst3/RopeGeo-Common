import { describe, it, expect } from '@jest/globals';
import { AdminUpdateUserParams } from '../../../../../src/models/api/auth/params/adminUpdateUserParams';

describe('AdminUpdateUserParams', () => {
    it('accepts pronouns, badge, disabled, or a combination', () => {
        expect(new AdminUpdateUserParams(undefined, undefined, true).toRequestBody()).toEqual({
            disabled: true,
        });
        expect(new AdminUpdateUserParams(null, 'none', false).toRequestBody()).toEqual({
            pronouns: null,
            selectedBadgeId: 'none',
            disabled: false,
        });
    });

    it('parses object and JSON bodies', () => {
        expect(AdminUpdateUserParams.fromRequestBody({ disabled: false }).disabled).toBe(false);
        expect(
            AdminUpdateUserParams.fromRequestBody('{"pronouns":"They/Them"}').toRequestBody(),
        ).toEqual({ pronouns: 'They/Them' });
        expect(
            AdminUpdateUserParams.fromRequestBody({ selectedBadgeId: 'reporter1' }).selectedBadgeId,
        ).toBe('reporter1');
    });

    it('requires at least one field and rejects a non-boolean disabled flag', () => {
        expect(() => new AdminUpdateUserParams(undefined, undefined, undefined)).toThrow(
            'pronouns, selectedBadgeId, and/or disabled',
        );
        expect(() => AdminUpdateUserParams.fromRequestBody({})).toThrow(
            'pronouns, selectedBadgeId, and/or disabled',
        );
        expect(() => new AdminUpdateUserParams(undefined, undefined, 'yes' as unknown as boolean)).toThrow(
            'disabled must be a boolean',
        );
        expect(() => AdminUpdateUserParams.fromRequestBody({ disabled: 'yes' })).toThrow(
            'disabled must be a boolean',
        );
        expect(() => AdminUpdateUserParams.fromRequestBody({ pronouns: 'invalid' })).toThrow(
            'Pronouns',
        );
        expect(() => AdminUpdateUserParams.fromRequestBody(null)).toThrow(
            'AdminUpdateUserParams must be an object',
        );
    });
});
