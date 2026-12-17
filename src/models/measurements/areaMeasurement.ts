import { Measurement } from './measurement';

export type AreaImperialSystem = {
    measurementSystem: 'Imperial';
    name: 'squareFeet' | 'squareMiles';
};
export type AreaMetricSystem = {
    measurementSystem: 'Metric';
    name: 'squareMeters' | 'squareKilometers';
};
export type AreaMeasurementUnit = AreaImperialSystem | AreaMetricSystem;
export type AreaMeasurementSystem = 'Imperial' | 'Metric';

/** Convenience unit descriptors for area. Values are typically stored in square meters. */
export const SQUARE_FEET: AreaImperialSystem = {
    measurementSystem: 'Imperial',
    name: 'squareFeet',
};
export const SQUARE_MILES: AreaImperialSystem = {
    measurementSystem: 'Imperial',
    name: 'squareMiles',
};
export const SQUARE_METERS: AreaMetricSystem = {
    measurementSystem: 'Metric',
    name: 'squareMeters',
};
export const SQUARE_KILOMETERS: AreaMetricSystem = {
    measurementSystem: 'Metric',
    name: 'squareKilometers',
};

type StandardAreaName = 'squareFeet' | 'squareMiles' | 'squareMeters' | 'squareKilometers';

/** Area of one unit of each Imperial/Metric name, expressed in square meters. */
const SQUARE_METERS_PER_UNIT: Record<StandardAreaName, number> = {
    squareMeters: 1,
    squareKilometers: 1_000_000,
    squareFeet: 0.09290304,
    squareMiles: 2_589_988.110336,
};

const IMPERIAL_NAMES: readonly StandardAreaName[] = ['squareFeet', 'squareMiles'];
const METRIC_NAMES: readonly StandardAreaName[] = ['squareMeters', 'squareKilometers'];

/**
 * Switch from the small unit (m² / ft²) to the large unit (km² / mi²) once the small-unit
 * magnitude reaches 7 digits.
 */
const LARGE_UNIT_THRESHOLD = 1_000_000;

/** An area with an explicit unit, convertible between Imperial and Metric (no Freedom units). */
export class AreaMeasurement extends Measurement {
    readonly measurementType = 'area' as const;
    declare readonly unit: AreaMeasurementUnit;

    constructor(value: number, unit: AreaMeasurementUnit) {
        super(value, unit);
    }

    /**
     * Converts to the given system. With no `unitName`, picks the auto tier: uses km² / mi² when
     * the value in m² / ft² is ≥ {@link LARGE_UNIT_THRESHOLD} (7 digits), otherwise m² / ft².
     * The converted value is rounded to 2 decimal places.
     */
    toMeasurementSystem(system: AreaMeasurementSystem, unitName?: string): AreaMeasurement {
        const squareMeters = this.value * SQUARE_METERS_PER_UNIT[this.unit.name];
        const targetName =
            unitName != null
                ? assertStandardUnit(system, unitName)
                : AreaMeasurement.autoTierName(squareMeters, system);
        const value = roundToTwoDecimals(squareMeters / SQUARE_METERS_PER_UNIT[targetName]);
        const targetUnit: AreaMeasurementUnit =
            system === 'Imperial'
                ? { measurementSystem: 'Imperial', name: targetName as 'squareFeet' | 'squareMiles' }
                : {
                      measurementSystem: 'Metric',
                      name: targetName as 'squareMeters' | 'squareKilometers',
                  };
        return new AreaMeasurement(value, targetUnit);
    }

    /**
     * Area display rounds to 2 decimal places (trailing zeros dropped) instead of the shared
     * length/time scientific-notation rules, so large ft²/m² values are not shown as `2.66e+6`.
     */
    toString(showUnitName = true): string {
        const formatted = formatAreaValue(this.value);
        if (!showUnitName) {
            return formatted;
        }
        return `${formatted}${this.abbreviate()}`;
    }

    protected abbreviate(): string {
        switch (this.unit.name) {
            case 'squareFeet':
                return 'ft²';
            case 'squareMiles':
                return 'mi²';
            case 'squareMeters':
                return 'm²';
            case 'squareKilometers':
                return 'km²';
        }
    }

    /**
     * Metric: km² when m² ≥ 1_000_000, else m². Imperial: mi² when ft² ≥ 1_000_000, else ft².
     */
    private static autoTierName(
        squareMeters: number,
        system: AreaMeasurementSystem,
    ): StandardAreaName {
        if (system === 'Metric') {
            return squareMeters >= LARGE_UNIT_THRESHOLD ? 'squareKilometers' : 'squareMeters';
        }
        const squareFeet = squareMeters / SQUARE_METERS_PER_UNIT.squareFeet;
        return squareFeet >= LARGE_UNIT_THRESHOLD ? 'squareMiles' : 'squareFeet';
    }

    static fromResult(json: unknown): AreaMeasurement {
        if (json == null || typeof json !== 'object') {
            throw new Error('AreaMeasurement result must be an object');
        }
        const r = json as Record<string, unknown>;
        if (r.measurementType !== 'area') {
            throw new Error(
                `AreaMeasurement.measurementType must be "area", got: ${JSON.stringify(r.measurementType)}`,
            );
        }
        if (typeof r.value !== 'number' || !Number.isFinite(r.value)) {
            throw new Error(
                `AreaMeasurement.value must be a finite number, got: ${JSON.stringify(r.value)}`,
            );
        }
        return new AreaMeasurement(r.value, parseAreaUnit(r.unit));
    }

    static coerce(value: unknown, defaultUnit: AreaMeasurementUnit): AreaMeasurement | null {
        if (value == null) {
            return null;
        }
        if (value instanceof AreaMeasurement) {
            return value;
        }
        if (typeof value === 'number') {
            if (!Number.isFinite(value)) {
                throw new Error(
                    `AreaMeasurement.coerce: numeric value must be finite, got: ${value}`,
                );
            }
            return new AreaMeasurement(value, defaultUnit);
        }
        return AreaMeasurement.fromResult(value);
    }
}

function roundToTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
}

/** Rounds to 2 decimal places and drops trailing zeros (`1.20` → `1.2`, `3.00` → `3`). */
function formatAreaValue(value: number): string {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`formatAreaValue: value must be a finite number, got: ${value}`);
    }
    if (value === 0) {
        return '0';
    }
    return String(roundToTwoDecimals(value));
}

function assertStandardUnit(system: AreaMeasurementSystem, name: string): StandardAreaName {
    const allowed = system === 'Imperial' ? IMPERIAL_NAMES : METRIC_NAMES;
    if (!(allowed as readonly string[]).includes(name)) {
        throw new Error(
            `AreaMeasurement: "${name}" is not a valid ${system} unit (expected one of [${allowed.join(', ')}])`,
        );
    }
    return name as StandardAreaName;
}

function parseAreaUnit(u: unknown): AreaMeasurementUnit {
    if (u == null || typeof u !== 'object') {
        throw new Error('AreaMeasurement.unit must be an object');
    }
    const o = u as Record<string, unknown>;
    const { measurementSystem, name } = o;
    if (typeof name !== 'string') {
        throw new Error('AreaMeasurement.unit.name must be a string');
    }
    if (measurementSystem === 'Imperial') {
        return {
            measurementSystem: 'Imperial',
            name: assertStandardUnit('Imperial', name) as 'squareFeet' | 'squareMiles',
        };
    }
    if (measurementSystem === 'Metric') {
        return {
            measurementSystem: 'Metric',
            name: assertStandardUnit('Metric', name) as 'squareMeters' | 'squareKilometers',
        };
    }
    throw new Error(
        `AreaMeasurement.unit.measurementSystem must be Imperial or Metric, got: ${JSON.stringify(measurementSystem)}`,
    );
}
