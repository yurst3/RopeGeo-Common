import { describe, it, expect } from '@jest/globals';
import { UserPreview } from '../../../src/models/user/userPreview';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function samplePreview(): UserPreview {
    return new UserPreview(
        USER_ID,
        'User 1',
        'https://api.auth.ropegeo.com/avatars/u.png',
        'user',
        'reporter1',
        false,
    );
}

describe('UserPreview', () => {
    it('round-trips JSON and derives badge art from the selected badge', () => {
        const preview = samplePreview();
        expect(preview.badgeBorder).toBe('bronze');
        expect(preview.badgeIcon).toBe('tripReport');
        expect(UserPreview.fromJSON(preview.toJSON()).toJSON()).toEqual(preview.toJSON());
        expect(UserPreview.fromResult(preview.toJSON()).displayName).toBe('User 1');
        expect(preview.toUserAvatar().profileImage).toBe(
            'https://api.auth.ropegeo.com/avatars/u.png',
        );
    });

    it('builds a deleted snapshot and omits an empty profile image on the avatar', () => {
        const deleted = UserPreview.deletedSnapshot(USER_ID);
        expect(deleted.deleted).toBe(true);
        expect(deleted.displayName).toBe('Deleted user');
        expect(deleted.selectedBadgeId).toBe('none');
        expect(deleted.badgeBorder).toBeNull();
        expect(deleted.toUserAvatar().profileImage).toBeUndefined();
    });

    it('rejects invalid fields and mismatched derived badge art', () => {
        expect(() => UserPreview.fromJSON(null)).toThrow('UserPreview must be an object');
        expect(
            () => new UserPreview(USER_ID, 'User 1', 1 as unknown as string, 'user', 'none', false),
        ).toThrow('profilePictureUrl must be a string');
        expect(
            () =>
                new UserPreview(
                    USER_ID,
                    'User 1',
                    '',
                    'user',
                    'none',
                    'yes' as unknown as boolean,
                ),
        ).toThrow('deleted must be a boolean');
        expect(() =>
            UserPreview.fromJSON({
                ...samplePreview().toJSON(),
                profilePictureUrl: 1,
            }),
        ).toThrow('profilePictureUrl must be a string');
        expect(() =>
            UserPreview.fromJSON({
                ...samplePreview().toJSON(),
                deleted: 'no',
            }),
        ).toThrow('deleted must be a boolean');
        expect(() =>
            UserPreview.fromJSON({
                ...samplePreview().toJSON(),
                badgeBorder: 'gold',
            }),
        ).toThrow('badgeBorder must match the selected badge');
        expect(() =>
            UserPreview.fromJSON({
                ...samplePreview().toJSON(),
                badgeIcon: null,
            }),
        ).toThrow('badgeIcon must match the selected badge');
    });
});
