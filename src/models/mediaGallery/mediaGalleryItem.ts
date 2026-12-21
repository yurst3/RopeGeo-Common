import { TripReportFeatureRef } from '../tripReport/blocks/map/features/tripReportFeatureRef';

export const MEDIA_GALLERY_LOAD_TYPES = ['url', 'assetId'] as const;
export type MediaGalleryLoadType = (typeof MEDIA_GALLERY_LOAD_TYPES)[number];

export const MEDIA_GALLERY_KINDS = ['image', 'video'] as const;
export type MediaGalleryKind = (typeof MEDIA_GALLERY_KINDS)[number];

export type MediaGalleryItemFields = {
    key: string;
    loadType: MediaGalleryLoadType;
    kind: MediaGalleryKind;
    captionHtml?: string | null;
    authors?: string[] | null;
    linkUrl?: string | null;
    linkedFeature?: TripReportFeatureRef | null;
    previewUri?: string | null;
    fullUri?: string | null;
    assetId?: string | null;
};

/**
 * One gallery slide shared by Ropewiki and trip-report media.
 *
 * `loadType` chooses how the app loads the media: remote/local URIs, or a
 * library `assetId`. Captions are always HTML. Optional fields cover authors,
 * source links, and trip-report feature links in any combination.
 */
export class MediaGalleryItem {
    readonly key: string;
    readonly loadType: MediaGalleryLoadType;
    readonly kind: MediaGalleryKind;
    readonly captionHtml: string | null;
    readonly authors: string[] | null;
    readonly linkUrl: string | null;
    readonly linkedFeature: TripReportFeatureRef | null;
    readonly previewUri: string | null;
    readonly fullUri: string | null;
    readonly assetId: string | null;

    constructor(fields: MediaGalleryItemFields) {
        this.key = assertNonEmptyString(fields.key, 'MediaGalleryItem.key');
        this.loadType = assertLoadType(fields.loadType);
        this.kind = assertKind(fields.kind);
        this.captionHtml = normalizeNullableString(fields.captionHtml, 'MediaGalleryItem.captionHtml');
        this.authors = normalizeAuthors(fields.authors);
        this.linkUrl = normalizeNullableString(fields.linkUrl, 'MediaGalleryItem.linkUrl');
        this.linkedFeature = normalizeLinkedFeature(fields.linkedFeature);

        const previewUri = normalizeNullableString(fields.previewUri, 'MediaGalleryItem.previewUri');
        const fullUri = normalizeNullableString(fields.fullUri, 'MediaGalleryItem.fullUri');
        const assetId = normalizeNullableString(fields.assetId, 'MediaGalleryItem.assetId');

        if (this.loadType === 'url') {
            if (previewUri == null && fullUri == null) {
                throw new Error(
                    'MediaGalleryItem.previewUri or MediaGalleryItem.fullUri must be a non-empty string when loadType is "url"',
                );
            }
            if (assetId != null) {
                throw new Error('MediaGalleryItem.assetId must be null when loadType is "url"');
            }
            this.previewUri = previewUri ?? fullUri;
            this.fullUri = fullUri ?? previewUri;
            this.assetId = null;
            return;
        }

        if (assetId == null) {
            throw new Error(
                'MediaGalleryItem.assetId must be a non-empty string when loadType is "assetId"',
            );
        }
        if (previewUri != null || fullUri != null) {
            throw new Error(
                'MediaGalleryItem.previewUri and MediaGalleryItem.fullUri must be null when loadType is "assetId"',
            );
        }
        this.previewUri = null;
        this.fullUri = null;
        this.assetId = assetId;
    }
}

function assertLoadType(value: unknown): MediaGalleryLoadType {
    if (typeof value !== 'string' || !(MEDIA_GALLERY_LOAD_TYPES as readonly string[]).includes(value)) {
        throw new Error(
            `MediaGalleryItem.loadType must be one of [${MEDIA_GALLERY_LOAD_TYPES.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value as MediaGalleryLoadType;
}

function assertKind(value: unknown): MediaGalleryKind {
    if (typeof value !== 'string' || !(MEDIA_GALLERY_KINDS as readonly string[]).includes(value)) {
        throw new Error(
            `MediaGalleryItem.kind must be one of [${MEDIA_GALLERY_KINDS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value as MediaGalleryKind;
}

function assertNonEmptyString(value: unknown, context: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(`${context} must be a non-empty string`);
    }
    return value;
}

function normalizeNullableString(value: unknown, context: string): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
        throw new Error(`${context} must be a string or null, got: ${typeof value}`);
    }
    return value.trim().length === 0 ? null : value;
}

function normalizeAuthors(value: unknown): string[] | null {
    if (value === undefined || value === null) return null;
    if (!Array.isArray(value)) {
        throw new Error(`MediaGalleryItem.authors must be an array of strings or null, got: ${typeof value}`);
    }
    for (let i = 0; i < value.length; i++) {
        if (typeof value[i] !== 'string') {
            throw new Error(`MediaGalleryItem.authors[${i}] must be a string`);
        }
    }
    return value.slice();
}

function normalizeLinkedFeature(value: unknown): TripReportFeatureRef | null {
    if (value === undefined || value === null) return null;
    if (!(value instanceof TripReportFeatureRef)) {
        throw new Error('MediaGalleryItem.linkedFeature must be a TripReportFeatureRef or null');
    }
    return value;
}
