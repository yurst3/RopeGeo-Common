export type TripReportFeatureRefJson = {
    mapBlockId: string;
    featureId: string;
};

/**
 * Points at one linkable feature (a marker or line segment) on a map block. Feature ids are only
 * unique within a map block, so the map block id is part of the reference.
 */
export class TripReportFeatureRef {
    readonly mapBlockId: string;
    readonly featureId: string;

    constructor(mapBlockId: string, featureId: string) {
        this.mapBlockId = assertNonEmptyString(mapBlockId, 'TripReportFeatureRef.mapBlockId');
        this.featureId = assertNonEmptyString(featureId, 'TripReportFeatureRef.featureId');
    }

    /** A string that is equal for equal references, usable as a Map or Set key. */
    get key(): string {
        return JSON.stringify([this.mapBlockId, this.featureId]);
    }

    equals(other: TripReportFeatureRef | null | undefined): boolean {
        return other != null && other.mapBlockId === this.mapBlockId && other.featureId === this.featureId;
    }

    toJSON(): TripReportFeatureRefJson {
        return { mapBlockId: this.mapBlockId, featureId: this.featureId };
    }

    /** Throws when `json` is not an object with two non-empty string ids. */
    static fromJSON(json: unknown): TripReportFeatureRef {
        if (json == null || typeof json !== 'object' || Array.isArray(json)) {
            throw new Error('TripReportFeatureRef JSON must be an object');
        }
        const r = json as Record<string, unknown>;
        return new TripReportFeatureRef(r.mapBlockId as string, r.featureId as string);
    }

    /** Like {@link fromJSON}, but a missing or malformed value becomes `undefined`. */
    static parseOptional(json: unknown): TripReportFeatureRef | undefined {
        if (json === undefined || json === null) return undefined;
        try {
            return TripReportFeatureRef.fromJSON(json);
        } catch (error) {
            console.warn('[TripReportFeatureRef] dropped invalid link', error);
            return undefined;
        }
    }
}

/** The text block or media item that holds a link, as listed by {@link TripReport.featureLinkTargetsFor}. */
export type TripReportLinkTarget =
    | { kind: 'text'; blockId: string }
    | { kind: 'media'; blockId: string; itemId: string };

/** Throws unless `value` is a link target; used when parsing undo entries. */
export function parseTripReportLinkTarget(value: unknown): TripReportLinkTarget {
    if (value == null || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('TripReportLinkTarget must be an object');
    }
    const r = value as Record<string, unknown>;
    if (r.kind === 'text') {
        return { kind: 'text', blockId: assertNonEmptyString(r.blockId, 'TripReportLinkTarget.blockId') };
    }
    if (r.kind === 'media') {
        return {
            kind: 'media',
            blockId: assertNonEmptyString(r.blockId, 'TripReportLinkTarget.blockId'),
            itemId: assertNonEmptyString(r.itemId, 'TripReportLinkTarget.itemId'),
        };
    }
    throw new Error(`TripReportLinkTarget.kind must be "text" or "media", got: ${JSON.stringify(r.kind)}`);
}

function assertNonEmptyString(value: unknown, context: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(`${context} must be a non-empty string`);
    }
    return value;
}
