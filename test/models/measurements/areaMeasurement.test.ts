import { describe, it, expect } from '@jest/globals';
import {
    AreaMeasurement,
    SQUARE_FEET,
    SQUARE_KILOMETERS,
    SQUARE_METERS,
    SQUARE_MILES,
} from '../../../src/models/measurements/areaMeasurement';

describe('AreaMeasurement', () => {
    describe('toString', () => {
        it('abbreviates Imperial/Metric units with no space', () => {
            expect(new AreaMeasurement(200, SQUARE_FEET).toString()).toBe('200ft²');
            expect(new AreaMeasurement(5.1, SQUARE_MILES).toString()).toBe('5.1mi²');
            expect(new AreaMeasurement(61, SQUARE_METERS).toString()).toBe('61m²');
            expect(new AreaMeasurement(8.2, SQUARE_KILOMETERS).toString()).toBe('8.2km²');
        });

        it('omits the unit when showUnitName is false', () => {
            expect(new AreaMeasurement(200, SQUARE_FEET).toString(false)).toBe('200');
        });
    });

    describe('toMeasurementSystem', () => {
        it('auto-tiers Metric to m² below 1 km² and km² at or above', () => {
            const small = new AreaMeasurement(500_000, SQUARE_METERS).toMeasurementSystem('Metric');
            expect(small.unit).toEqual(SQUARE_METERS);
            expect(small.value).toBe(500_000);

            const large = new AreaMeasurement(1_000_000, SQUARE_METERS).toMeasurementSystem('Metric');
            expect(large.unit).toEqual(SQUARE_KILOMETERS);
            expect(large.value).toBeCloseTo(1, 10);
        });

        it('auto-tiers Imperial to ft² below 1 mi² and mi² at or above', () => {
            const oneMileSqMeters = 2_589_988.110336;
            const small = new AreaMeasurement(oneMileSqMeters * 0.5, SQUARE_METERS).toMeasurementSystem(
                'Imperial',
            );
            expect(small.unit).toEqual(SQUARE_FEET);
            expect(small.value).toBeCloseTo((oneMileSqMeters * 0.5) / 0.09290304, 3);

            const large = new AreaMeasurement(oneMileSqMeters, SQUARE_METERS).toMeasurementSystem(
                'Imperial',
            );
            expect(large.unit).toEqual(SQUARE_MILES);
            expect(large.value).toBeCloseTo(1, 10);
        });

        it('honors a unitName override', () => {
            const km = new AreaMeasurement(2_000_000, SQUARE_METERS).toMeasurementSystem(
                'Metric',
                'squareMeters',
            );
            expect(km.unit).toEqual(SQUARE_METERS);
            expect(km.value).toBe(2_000_000);
        });

        it('throws on a unitName that does not belong to the target system', () => {
            expect(() =>
                new AreaMeasurement(1, SQUARE_METERS).toMeasurementSystem('Metric', 'squareFeet'),
            ).toThrow(/not a valid Metric unit/);
        });

        it('converts between systems with an explicit unit', () => {
            const feet = new AreaMeasurement(1, SQUARE_METERS).toMeasurementSystem(
                'Imperial',
                'squareFeet',
            );
            expect(feet.unit).toEqual(SQUARE_FEET);
            expect(feet.value).toBeCloseTo(1 / 0.09290304, 5);
        });
    });

    describe('fromResult / coerce', () => {
        it('round-trips through JSON', () => {
            const original = new AreaMeasurement(12.5, SQUARE_KILOMETERS);
            const restored = AreaMeasurement.fromResult(original.toJSON());
            expect(restored.value).toBe(12.5);
            expect(restored.unit).toEqual(SQUARE_KILOMETERS);
            expect(restored.measurementType).toBe('area');
        });

        it('rejects Freedom units', () => {
            expect(() =>
                AreaMeasurement.fromResult({
                    value: 1,
                    measurementType: 'area',
                    unit: { measurementSystem: 'Freedom', name: 'Football Fields' },
                }),
            ).toThrow(/Imperial or Metric/);
        });

        it('coerce wraps numbers and passes instances through', () => {
            expect(AreaMeasurement.coerce(null, SQUARE_METERS)).toBeNull();
            expect(AreaMeasurement.coerce(10, SQUARE_METERS)).toEqual(
                new AreaMeasurement(10, SQUARE_METERS),
            );
            const existing = new AreaMeasurement(3, SQUARE_FEET);
            expect(AreaMeasurement.coerce(existing, SQUARE_METERS)).toBe(existing);
        });
    });
});
