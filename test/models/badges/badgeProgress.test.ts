import { describe, it, expect } from '@jest/globals';
import {
    BadgeProgress,
    badgeProgressesForCount,
    progressForBadgeCount,
} from '../../../src/models/badges/badgeProgress';

describe('BadgeProgress', () => {
    it('round-trips JSON and builds zero or counted progress from the catalog', () => {
        const progress = BadgeProgress.forCount('reporter2', 3);
        expect(progress).toBeInstanceOf(BadgeProgress);
        expect(progress.toJSON()).toEqual({
            badgeId: 'reporter2',
            earned: false,
            progressCurrent: 3,
            progressTotal: 10,
        });
        expect(BadgeProgress.fromJSON(progress.toJSON()).toJSON()).toEqual(progress.toJSON());
        expect(BadgeProgress.fromResult(progress.toJSON()).earned).toBe(false);
        expect(BadgeProgress.zero('reporter3').toJSON()).toEqual({
            badgeId: 'reporter3',
            earned: false,
            progressCurrent: 0,
            progressTotal: 50,
        });
        expect(progressForBadgeCount('reporter1', 4).earned).toBe(true);
        expect(progressForBadgeCount('reporter1', 4).progressCurrent).toBe(1);
    });

    it('omits badges with no progress', () => {
        expect(badgeProgressesForCount(0)).toEqual([]);
        expect(badgeProgressesForCount(3).map((progress) => progress.toJSON())).toEqual([
            {
                badgeId: 'reporter1',
                earned: true,
                progressCurrent: 1,
                progressTotal: 1,
            },
            {
                badgeId: 'reporter2',
                earned: false,
                progressCurrent: 3,
                progressTotal: 10,
            },
            {
                badgeId: 'reporter3',
                earned: false,
                progressCurrent: 3,
                progressTotal: 50,
            },
        ]);
    });

    it('rejects unknown badges, mismatched totals, and inconsistent earned flags', () => {
        expect(() => BadgeProgress.fromJSON(null)).toThrow('BadgeProgress must be an object');
        expect(
            () =>
                BadgeProgress.fromJSON({
                    badgeId: 'gold',
                    earned: false,
                    progressCurrent: 0,
                    progressTotal: 1,
                }),
        ).toThrow('Badge id');
        expect(() => new BadgeProgress('reporter1', false, 0, 10)).toThrow('progressTotal');
        expect(() => new BadgeProgress('reporter2', false, 11, 10)).toThrow(
            'cannot exceed progressTotal',
        );
        expect(() => new BadgeProgress('reporter2', true, 3, 10)).toThrow(
            'earned must match whether progress is complete',
        );
        expect(() => new BadgeProgress('reporter2', false, -1, 10)).toThrow(
            'non-negative integer',
        );
        expect(() => new BadgeProgress('reporter2', 'yes' as unknown as boolean, 3, 10)).toThrow(
            'earned must be a boolean',
        );
        expect(() => new BadgeProgress('reporter2', false, 0, 0)).toThrow(
            'progressTotal must be a positive integer',
        );
        expect(() => BadgeProgress.forCount('reporter1', -1)).toThrow('non-negative integer');
        expect(() => badgeProgressesForCount(1.5)).toThrow('non-negative integer');
    });
});
