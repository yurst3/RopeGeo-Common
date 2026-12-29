import { describe, it, expect } from '@jest/globals';
import { BadgeProgress } from '../../../src/models/badges/badgeProgress';
import { User } from '../../../src/models/user/user';
import { UserPreview } from '../../../src/models/user/userPreview';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function sampleUser(): User {
    return User.fromTripReportCount({
        id: USER_ID,
        displayName: 'User 1',
        pronouns: 'They/Them',
        profilePictureUrl: 'https://api.auth.ropegeo.com/avatars/u.png',
        role: 'user',
        selectedBadgeId: 'reporter1',
        tripReportCount: 3,
    });
}

describe('User', () => {
    it('round-trips JSON and derives badge border from the selected badge', () => {
        const user = sampleUser();
        expect(user.badgeBorder).toBe('bronze');
        expect(user.badgeIcon).toBe('tripReport');
        expect(User.fromJSON(user.toJSON()).toJSON()).toEqual(user.toJSON());
        expect(User.fromResult(user.toJSON()).displayName).toBe('User 1');
    });

    it('omits badges with no progress and infers zero for missing catalog badges', () => {
        const user = User.fromTripReportCount({
            id: USER_ID,
            displayName: 'User 1',
            pronouns: null,
            profilePictureUrl: '',
            role: 'user',
            selectedBadgeId: 'none',
            tripReportCount: 0,
        });
        expect(user.badgeProgresses).toEqual([]);
        expect(user.progressForBadge('reporter2').progressCurrent).toBe(0);
        expect(user.progressForBadge('reporter2').progressTotal).toBe(10);
        expect(sampleUser().progressForBadge('reporter1').earned).toBe(true);
    });

    it('builds a deleted snapshot and a preview without pronouns or progress', () => {
        const deleted = User.deletedSnapshot(USER_ID);
        expect(deleted.deleted).toBe(true);
        expect(deleted.displayName).toBe('Deleted user');
        expect(deleted.badgeProgresses).toEqual([]);

        const preview = sampleUser().toUserPreview();
        expect(preview).toBeInstanceOf(UserPreview);
        expect(preview.toJSON()).toEqual({
            id: USER_ID,
            displayName: 'User 1',
            profilePictureUrl: 'https://api.auth.ropegeo.com/avatars/u.png',
            role: 'user',
            selectedBadgeId: 'reporter1',
            badgeBorder: 'bronze',
            badgeIcon: 'tripReport',
            deleted: false,
        });
        expect(preview.toUserAvatar().badgeBorder).toBe('bronze');
    });

    it('treats omitted pronouns as null when parsing JSON', () => {
        const json = sampleUser().toJSON();
        const { pronouns: _pronouns, ...withoutPronouns } = json;
        expect(User.fromJSON(withoutPronouns).pronouns).toBeNull();
    });

    it('rejects invalid constructor fields and sparse progress rules', () => {
        expect(
            () =>
                new User(
                    USER_ID,
                    'User 1',
                    null,
                    1 as unknown as string,
                    'user',
                    'none',
                    [],
                    false,
                ),
        ).toThrow('profilePictureUrl must be a string');
        expect(
            () =>
                new User(
                    USER_ID,
                    'User 1',
                    null,
                    '',
                    'user',
                    'none',
                    [],
                    'no' as unknown as boolean,
                ),
        ).toThrow('deleted must be a boolean');
        expect(
            () =>
                new User(
                    USER_ID,
                    'User 1',
                    null,
                    '',
                    'user',
                    'none',
                    null as unknown as BadgeProgress[],
                    false,
                ),
        ).toThrow('badgeProgresses must be an array');
        expect(
            () =>
                new User(
                    USER_ID,
                    'User 1',
                    null,
                    '',
                    'user',
                    'none',
                    [{ badgeId: 'reporter1' } as unknown as BadgeProgress],
                    false,
                ),
        ).toThrow('badgeProgresses entries must be BadgeProgress instances');
        expect(
            () =>
                new User(
                    USER_ID,
                    'User 1',
                    null,
                    '',
                    'user',
                    'none',
                    [BadgeProgress.zero('reporter1')],
                    false,
                ),
        ).toThrow('badgeProgresses must omit badges with no progress');
        expect(
            () =>
                new User(
                    USER_ID,
                    'User 1',
                    null,
                    '',
                    'user',
                    'reporter1',
                    [BadgeProgress.forCount('reporter1', 1), BadgeProgress.forCount('reporter1', 1)],
                    false,
                ),
        ).toThrow('duplicate badge reporter1');
        expect(() => sampleUser().progressForBadge('gold' as 'reporter1')).toThrow('Unknown badge id');
    });

    it('rejects invalid JSON fields and mismatched derived badge art', () => {
        const json = sampleUser().toJSON();
        expect(() => User.fromJSON(null)).toThrow('User must be an object');
        expect(() => User.fromJSON({ ...json, badgeProgresses: null })).toThrow(
            'User.badgeProgresses must be an array',
        );
        expect(() => User.fromJSON({ ...json, profilePictureUrl: 1 })).toThrow(
            'profilePictureUrl must be a string',
        );
        expect(() => User.fromJSON({ ...json, deleted: 'no' })).toThrow('deleted must be a boolean');
        expect(() => User.fromJSON({ ...json, badgeBorder: 'gold' })).toThrow(
            'User.badgeBorder must match the selected badge',
        );
        expect(() => User.fromJSON({ ...json, badgeIcon: null })).toThrow(
            'User.badgeIcon must match the selected badge',
        );
    });
});
