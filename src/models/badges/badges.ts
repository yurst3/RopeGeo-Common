import { Badge } from './badge';

export const BadgeId = {
    Reporter1: 'reporter1',
    Reporter2: 'reporter2',
    Reporter3: 'reporter3',
} as const;
export type BadgeId = (typeof BadgeId)[keyof typeof BadgeId];

export const SelectedBadgeId = {
    None: 'none',
    ...BadgeId,
} as const;
export type SelectedBadgeId = (typeof SelectedBadgeId)[keyof typeof SelectedBadgeId];

/** Actual RopeGeo badges. Keep this list separate from the Badge model. */
export const BADGES: readonly Badge[] = [
    new Badge(
        BadgeId.Reporter1,
        'bronze',
        'tripReport',
        1,
        'Reporter I',
        'Submit 1 trip report',
        'Social',
    ),
    new Badge(
        BadgeId.Reporter2,
        'silver',
        'tripReport',
        10,
        'Reporter II',
        'Submit 10 trip reports',
        'Social',
    ),
    new Badge(
        BadgeId.Reporter3,
        'gold',
        'tripReport',
        50,
        'Reporter III',
        'Submit 50 trip reports',
        'Social',
    ),
];

export const BADGE_IDS: readonly BadgeId[] = BADGES.map((badge) => badge.id as BadgeId);

export const BADGE_CATALOG: Record<BadgeId, Badge> = {
    reporter1: BADGES[0]!,
    reporter2: BADGES[1]!,
    reporter3: BADGES[2]!,
};

export function isBadgeId(value: unknown): value is BadgeId {
    return typeof value === 'string' && (BADGE_IDS as readonly string[]).includes(value);
}

export function parseBadgeId(value: unknown): BadgeId {
    if (!isBadgeId(value)) {
        throw new Error(
            `Badge id must be one of [${BADGE_IDS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value;
}

export function isSelectedBadgeId(value: unknown): value is SelectedBadgeId {
    return value === SelectedBadgeId.None || isBadgeId(value);
}

export function parseSelectedBadgeId(value: unknown): SelectedBadgeId {
    if (!isSelectedBadgeId(value)) {
        throw new Error(
            `Selected badge must be "none" or a catalog badge id, got: ${JSON.stringify(value)}`,
        );
    }
    return value;
}

export function badgeCatalogEntry(id: BadgeId): Badge {
    return BADGE_CATALOG[parseBadgeId(id)];
}

export function badgeBorderForSelected(selectedBadgeId: SelectedBadgeId): Badge['border'] | null {
    if (selectedBadgeId === SelectedBadgeId.None) return null;
    return BADGE_CATALOG[selectedBadgeId].border;
}

export function badgeIconForSelected(
    selectedBadgeId: SelectedBadgeId,
): Badge['icon'] | null {
    if (selectedBadgeId === SelectedBadgeId.None) return null;
    return BADGE_CATALOG[selectedBadgeId].icon;
}

function assertTripReportCount(tripReportCount: number): number {
    if (
        typeof tripReportCount !== 'number' ||
        !Number.isInteger(tripReportCount) ||
        tripReportCount < 0
    ) {
        throw new Error(
            `Trip report count must be a non-negative integer, got: ${JSON.stringify(tripReportCount)}`,
        );
    }
    return tripReportCount;
}

export function earnedBadges(tripReportCount: number): BadgeId[] {
    const count = assertTripReportCount(tripReportCount);
    return BADGE_IDS.filter((id) => count >= BADGE_CATALOG[id].unlockCount);
}
