import { createUuidV4 } from '../../createUuidV4';

export enum TripReportMediaKind {
    Image = 'image',
    Video = 'video',
}

export const TRIP_REPORT_MEDIA_KINDS: readonly TripReportMediaKind[] = Object.values(TripReportMediaKind);

export type TripReportMediaItemJson = {
    id: string;
    assetId: string;
    kind: TripReportMediaKind;
    caption: string;
};

export type TripReportMediaItemFields = {
    assetId: string;
    kind: TripReportMediaKind;
    caption?: string;
};

/**
 * One media file referenced by a trip report media block. `assetId` is a Photos / MediaStore
 * identifier; the app resolves it at display time and handles missing assets in the UI.
 */
export class TripReportMediaItem {
    readonly id: string;
    /** Durable library asset id (not a temporary picker cache URI). */
    readonly assetId: string;
    readonly kind: TripReportMediaKind;
    readonly caption: string;

    constructor(id: string, assetId: string, kind: TripReportMediaKind, caption = '') {
        this.id = assertNonEmptyString(id, 'TripReportMediaItem.id');
        this.assetId = assertNonEmptyString(assetId, 'TripReportMediaItem.assetId');
        this.kind = assertMediaKind(kind, 'TripReportMediaItem.kind');
        this.caption = caption;
    }

    static create(fields: TripReportMediaItemFields): TripReportMediaItem {
        return new TripReportMediaItem(
            createUuidV4(),
            fields.assetId,
            fields.kind,
            fields.caption ?? '',
        );
    }

    withCaption(caption: string): TripReportMediaItem {
        return new TripReportMediaItem(this.id, this.assetId, this.kind, caption);
    }

    /** Replaces the library reference while keeping this item's id (and caption unless overridden). */
    withAsset(assetId: string, kind: TripReportMediaKind, caption = this.caption): TripReportMediaItem {
        return new TripReportMediaItem(this.id, assetId, kind, caption);
    }

    toJSON(): TripReportMediaItemJson {
        return {
            id: this.id,
            assetId: this.assetId,
            kind: this.kind,
            caption: this.caption,
        };
    }

    static fromJSON(json: TripReportMediaItemJson): TripReportMediaItem {
        if (json == null || typeof json !== 'object' || Array.isArray(json)) {
            throw new Error('TripReportMediaItem JSON must be an object');
        }
        const r = json as unknown as Record<string, unknown>;
        return new TripReportMediaItem(
            assertNonEmptyString(r.id, 'TripReportMediaItem.id'),
            assertNonEmptyString(r.assetId, 'TripReportMediaItem.assetId'),
            assertMediaKind(r.kind, 'TripReportMediaItem.kind'),
            parseOptionalString(r.caption, 'TripReportMediaItem.caption'),
        );
    }
}

function assertNonEmptyString(value: unknown, context: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(`${context} must be a non-empty string`);
    }
    return value;
}

function assertMediaKind(value: unknown, context: string): TripReportMediaKind {
    if (typeof value !== 'string' || !TRIP_REPORT_MEDIA_KINDS.includes(value as TripReportMediaKind)) {
        throw new Error(
            `${context} must be one of [${TRIP_REPORT_MEDIA_KINDS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value as TripReportMediaKind;
}

function parseOptionalString(value: unknown, context: string, fallback = ''): string {
    if (value === undefined || value === null) return fallback;
    if (typeof value !== 'string') {
        throw new Error(`${context} must be a string, got: ${typeof value}`);
    }
    return value;
}
