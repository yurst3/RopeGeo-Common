import { User } from '../../../../src/models/user/user';
import { AccountInfo } from '../../../../src/models/user/accountInfo';
import { AdminUser } from '../../../../src/models/user/adminUser';

export const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
export const OTHER_USER_ID = '550e8400-e29b-41d4-a716-446655440001';
export const PASSWORD = 'Abcdef1!';

export function sampleUser(): User {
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

export function sampleAccount(): AccountInfo {
    return new AccountInfo('user@example.com', true, ['email', 'apple']);
}

export function sampleAdminUser(): AdminUser {
    return new AdminUser(sampleUser(), sampleAccount(), true);
}
