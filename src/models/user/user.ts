import { parseRole, type Role } from '../auth/roles';
import { parseCognitoSub, parseNonEmptyString, requireObject } from '../auth/fieldValidation';
import {
    isBadgeId,
    parseSelectedBadgeId,
    type BadgeId,
    type SelectedBadgeId,
} from '../badges/badges';
import {
    BadgeProgress,
    badgeProgressesForCount,
} from '../badges/badgeProgress';
import type { BadgeBorder, UserAvatarBadgeIcon } from '../tripReport/userAvatar';
import { parsePronouns, type Pronouns } from './pronouns';
import { DELETED_USER_DISPLAY_NAME, UserPreview, type UserPreviewJson } from './userPreview';

export type UserJson = UserPreviewJson & {
    pronouns: Pronouns | null;
    badgeProgresses: ReturnType<BadgeProgress['toJSON']>[];
};

export class User {
    readonly badgeBorder: BadgeBorder | null;
    readonly badgeIcon: UserAvatarBadgeIcon | null;

    constructor(
        public readonly id: string,
        public readonly displayName: string,
        public readonly pronouns: Pronouns | null,
        public readonly profilePictureUrl: string,
        public readonly role: Role,
        public readonly selectedBadgeId: SelectedBadgeId,
        public readonly badgeProgresses: readonly BadgeProgress[],
        public readonly deleted: boolean,
    ) {
        parseCognitoSub(id);
        parseNonEmptyString(displayName, 'displayName');
        parsePronouns(pronouns);
        if (typeof profilePictureUrl !== 'string') {
            throw new Error('profilePictureUrl must be a string');
        }
        parseRole(role);
        parseSelectedBadgeId(selectedBadgeId);
        if (typeof deleted !== 'boolean') {
            throw new Error('deleted must be a boolean');
        }
        if (!Array.isArray(badgeProgresses)) {
            throw new Error('badgeProgresses must be an array');
        }
        const seen = new Set<string>();
        for (const progress of badgeProgresses) {
            if (!(progress instanceof BadgeProgress)) {
                throw new Error('badgeProgresses entries must be BadgeProgress instances');
            }
            if (progress.progressCurrent <= 0) {
                throw new Error('badgeProgresses must omit badges with no progress');
            }
            if (seen.has(progress.badgeId)) {
                throw new Error(`badgeProgresses contains duplicate badge ${progress.badgeId}`);
            }
            seen.add(progress.badgeId);
        }
        const preview = new UserPreview(
            id,
            displayName,
            profilePictureUrl,
            role,
            selectedBadgeId,
            deleted,
        );
        this.badgeBorder = preview.badgeBorder;
        this.badgeIcon = preview.badgeIcon;
    }

    static fromTripReportCount(fields: {
        id: string;
        displayName: string;
        pronouns: Pronouns | null;
        profilePictureUrl: string;
        role: Role;
        selectedBadgeId: SelectedBadgeId;
        tripReportCount: number;
        deleted?: boolean;
    }): User {
        return new User(
            fields.id,
            fields.displayName,
            fields.pronouns,
            fields.profilePictureUrl,
            fields.role,
            fields.selectedBadgeId,
            badgeProgressesForCount(fields.tripReportCount),
            fields.deleted ?? false,
        );
    }

    static deletedSnapshot(id: string): User {
        return new User(id, DELETED_USER_DISPLAY_NAME, null, '', 'user', 'none', [], true);
    }

    toUserPreview(): UserPreview {
        return new UserPreview(
            this.id,
            this.displayName,
            this.profilePictureUrl,
            this.role,
            this.selectedBadgeId,
            this.deleted,
        );
    }

    progressForBadge(badgeId: BadgeId): BadgeProgress {
        if (!isBadgeId(badgeId)) {
            throw new Error(`Unknown badge id: ${JSON.stringify(badgeId)}`);
        }
        return (
            this.badgeProgresses.find((progress) => progress.badgeId === badgeId) ??
            BadgeProgress.zero(badgeId)
        );
    }

    toJSON(): UserJson {
        return {
            ...this.toUserPreview().toJSON(),
            pronouns: this.pronouns,
            badgeProgresses: this.badgeProgresses.map((progress) => progress.toJSON()),
        };
    }

    static fromJSON(value: unknown): User {
        const obj = requireObject(value, 'User');
        if (!Array.isArray(obj.badgeProgresses)) {
            throw new Error('User.badgeProgresses must be an array');
        }
        const user = new User(
            parseCognitoSub(obj.id),
            parseNonEmptyString(obj.displayName, 'displayName'),
            parsePronouns(obj.pronouns === undefined ? null : obj.pronouns),
            typeof obj.profilePictureUrl === 'string' ? obj.profilePictureUrl : '',
            parseRole(obj.role),
            parseSelectedBadgeId(obj.selectedBadgeId),
            obj.badgeProgresses.map((entry) => BadgeProgress.fromJSON(entry)),
            obj.deleted === true,
        );
        if (typeof obj.profilePictureUrl !== 'string') {
            throw new Error('profilePictureUrl must be a string');
        }
        if (typeof obj.deleted !== 'boolean') {
            throw new Error('deleted must be a boolean');
        }
        if (obj.badgeBorder !== undefined && obj.badgeBorder !== user.badgeBorder) {
            throw new Error('User.badgeBorder must match the selected badge');
        }
        if (obj.badgeIcon !== undefined && obj.badgeIcon !== user.badgeIcon) {
            throw new Error('User.badgeIcon must match the selected badge');
        }
        return user;
    }

    static fromResult(value: unknown): User {
        return User.fromJSON(value);
    }
}
