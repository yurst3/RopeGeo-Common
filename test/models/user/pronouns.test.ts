import { describe, it, expect } from '@jest/globals';
import { isPronouns, parsePronouns } from '../../../src/models/user/pronouns';

describe('pronouns', () => {
    it('accepts catalog values and null', () => {
        expect(isPronouns('He/Him')).toBe(true);
        expect(parsePronouns('She/Her')).toBe('She/Her');
        expect(parsePronouns('They/Them')).toBe('They/Them');
        expect(parsePronouns(null)).toBeNull();
    });

    it('rejects unknown values', () => {
        expect(isPronouns('Xe/Xem')).toBe(false);
        expect(() => parsePronouns('Xe/Xem')).toThrow('Pronouns must be null or one of');
        expect(() => parsePronouns(undefined)).toThrow('Pronouns must be null or one of');
    });
});
