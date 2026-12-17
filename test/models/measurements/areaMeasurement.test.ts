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

        it('rounds to 2 decimal places and drops trailing zeros', () => {
            expect(new AreaMeasurement(1.234, SQUARE_METERS).toString()).toBe('1.23m²');
            expect(new AreaMeasurement(1.2, SQUARE_METERS).toString()).toBe('1.2m²');
            expect(new AreaMeasurement(1.995, SQUARE_FEET).toString()).toBe('2ft²');
            expect(new AreaMeasurement(2_660_000, SQUARE_FEET).toString()).toBe('2660000ft²');
        });

        it('omits the unit when showUnitName is false', () => {
            expect(new AreaMeasurement(200, SQUARE_FEET).toString(false)).toBe('200');
        });
    });

    describe('toMeasurementSystem', () => {
        it('auto-tiers Metric to km² when m² has 7 digits (>= 1_000_000)', () => {
            const small = new AreaMeasurement(999_999, SQUARE_METERS).toMeasurementSystem('Metric');
            expect(small.unit).toEqual(SQUARE_METERS);
            expect(small.value).toBe(999_999);

            const large = new AreaMeasurement(1_000_000, SQUARE_METERS).toMeasurementSystem('Metric');
            expect(large.unit).toEqual(SQUARE_KILOMETERS);
            expect(large.value).toBe(1);
        });

        it('auto-tiers Imperial to mi² when ft² has 7 digits (>= 1_000_000)', () => {
            // 500_000 ft² stays in square feet.
            const smallFt = 500_000;
            const smallMeters = smallFt * 0.09290304;
            const small = new AreaMeasurement(smallMeters, SQUARE_METERS).toMeasurementSystem(
                'Imperial',
            );
            expect(small.unit).toEqual(SQUARE_FEET);
            expect(small.value).toBe(smallFt);

            // 1_000_000 ft² switches to square miles.
            const largeFt = 1_000_000;
            const largeMeters = largeFt * 0.09290304;
            const large = new AreaMeasurement(largeMeters, SQUARE_METERS).toMeasurementSystem(
                'Imperial',
            );
            expect(large.unit).toEqual(SQUARE_MILES);
            expect(large.value).toBeCloseTo(largeFt / (5280 * 5280), 2);
            expect(large.toString()).toMatch(/mi²$/);
            expect(large.toString()).not.toMatch(/e\+/);
        });

        it('rounds converted values to 2 decimal places', () => {
            const feet = new AreaMeasurement(1, SQUARE_METERS).toMeasurementSystem(
                'Imperial',
                'squareFeet',
            );
            expect(feet.value).toBe(10.76);
            expect(feet.toString()).toBe('10.76ft²');
        });

        it('honors a unitName override', () => {
            const meters = new AreaMeasurement(2_000_000, SQUARE_METERS).toMeasurementSystem(
                'Metric',
                'squareMeters',
            );
            expect(meters.unit).toEqual(SQUARE_METERS);
            expect(meters.value).toBe(2_000_000);
        });

        it('throws on a unitName that does not belong to the target system', () => {
            expect(() =>
                new AreaMeasurement(1, SQUARE_METERS).toMeasurementSystem('Metric', 'squareFeet'),
            ).toThrow(/not a valid Metric unit/);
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
