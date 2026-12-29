import { describe, it, expect } from '@jest/globals';
import { Badge } from '../../../src/models/badges/badge';

const VALID = {
    id: 'reporter1',
    border: 'bronze' as const,
    icon: 'tripReport' as const,
    unlockCount: 1,
    title: 'Reporter I',
    description: 'Submit 1 trip report',
    category: 'Social',
};

describe('Badge', () => {
    it('round-trips JSON and trims string fields', () => {
        const badge = new Badge(
            ' reporter1 ',
            'bronze',
            'tripReport',
            1,
            ' Reporter I ',
            ' Submit 1 trip report ',
            ' Social ',
        );
        expect(badge.id).toBe('reporter1');
        expect(badge.title).toBe('Reporter I');
        expect(Badge.fromJSON(badge.toJSON()).toJSON()).toEqual(badge.toJSON());
        expect(Badge.fromResult(VALID).unlockCount).toBe(1);
    });

    it('rejects invalid border, icon, unlock count, and empty strings', () => {
        expect(() => Badge.fromJSON({ ...VALID, border: 'platinum' })).toThrow('Badge border');
        expect(() => Badge.fromJSON({ ...VALID, icon: 'star' })).toThrow('Badge icon');
        expect(() => Badge.fromJSON({ ...VALID, unlockCount: 0 })).toThrow('unlockCount');
        expect(() => Badge.fromJSON({ ...VALID, unlockCount: 1.5 })).toThrow('unlockCount');
        expect(() => new Badge('', 'bronze', 'tripReport', 1, 'T', 'D', 'C')).toThrow('Badge.id');
        expect(() => Badge.fromJSON({ ...VALID, title: '  ' })).toThrow('Badge.title');
        expect(() => Badge.fromJSON(null)).toThrow('Badge must be an object');
    });
});
