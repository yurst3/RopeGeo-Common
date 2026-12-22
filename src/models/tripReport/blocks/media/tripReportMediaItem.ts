import { plainTextToCaptionHtml } from '../../../mediaGallery/escapeHtml';
import { MediaGalleryItem } from '../../../mediaGallery/mediaGalleryItem';
import { createUuidV4 } from '../../createUuidV4';
import { TripReportFeatureRef, type TripReportFeatureRefJson } from '../map/features/tripReportFeatureRef';
import { assertTripReportCharacterLimit } from '../../tripReportCharacterLimit';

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
    /** The map feature this media was taken at or refers to. Absent when unlinked. */
    linkedFeature?: TripReportFeatureRefJson;
};

export type TripReportMediaItemFields = {
    assetId: string;
    kind: TripReportMediaKind;
    caption?: string;
    linkedFeature?: TripReportFeatureRef;
    /** Soft cap for {@link TripReportMediaItem.caption}. Not written to JSON. */
    characterLimit: number;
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
    readonly linkedFeature?: TripReportFeatureRef;
    /** Soft cap for {@link caption}. Not written to JSON. */
    readonly characterLimit: number;

    constructor(
        id: string,
        assetId: string,
        kind: TripReportMediaKind,
        characterLimit: number,
        caption = '',
        linkedFeature?: TripReportFeatureRef,
    ) {
        this.id = assertNonEmptyString(id, 'TripReportMediaItem.id');
        this.assetId = assertNonEmptyString(assetId, 'TripReportMediaItem.assetId');
        this.kind = assertMediaKind(kind, 'TripReportMediaItem.kind');
        this.caption = caption;
        this.linkedFeature = linkedFeature;
        this.characterLimit = assertTripReportCharacterLimit(
            characterLimit,
            'TripReportMediaItem.characterLimit',
        );
    }

    static create(fields: TripReportMediaItemFields): TripReportMediaItem {
        return new TripReportMediaItem(
            createUuidV4(),
            fields.assetId,
            fields.kind,
            fields.characterLimit,
            fields.caption ?? '',
            fields.linkedFeature,
        );
    }

    /** Characters in {@link caption} as typed, including spaces. */
    get characterCount(): number {
        return this.caption.length;
    }

    /** Whether {@link caption} is longer than {@link characterLimit}. Does not block saving. */
    isOverCharacterLimit(): boolean {
        return this.characterCount > this.characterLimit;
    }

    withCaption(caption: string): TripReportMediaItem {
        return new TripReportMediaItem(
            this.id,
            this.assetId,
            this.kind,
            this.characterLimit,
            caption,
            this.linkedFeature,
        );
    }

    /** Links this item to `ref`, replacing any existing link. `undefined` removes the link. */
    withLinkedFeature(ref: TripReportFeatureRef | undefined): TripReportMediaItem {
        if (ref === undefined && this.linkedFeature === undefined) return this;
        if (ref != null && ref.equals(this.linkedFeature)) return this;
        return new TripReportMediaItem(
            this.id,
            this.assetId,
            this.kind,
            this.characterLimit,
            this.caption,
            ref,
        );
    }

    /**
     * Replaces the library reference while keeping this item's id, link, and caption (unless
     * overridden).
     */
    withAsset(assetId: string, kind: TripReportMediaKind, caption = this.caption): TripReportMediaItem {
        return new TripReportMediaItem(
            this.id,
            assetId,
            kind,
            this.characterLimit,
            caption,
            this.linkedFeature,
        );
    }

    /** Applies the app's soft caption cap. The same limit returns this item. */
    withCharacterLimit(characterLimit: number): TripReportMediaItem {
        if (characterLimit === this.characterLimit) return this;
        return new TripReportMediaItem(
            this.id,
            this.assetId,
            this.kind,
            characterLimit,
            this.caption,
            this.linkedFeature,
        );
    }

    /** Maps this library-backed item onto an asset-id gallery item. */
    toMediaGalleryItem(): MediaGalleryItem {
        return new MediaGalleryItem({
            key: this.id,
            loadType: 'assetId',
            kind: this.kind,
            captionHtml: plainTextToCaptionHtml(this.caption),
            linkedFeature: this.linkedFeature ?? null,
            assetId: this.assetId,
        });
    }

    toJSON(): TripReportMediaItemJson {
        const json: TripReportMediaItemJson = {
            id: this.id,
            assetId: this.assetId,
            kind: this.kind,
            caption: this.caption,
        };
        if (this.linkedFeature != null) json.linkedFeature = this.linkedFeature.toJSON();
        return json;
    }

    static fromJSON(json: TripReportMediaItemJson, characterLimit: number): TripReportMediaItem {
        if (json == null || typeof json !== 'object' || Array.isArray(json)) {
            throw new Error('TripReportMediaItem JSON must be an object');
        }
        const r = json as unknown as Record<string, unknown>;
        return new TripReportMediaItem(
            assertNonEmptyString(r.id, 'TripReportMediaItem.id'),
            assertNonEmptyString(r.assetId, 'TripReportMediaItem.assetId'),
            assertMediaKind(r.kind, 'TripReportMediaItem.kind'),
            characterLimit,
            parseOptionalString(r.caption, 'TripReportMediaItem.caption'),
            TripReportFeatureRef.parseOptional(r.linkedFeature),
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
