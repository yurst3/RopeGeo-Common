// Temporary model until the backend defines users.

import { createUuidV4 } from './createUuidV4';

export type BadgeBorder = 'bronze' | 'silver' | 'gold';

/** @deprecated Use {@link BadgeBorder}. */
export type UserAvatarBadgeRank = BadgeBorder;

/** Identifies the artwork drawn inside a badge medal. */
export type UserAvatarBadgeIcon = 'tripReport';

const BADGE_BORDERS: readonly BadgeBorder[] = ['bronze', 'silver', 'gold'];
const BADGE_ICONS: readonly UserAvatarBadgeIcon[] = ['tripReport'];

export type UserAvatarFields = {
    name: string;
    /** URL or local file path; undefined when the user has no profile image. */
    profileImage?: string;
    /** Null when the user has no badge selected. */
    badgeBorder: BadgeBorder | null;
    /** Null when the user has no badge selected. */
    badgeIcon: UserAvatarBadgeIcon | null;
};

export type UserAvatarJson = UserAvatarFields & {
    id: string;
    /** Legacy field accepted by {@link UserAvatar.fromJSON}. */
    badgeRank?: BadgeBorder | null;
};

function parseBadgeBorder(value: unknown): BadgeBorder | null {
    return BADGE_BORDERS.includes(value as BadgeBorder) ? (value as BadgeBorder) : null;
}

/** What's needed to draw a user's profile image with their selected badge. */
export class UserAvatar {
    readonly id: string;
    readonly name: string;
    readonly profileImage?: string;
    readonly badgeBorder: BadgeBorder | null;
    readonly badgeIcon: UserAvatarBadgeIcon | null;

    constructor(
        id: string,
        name: string,
        profileImage: string | undefined,
        badgeBorder: BadgeBorder | null,
        badgeIcon: UserAvatarBadgeIcon | null,
    ) {
        this.id = id;
        this.name = name;
        this.profileImage = profileImage;
        this.badgeBorder = badgeBorder;
        this.badgeIcon = badgeIcon;
    }

    /** Creates an avatar with a new random id. */
    static create(fields: UserAvatarFields): UserAvatar {
        return new UserAvatar(
            createUuidV4(),
            fields.name,
            fields.profileImage,
            fields.badgeBorder,
            fields.badgeIcon,
        );
    }

    toJSON(): UserAvatarJson {
        const json: UserAvatarJson = {
            id: this.id,
            name: this.name,
            badgeBorder: this.badgeBorder,
            badgeIcon: this.badgeIcon,
        };
        if (this.profileImage != null) json.profileImage = this.profileImage;
        return json;
    }

    /** Unknown badge values load as no badge. Accepts legacy `badgeRank`. */
    static fromJSON(json: UserAvatarJson): UserAvatar {
        const raw = json as UserAvatarJson & { badgeRank?: unknown };
        const borderValue =
            raw.badgeBorder !== undefined ? raw.badgeBorder : raw.badgeRank;
        return new UserAvatar(
            String(json.id),
            String(json.name ?? ''),
            typeof json.profileImage === 'string' ? json.profileImage : undefined,
            parseBadgeBorder(borderValue),
            BADGE_ICONS.includes(json.badgeIcon as UserAvatarBadgeIcon) ? json.badgeIcon : null,
        );
    }
}
