import { describe, it, expect } from '@jest/globals';
import { UserAvatar } from '../../../src/models/tripReport/userAvatar';

describe('UserAvatar', () => {
    it('writes badgeBorder', () => {
        const avatar = new UserAvatar('id-1', 'User 1', undefined, 'gold', 'tripReport');
        expect(avatar.toJSON()).toEqual({
            id: 'id-1',
            name: 'User 1',
            badgeBorder: 'gold',
            badgeIcon: 'tripReport',
        });
    });

    it('reads legacy badgeRank JSON', () => {
        const avatar = UserAvatar.fromJSON({
            id: 'id-1',
            name: 'User 1',
            badgeRank: 'silver',
            badgeIcon: 'tripReport',
        } as never);
        expect(avatar.badgeBorder).toBe('silver');
        expect(avatar.badgeIcon).toBe('tripReport');
    });
});
