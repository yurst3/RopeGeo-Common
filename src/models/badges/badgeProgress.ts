import { requireObject } from '../auth/fieldValidation';
import {
    BADGE_IDS,
    badgeCatalogEntry,
    parseBadgeId,
    type BadgeId,
} from './badges';

export type BadgeProgressJson = {
    badgeId: BadgeId;
    earned: boolean;
    progressCurrent: number;
    progressTotal: number;
};

export class BadgeProgress {
    constructor(
        public readonly badgeId: BadgeId,
        public readonly earned: boolean,
        public readonly progressCurrent: number,
        public readonly progressTotal: number,
    ) {
        parseBadgeId(badgeId);
        if (typeof earned !== 'boolean') {
            throw new Error(`BadgeProgress.earned must be a boolean, got: ${typeof earned}`);
        }
        if (!Number.isInteger(progressCurrent) || progressCurrent < 0) {
            throw new Error('BadgeProgress.progressCurrent must be a non-negative integer');
        }
        if (!Number.isInteger(progressTotal) || progressTotal < 1) {
            throw new Error('BadgeProgress.progressTotal must be a positive integer');
        }
        const catalogTotal = badgeCatalogEntry(badgeId).unlockCount;
        if (progressTotal !== catalogTotal) {
            throw new Error(
                `BadgeProgress.progressTotal for ${badgeId} must be ${catalogTotal}, got: ${progressTotal}`,
            );
        }
        if (progressCurrent > progressTotal) {
            throw new Error('BadgeProgress.progressCurrent cannot exceed progressTotal');
        }
        if (earned !== progressCurrent >= progressTotal) {
            throw new Error('BadgeProgress.earned must match whether progress is complete');
        }
    }

    static zero(badgeId: BadgeId): BadgeProgress {
        const badge = badgeCatalogEntry(badgeId);
        return new BadgeProgress(badge.id as BadgeId, false, 0, badge.unlockCount);
    }

    static forCount(badgeId: BadgeId, tripReportCount: number): BadgeProgress {
        if (
            typeof tripReportCount !== 'number' ||
            !Number.isInteger(tripReportCount) ||
            tripReportCount < 0
        ) {
            throw new Error(
                `Trip report count must be a non-negative integer, got: ${JSON.stringify(tripReportCount)}`,
            );
        }
        const badge = badgeCatalogEntry(badgeId);
        const progressCurrent = Math.min(tripReportCount, badge.unlockCount);
        return new BadgeProgress(
            badge.id as BadgeId,
            tripReportCount >= badge.unlockCount,
            progressCurrent,
            badge.unlockCount,
        );
    }

    toJSON(): BadgeProgressJson {
        return {
            badgeId: this.badgeId,
            earned: this.earned,
            progressCurrent: this.progressCurrent,
            progressTotal: this.progressTotal,
        };
    }

    static fromJSON(value: unknown): BadgeProgress {
        const obj = requireObject(value, 'BadgeProgress');
        return new BadgeProgress(
            parseBadgeId(obj.badgeId),
            obj.earned as boolean,
            obj.progressCurrent as number,
            obj.progressTotal as number,
        );
    }

    static fromResult(value: unknown): BadgeProgress {
        return BadgeProgress.fromJSON(value);
    }
}

/** Progress entries for badges whose current progress is greater than 0. */
export function badgeProgressesForCount(tripReportCount: number): BadgeProgress[] {
    return BADGE_IDS.map((id) => BadgeProgress.forCount(id, tripReportCount)).filter(
        (progress) => progress.progressCurrent > 0,
    );
}

export function progressForBadgeCount(
    badgeId: BadgeId,
    tripReportCount: number,
): BadgeProgress {
    return BadgeProgress.forCount(badgeId, tripReportCount);
}
