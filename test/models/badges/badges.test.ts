import { describe, it, expect } from '@jest/globals';
import { Badge } from '../../../src/models/badges/badge';
import {
    BADGE_CATALOG,
    BADGE_IDS,
    BADGES,
    badgeBorderForSelected,
    badgeCatalogEntry,
    badgeIconForSelected,
    earnedBadges,
    parseBadgeId,
    parseSelectedBadgeId,
} from '../../../src/models/badges/badges';

describe('badge catalog', () => {
    it('lists reporter badges as Badge instances separate from the model', () => {
        expect(BADGES).toHaveLength(3);
        expect(BADGES.every((badge) => badge instanceof Badge)).toBe(true);
        expect(BADGE_IDS).toEqual(['reporter1', 'reporter2', 'reporter3']);
        expect(BADGE_CATALOG.reporter2).toBe(BADGES[1]);
        expect(badgeCatalogEntry('reporter1').title).toBe('Reporter I');
        expect(badgeCatalogEntry('reporter3').unlockCount).toBe(50);
    });

    it('unlocks reporter badges at 1, 10, and 50', () => {
        expect(earnedBadges(0)).toEqual([]);
        expect(earnedBadges(1)).toEqual(['reporter1']);
        expect(earnedBadges(10)).toEqual(['reporter1', 'reporter2']);
        expect(earnedBadges(50)).toEqual(['reporter1', 'reporter2', 'reporter3']);
        expect(() => earnedBadges(-1)).toThrow('non-negative integer');
    });

    it('derives selected badge border and icon, including none', () => {
        expect(badgeBorderForSelected('none')).toBeNull();
        expect(badgeIconForSelected('none')).toBeNull();
        expect(badgeBorderForSelected('reporter1')).toBe('bronze');
        expect(badgeIconForSelected('reporter2')).toBe('tripReport');
        expect(badgeBorderForSelected('reporter3')).toBe('gold');
    });

    it('parses catalog and selected badge ids', () => {
        expect(parseBadgeId('reporter2')).toBe('reporter2');
        expect(() => parseBadgeId('none')).toThrow('Badge id');
        expect(parseSelectedBadgeId('none')).toBe('none');
        expect(parseSelectedBadgeId('reporter1')).toBe('reporter1');
        expect(() => parseSelectedBadgeId('gold')).toThrow('Selected badge');
    });
});
