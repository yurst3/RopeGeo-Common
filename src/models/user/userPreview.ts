import { parseRole, type Role } from '../auth/roles';
import { parseCognitoSub, parseNonEmptyString, requireObject } from '../auth/fieldValidation';
import {
    badgeBorderForSelected,
    badgeIconForSelected,
    parseSelectedBadgeId,
    type SelectedBadgeId,
} from '../badges/badges';
import type { BadgeBorder, UserAvatarBadgeIcon } from '../tripReport/userAvatar';
import { UserAvatar } from '../tripReport/userAvatar';

export const DELETED_USER_DISPLAY_NAME = 'Deleted user';

export type UserPreviewJson = {
    id: string;
    displayName: string;
    profilePictureUrl: string;
    role: Role;
    selectedBadgeId: SelectedBadgeId;
    badgeBorder: BadgeBorder | null;
    badgeIcon: UserAvatarBadgeIcon | null;
    deleted: boolean;
};

export class UserPreview {
    readonly badgeBorder: BadgeBorder | null;
    readonly badgeIcon: UserAvatarBadgeIcon | null;

    constructor(
        public readonly id: string,
        public readonly displayName: string,
        public readonly profilePictureUrl: string,
        public readonly role: Role,
        public readonly selectedBadgeId: SelectedBadgeId,
        public readonly deleted: boolean,
    ) {
        parseCognitoSub(id);
        parseNonEmptyString(displayName, 'displayName');
        if (typeof profilePictureUrl !== 'string') {
            throw new Error('profilePictureUrl must be a string');
        }
        parseRole(role);
        parseSelectedBadgeId(selectedBadgeId);
        if (typeof deleted !== 'boolean') {
            throw new Error('deleted must be a boolean');
        }
        this.badgeBorder = badgeBorderForSelected(selectedBadgeId);
        this.badgeIcon = badgeIconForSelected(selectedBadgeId);
    }

    static deletedSnapshot(id: string): UserPreview {
        return new UserPreview(
            id,
            DELETED_USER_DISPLAY_NAME,
            '',
            'user',
            'none',
            true,
        );
    }

    toUserAvatar(): UserAvatar {
        return new UserAvatar(
            this.id,
            this.displayName,
            this.profilePictureUrl === '' ? undefined : this.profilePictureUrl,
            this.badgeBorder,
            this.badgeIcon,
        );
    }

    toJSON(): UserPreviewJson {
        return {
            id: this.id,
            displayName: this.displayName,
            profilePictureUrl: this.profilePictureUrl,
            role: this.role,
            selectedBadgeId: this.selectedBadgeId,
            badgeBorder: this.badgeBorder,
            badgeIcon: this.badgeIcon,
            deleted: this.deleted,
        };
    }

    static fromJSON(value: unknown): UserPreview {
        const obj = requireObject(value, 'UserPreview');
        const preview = new UserPreview(
            parseCognitoSub(obj.id),
            parseNonEmptyString(obj.displayName, 'displayName'),
            typeof obj.profilePictureUrl === 'string' ? obj.profilePictureUrl : '',
            parseRole(obj.role),
            parseSelectedBadgeId(obj.selectedBadgeId),
            obj.deleted === true,
        );
        if (obj.badgeBorder !== undefined && obj.badgeBorder !== preview.badgeBorder) {
            throw new Error('UserPreview.badgeBorder must match the selected badge');
        }
        if (obj.badgeIcon !== undefined && obj.badgeIcon !== preview.badgeIcon) {
            throw new Error('UserPreview.badgeIcon must match the selected badge');
        }
        if (typeof obj.profilePictureUrl !== 'string') {
            throw new Error('profilePictureUrl must be a string');
        }
        if (typeof obj.deleted !== 'boolean') {
            throw new Error('deleted must be a boolean');
        }
        return preview;
    }

    static fromResult(value: unknown): UserPreview {
        return UserPreview.fromJSON(value);
    }
}
