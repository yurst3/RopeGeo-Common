import { describe, it, expect, jest } from '@jest/globals';
import {
    TripReportFeatureRef,
    parseTripReportLinkTarget,
} from '../../../../../../src/models';

describe('TripReportFeatureRef', () => {
    it('compares, keys, and round-trips', () => {
        const ref = new TripReportFeatureRef('map-1', 'marker-1');
        expect(ref.equals(new TripReportFeatureRef('map-1', 'marker-1'))).toBe(true);
        expect(ref.equals(new TripReportFeatureRef('map-2', 'marker-1'))).toBe(false);
        expect(ref.equals(undefined)).toBe(false);
        expect(ref.key).toBe(new TripReportFeatureRef('map-1', 'marker-1').key);
        expect(ref.key).not.toBe(new TripReportFeatureRef('map-1', 'marker-2').key);
        expect(TripReportFeatureRef.fromJSON(ref.toJSON()).equals(ref)).toBe(true);
    });

    it('rejects blank ids and bad JSON', () => {
        expect(() => new TripReportFeatureRef('', 'x')).toThrow();
        expect(() => new TripReportFeatureRef('x', ' ')).toThrow();
        expect(() => TripReportFeatureRef.fromJSON('nope')).toThrow();
    });

    it('parseOptional drops malformed values without throwing', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        expect(TripReportFeatureRef.parseOptional(undefined)).toBeUndefined();
        expect(TripReportFeatureRef.parseOptional({ mapBlockId: 1 })).toBeUndefined();
        warn.mockRestore();
    });
});

describe('parseTripReportLinkTarget', () => {
    it('parses text and media targets', () => {
        expect(parseTripReportLinkTarget({ kind: 'text', blockId: 't1' })).toEqual({
            kind: 'text',
            blockId: 't1',
        });
        expect(parseTripReportLinkTarget({ kind: 'media', blockId: 'm1', itemId: 'i1' })).toEqual({
            kind: 'media',
            blockId: 'm1',
            itemId: 'i1',
        });
    });

    it('rejects malformed targets', () => {
        expect(() => parseTripReportLinkTarget(null)).toThrow();
        expect(() => parseTripReportLinkTarget({ kind: 'text', blockId: '' })).toThrow();
        expect(() => parseTripReportLinkTarget({ kind: 'media', blockId: 'm1' })).toThrow();
        expect(() => parseTripReportLinkTarget({ kind: 'other', blockId: 'x' })).toThrow();
    });
});
