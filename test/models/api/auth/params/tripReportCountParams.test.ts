import { describe, it, expect } from '@jest/globals';
import { TripReportCountParams } from '../../../../../src/models/api/auth/params/tripReportCountParams';

describe('TripReportCountParams', () => {
    it('accepts zero and positive integers', () => {
        expect(new TripReportCountParams(0).toRequestBody()).toEqual({ count: 0 });
        expect(TripReportCountParams.fromRequestBody({ count: 4 }).count).toBe(4);
    });

    it('parses a JSON string body', () => {
        expect(TripReportCountParams.fromRequestBody('{"count":2}').count).toBe(2);
    });

    it('rejects negative, fractional, and non-numeric counts', () => {
        expect(() => new TripReportCountParams(-1)).toThrow('non-negative integer');
        expect(() => TripReportCountParams.fromRequestBody({ count: 1.5 })).toThrow(
            'non-negative integer',
        );
        expect(() => TripReportCountParams.fromRequestBody({ count: '2' })).toThrow(
            'non-negative integer',
        );
        expect(() => TripReportCountParams.fromRequestBody(null)).toThrow(
            'TripReportCountParams must be an object',
        );
    });
});
