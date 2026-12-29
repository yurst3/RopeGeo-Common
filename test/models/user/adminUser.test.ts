import { describe, it, expect } from '@jest/globals';
import { AccountInfo } from '../../../src/models/user/accountInfo';
import { AdminUser } from '../../../src/models/user/adminUser';
import { User } from '../../../src/models/user/user';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function sampleAdmin(): AdminUser {
    const user = User.fromTripReportCount({
        id: USER_ID,
        displayName: 'User 1',
        pronouns: null,
        profilePictureUrl: '',
        role: 'admin',
        selectedBadgeId: 'none',
        tripReportCount: 0,
    });
    const account = new AccountInfo('user@example.com', true, ['email']);
    return new AdminUser(user, account, true);
}

describe('AdminUser', () => {
    it('round-trips JSON through fromJSON and fromResult', () => {
        const admin = sampleAdmin();
        expect(AdminUser.fromJSON(admin.toJSON()).disabled).toBe(true);
        expect(AdminUser.fromResult(admin.toJSON()).account.email).toBe('user@example.com');
        expect(AdminUser.fromJSON(admin.toJSON()).user.role).toBe('admin');
    });

    it('rejects non-model fields and non-objects', () => {
        const admin = sampleAdmin();
        expect(() => AdminUser.fromJSON(null)).toThrow('AdminUser must be an object');
        expect(
            () => new AdminUser(admin.user.toJSON() as unknown as User, admin.account, false),
        ).toThrow('AdminUser.user must be a User');
        expect(
            () =>
                new AdminUser(
                    admin.user,
                    admin.account.toJSON() as unknown as AccountInfo,
                    false,
                ),
        ).toThrow('AdminUser.account must be an AccountInfo');
        expect(
            () => new AdminUser(admin.user, admin.account, 'yes' as unknown as boolean),
        ).toThrow('AdminUser.disabled must be a boolean');
    });
});
