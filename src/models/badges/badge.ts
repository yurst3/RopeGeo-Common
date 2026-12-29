import { parseNonEmptyString, requireObject } from '../auth/fieldValidation';
import type { BadgeBorder, UserAvatarBadgeIcon } from '../tripReport/userAvatar';

export const BADGE_BORDERS: readonly BadgeBorder[] = ['bronze', 'silver', 'gold'];
export const BADGE_ICONS: readonly UserAvatarBadgeIcon[] = ['tripReport'];

export type BadgeJson = {
    id: string;
    border: BadgeBorder;
    icon: UserAvatarBadgeIcon;
    unlockCount: number;
    title: string;
    description: string;
    category: string;
};

export function parseBadgeBorder(value: unknown): BadgeBorder {
    if (typeof value !== 'string' || !(BADGE_BORDERS as readonly string[]).includes(value)) {
        throw new Error(
            `Badge border must be one of [${BADGE_BORDERS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value as BadgeBorder;
}

export function parseBadgeIcon(value: unknown): UserAvatarBadgeIcon {
    if (typeof value !== 'string' || !(BADGE_ICONS as readonly string[]).includes(value)) {
        throw new Error(
            `Badge icon must be one of [${BADGE_ICONS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value as UserAvatarBadgeIcon;
}

export function parseUnlockCount(value: unknown): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new Error(
            `Badge unlockCount must be a positive integer, got: ${JSON.stringify(value)}`,
        );
    }
    return value;
}

/** Catalog-independent badge definition: identity, art, unlock rule, and UI strings. */
export class Badge {
    constructor(
        public readonly id: string,
        public readonly border: BadgeBorder,
        public readonly icon: UserAvatarBadgeIcon,
        public readonly unlockCount: number,
        public readonly title: string,
        public readonly description: string,
        public readonly category: string,
    ) {
        this.id = parseNonEmptyString(id, 'Badge.id');
        this.border = parseBadgeBorder(border);
        this.icon = parseBadgeIcon(icon);
        this.unlockCount = parseUnlockCount(unlockCount);
        this.title = parseNonEmptyString(title, 'Badge.title');
        this.description = parseNonEmptyString(description, 'Badge.description');
        this.category = parseNonEmptyString(category, 'Badge.category');
    }

    toJSON(): BadgeJson {
        return {
            id: this.id,
            border: this.border,
            icon: this.icon,
            unlockCount: this.unlockCount,
            title: this.title,
            description: this.description,
            category: this.category,
        };
    }

    static fromJSON(value: unknown): Badge {
        const obj = requireObject(value, 'Badge');
        return new Badge(
            parseNonEmptyString(obj.id, 'Badge.id'),
            parseBadgeBorder(obj.border),
            parseBadgeIcon(obj.icon),
            parseUnlockCount(obj.unlockCount),
            parseNonEmptyString(obj.title, 'Badge.title'),
            parseNonEmptyString(obj.description, 'Badge.description'),
            parseNonEmptyString(obj.category, 'Badge.category'),
        );
    }

    static fromResult(value: unknown): Badge {
        return Badge.fromJSON(value);
    }
}
