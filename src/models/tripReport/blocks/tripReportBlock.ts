import type { TripReportMapBlockJson } from './map/tripReportMapBlock';
import type { TripReportMediaBlockJson } from './media/tripReportMediaBlock';
import type { TripReportTextBlockJson } from './text/tripReportTextBlock';
import { TRIP_REPORT_BLOCK_TYPES, TripReportBlockType } from './tripReportBlockType';

/** Serialized form of any {@link TripReportBlock}. */
export type TripReportBlockJson =
    | TripReportTextBlockJson
    | TripReportMapBlockJson
    | TripReportMediaBlockJson;

/** App-owned soft character caps passed in when parsing text and media blocks. */
export type TripReportBlockCharacterLimits = {
    textHeaderCharacterLimit: number;
    textBodyCharacterLimit: number;
    mediaCaptionCharacterLimit: number;
};

const tripReportBlockParsers = new Map<
    TripReportBlockType,
    (result: unknown, limits: TripReportBlockCharacterLimits) => TripReportBlock
>();

export function registerTripReportBlockParser(
    blockType: TripReportBlockType,
    parse: (result: unknown, limits: TripReportBlockCharacterLimits) => TripReportBlock,
): void {
    tripReportBlockParsers.set(blockType, parse);
}

/**
 * Base type for trip report content blocks (text, map, media). Use
 * {@link TripReportBlock.fromResult} to parse stored `blockType` payloads.
 */
export abstract class TripReportBlock {
    abstract readonly blockType: TripReportBlockType;
    readonly id: string;

    protected constructor(id: string) {
        TripReportBlock.assertNonEmptyString(id, 'TripReportBlock.id');
        this.id = id;
    }

    /** Serialized shape suitable for JSON persistence; read back with {@link fromResult}. */
    abstract toJSON(): TripReportBlockJson;

    /**
     * Validates `blockType` and delegates to the matching block parser.
     */
    static fromResult(result: unknown, limits: TripReportBlockCharacterLimits): TripReportBlock {
        if (result == null || typeof result !== 'object') {
            throw new Error('TripReportBlock result must be an object');
        }
        const r = result as Record<string, unknown>;
        const bt = r.blockType;
        if (typeof bt !== 'string' || !TRIP_REPORT_BLOCK_TYPES.has(bt)) {
            throw new Error(
                `TripReportBlock.blockType must be one of [${[...TRIP_REPORT_BLOCK_TYPES].join(', ')}], got: ${JSON.stringify(bt)}`,
            );
        }
        const parser = tripReportBlockParsers.get(bt as TripReportBlockType);
        if (parser === undefined) {
            throw new Error(`No TripReportBlock parser registered for blockType ${JSON.stringify(bt)}`);
        }
        return parser(result, limits);
    }

    static assertNonEmptyString(value: unknown, context: string): string {
        if (typeof value !== 'string' || value.trim().length === 0) {
            throw new Error(`${context} must be a non-empty string`);
        }
        return value;
    }

    /** `value` when it's a string, `fallback` when it's missing; throws for any other type. */
    static parseOptionalString(value: unknown, context: string, fallback = ''): string {
        if (value === undefined || value === null) return fallback;
        if (typeof value !== 'string') {
            throw new Error(`${context} must be a string, got: ${typeof value}`);
        }
        return value;
    }

    /** Checks `result` is an object whose `blockType` is `expected`. */
    protected static assertBlockType(
        result: unknown,
        expected: TripReportBlockType,
        context: string,
    ): Record<string, unknown> {
        if (result == null || typeof result !== 'object' || Array.isArray(result)) {
            throw new Error(`${context} result must be an object`);
        }
        const r = result as Record<string, unknown>;
        if (r.blockType !== expected) {
            throw new Error(`${context}.blockType must be "${expected}", got: ${JSON.stringify(r.blockType)}`);
        }
        return r;
    }
}
