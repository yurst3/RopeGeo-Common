import { describe, it, expect } from '@jest/globals';
import { SelectBadgeParams } from '../../../../../src/models/api/auth/params/selectBadgeParams';

describe('SelectBadgeParams', () => {
    it('accepts none and catalog badge ids', () => {
        expect(new SelectBadgeParams('none').toRequestBody()).toEqual({ badgeId: 'none' });
        expect(SelectBadgeParams.fromRequestBody({ badgeId: 'reporter2' }).badgeId).toBe('reporter2');
    });

    it('parses a JSON string body', () => {
        expect(SelectBadgeParams.fromRequestBody('{"badgeId":"reporter1"}').badgeId).toBe(
            'reporter1',
        );
    });

    it('rejects unknown badges and non-object bodies', () => {
        expect(() => new SelectBadgeParams('gold' as 'none')).toThrow();
        expect(() => SelectBadgeParams.fromRequestBody({ badgeId: 'gold' })).toThrow();
        expect(() => SelectBadgeParams.fromRequestBody(null)).toThrow(
            'SelectBadgeParams must be an object',
        );
    });
});
