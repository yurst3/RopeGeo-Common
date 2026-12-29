import { describe, it, expect } from '@jest/globals';
import {
    isRopeGeoHttpError,
    RopeGeoHttpError,
} from '../../src/components/request/RopeGeoHttpError';

describe('RopeGeoHttpError', () => {
    it('keeps status and code on an Error', () => {
        const error = new RopeGeoHttpError(403, 'forbidden', 'Not allowed');
        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('RopeGeoHttpError');
        expect(error.status).toBe(403);
        expect(error.code).toBe('forbidden');
        expect(error.message).toBe('Not allowed');
        expect(isRopeGeoHttpError(error)).toBe(true);
        expect(isRopeGeoHttpError(new Error('plain'))).toBe(false);
    });
});
