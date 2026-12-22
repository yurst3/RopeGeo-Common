import type { OfflinePagePreview } from '../previews/offlinePagePreview';
import type { OnlinePagePreview } from '../previews/onlinePagePreview';
import { PagePreview } from '../previews/pagePreview';
import { createUuidV4 } from './createUuidV4';
import { UserAvatar, type UserAvatarFields, type UserAvatarJson } from './userAvatar';
import './blocks/registerTripReportBlockParsers';
import { TripReportBlock, type TripReportBlockJson } from './blocks/tripReportBlock';
import { TripReportBlockType } from './blocks/tripReportBlockType';
import { TripReportMapBlock, type TripReportLinkableFeature } from './blocks/map/tripReportMapBlock';
import { RemoveMarkerUndoChange } from './blocks/map/undo/removeMarkerUndoChange';
import { RemovePolygonUndoChange } from './blocks/map/undo/removePolygonUndoChange';
import { RemoveSegmentUndoChange } from './blocks/map/undo/removeSegmentUndoChange';
import { TripReportMediaBlock } from './blocks/media/tripReportMediaBlock';
import { TripReportMediaItem, TripReportMediaKind } from './blocks/media/tripReportMediaItem';
import { TripReportTextBlock } from './blocks/text/tripReportTextBlock';
import { TripReportFeatureRef, type TripReportLinkTarget } from './blocks/map/features/tripReportFeatureRef';
import {
    distanceMetersBetween,
    type TripReportLineColor,
    type TripReportWaypoint,
} from './blocks/map/features/tripReportLineSegment';
import { TripReportMarkerStyle } from './blocks/map/features/tripReportMarker';
import { TripReportDates, type TripReportDatesJson } from './tripReportDates';
import { assertTripReportCharacterLimit } from './tripReportCharacterLimit';

/** Saved pages may be offline previews, so a linked page can be either kind. */
export type TripReportPage = OnlinePagePreview | OfflinePagePreview;

export const DEFAULT_TRIP_REPORT_TITLE = 'My Trip Report';

/**
 * Caps the app enforces on a report. Owned by the app (Mobile), not stored in JSON, so they can
 * change without a Common release. Pass the same values into {@link TripReport.createDraft} and
 * {@link TripReport.fromJSON}.
 */
export type TripReportLimits = {
    maxMapBlocks: number;
    /** Images across every media block. Media blocks themselves are not capped. */
    maxImages: number;
    /** Videos across every media block. Media blocks themselves are not capped. */
    maxVideos: number;
    /** Soft cap for the report title. */
    maxTitleCharacters: number;
    /** Soft cap for a text block header. */
    maxTextHeaderCharacters: number;
    /** Soft cap for a text block body. */
    maxTextBodyCharacters: number;
    /** Soft cap for a media item caption. */
    maxMediaCaptionCharacters: number;
};

/** Bump when the stored JSON shape changes in a way {@link TripReport.fromJSON} must handle. */
export const TRIP_REPORT_SCHEMA_VERSION = 3;

/** Problems that keep a report from being saved until they're fixed. */
export type TripReportValidationError = 'emptyTitle';

export type TripReportJson = {
    schemaVersion: number;
    id: string;
    /** ISO 8601 timestamp. */
    createdAt: string;
    title: string;
    dates: TripReportDatesJson;
    /** Plain page preview objects, rebuilt with `PagePreview.fromResult`. */
    relevantPages: unknown[];
    blocks: TripReportBlockJson[];
    userAvatar: UserAvatarJson[];
    /**
     * Durable Photos / MediaStore asset id for the banner image (image only — no video).
     * Absent when no banner has been chosen.
     */
    bannerAssetId?: string;
};

type TripReportFields = {
    title: string;
    dates: TripReportDates;
    relevantPages: TripReportPage[];
    blocks: TripReportBlock[];
    userAvatar: UserAvatar[];
    bannerAssetId?: string;
    limits: TripReportLimits;
};

/** Parses each entry, dropping any that are malformed instead of failing the whole report. */
function parseEach<T>(values: unknown, parse: (value: never) => T): T[] {
    if (!Array.isArray(values)) return [];
    const out: T[] = [];
    for (const value of values) {
        try {
            out.push(parse(value as never));
        } catch (error) {
            console.warn('[TripReport] skipped invalid entry', error);
        }
    }
    return out;
}

function parseOptionalBannerAssetId(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}

function assertPositiveInteger(value: unknown, context: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new Error(`${context} must be a positive integer, got: ${JSON.stringify(value)}`);
    }
    return value;
}

function parseLimits(limits: TripReportLimits): TripReportLimits {
    return {
        maxMapBlocks: assertPositiveInteger(limits.maxMapBlocks, 'TripReport.maxMapBlocks'),
        maxImages: assertPositiveInteger(limits.maxImages, 'TripReport.maxImages'),
        maxVideos: assertPositiveInteger(limits.maxVideos, 'TripReport.maxVideos'),
        maxTitleCharacters: assertTripReportCharacterLimit(
            limits.maxTitleCharacters,
            'TripReport.maxTitleCharacters',
        ),
        maxTextHeaderCharacters: assertTripReportCharacterLimit(
            limits.maxTextHeaderCharacters,
            'TripReport.maxTextHeaderCharacters',
        ),
        maxTextBodyCharacters: assertTripReportCharacterLimit(
            limits.maxTextBodyCharacters,
            'TripReport.maxTextBodyCharacters',
        ),
        maxMediaCaptionCharacters: assertTripReportCharacterLimit(
            limits.maxMediaCaptionCharacters,
            'TripReport.maxMediaCaptionCharacters',
        ),
    };
}

/** Puts the report's soft character caps onto a text or media block. Other blocks are unchanged. */
function withReportCharacterLimits(block: TripReportBlock, limits: TripReportLimits): TripReportBlock {
    if (block instanceof TripReportTextBlock) {
        return block.withCharacterLimits(limits.maxTextHeaderCharacters, limits.maxTextBodyCharacters);
    }
    if (block instanceof TripReportMediaBlock) {
        return block.withCaptionCharacterLimit(limits.maxMediaCaptionCharacters);
    }
    return block;
}

function countMedia(blocks: readonly TripReportBlock[]): { images: number; videos: number } {
    let images = 0;
    let videos = 0;
    for (const block of blocks) {
        if (!(block instanceof TripReportMediaBlock)) continue;
        for (const item of block.items) {
            if (item.kind === TripReportMediaKind.Video) videos += 1;
            else images += 1;
        }
    }
    return { images, videos };
}

/** Segment, marker, and polygon ids on a map block. */
function featureIdsOf(block: TripReportMapBlock): Set<string> {
    return new Set([
        ...block.segments.map((segment) => segment.id),
        ...block.markers.map((marker) => marker.id),
        ...block.polygons.map((polygon) => polygon.id),
    ]);
}

/** Whether `ref` points at a segment or marker that exists in `blocks`. */
function resolvesIn(ref: TripReportFeatureRef, blocks: readonly TripReportBlock[]): boolean {
    const target = blocks.find((block) => block.id === ref.mapBlockId);
    return target instanceof TripReportMapBlock && target.hasFeature(ref.featureId);
}

/**
 * `blocks` without every link `shouldDrop` accepts. Returns the same array when nothing was
 * dropped.
 */
function dropLinks(
    blocks: TripReportBlock[],
    shouldDrop: (ref: TripReportFeatureRef) => boolean,
): TripReportBlock[] {
    let changed = false;
    const next = blocks.map((block) => {
        if (block instanceof TripReportTextBlock) {
            if (block.linkedFeature != null && shouldDrop(block.linkedFeature)) {
                changed = true;
                return block.withLinkedFeature(undefined);
            }
            return block;
        }
        if (block instanceof TripReportMediaBlock) {
            let updated = block;
            for (const item of block.items) {
                if (item.linkedFeature != null && shouldDrop(item.linkedFeature)) {
                    updated = updated.withItemLinkedFeature(item.id, undefined);
                }
            }
            if (updated !== block) changed = true;
            return updated;
        }
        return block;
    });
    return changed ? next : blocks;
}

/**
 * A text or media block with links to missing features, and an auto-link map that is not a map
 * block, removed. Other blocks are returned as they are.
 */
function withoutDanglingLinks(block: TripReportBlock, blocks: readonly TripReportBlock[]): TripReportBlock {
    const isDangling = (ref: TripReportFeatureRef) => !resolvesIn(ref, blocks);
    if (block instanceof TripReportTextBlock) {
        return block.linkedFeature != null && isDangling(block.linkedFeature)
            ? block.withLinkedFeature(undefined)
            : block;
    }
    if (block instanceof TripReportMediaBlock) {
        let updated = block;
        for (const item of block.items) {
            if (item.linkedFeature != null && isDangling(item.linkedFeature)) {
                updated = updated.withItemLinkedFeature(item.id, undefined);
            }
        }
        const target = updated.autoLinkMapBlockId;
        if (
            target !== undefined &&
            !blocks.some((entry) => entry.id === target && entry instanceof TripReportMapBlock)
        ) {
            updated = updated.withAutoLinkMapBlockId(undefined);
        }
        return updated;
    }
    return block;
}

export type MediaLocationOptions = {
    /**
     * Located media within this many meters of a marker from the same media block (or one made
     * earlier in the same batch) shares that marker instead of getting a new one. Zero or less
     * gives every located item its own marker. Owned by the app.
     */
    clusterRadiusMeters: number;
    markerColor?: TripReportLineColor;
    /** Defaults to the camera icon. */
    markerStyle?: TripReportMarkerStyle;
};

function isValidLocation(location: TripReportWaypoint | null | undefined): location is TripReportWaypoint {
    return (
        location != null &&
        Number.isFinite(location[0]) &&
        Number.isFinite(location[1]) &&
        Math.abs(location[0]) <= 180 &&
        Math.abs(location[1]) <= 90
    );
}

/**
 * A trip report being written. Every `with…` method returns a new report, so it can be held
 * directly in React state.
 */
export class TripReport {
    readonly id: string;
    readonly createdAt: Date;
    readonly title: string;
    readonly dates: TripReportDates;
    /** Pages linked to the report, in display order. */
    readonly relevantPages: TripReportPage[];
    /** Content blocks, in display order. */
    readonly blocks: TripReportBlock[];
    /** Users on the trip. The first is the report's author. */
    readonly userAvatar: UserAvatar[];
    /**
     * Durable library asset id for the banner image (not a picker cache URI).
     * Undefined when none has been chosen. Always an image — videos are not allowed.
     */
    readonly bannerAssetId?: string;
    /** App-owned caps. Not written to JSON; supplied again when a report is loaded. */
    readonly maxMapBlocks: number;
    readonly maxImages: number;
    readonly maxVideos: number;
    /** Soft cap for {@link title}. Not written to JSON. */
    readonly titleCharacterLimit: number;
    readonly textHeaderCharacterLimit: number;
    readonly textBodyCharacterLimit: number;
    readonly mediaCaptionCharacterLimit: number;
    private cachedFeatureLinkTargets?: ReadonlyMap<string, readonly TripReportLinkTarget[]>;

    constructor(
        id: string,
        createdAt: Date,
        title: string,
        dates: TripReportDates,
        relevantPages: TripReportPage[],
        blocks: TripReportBlock[],
        userAvatar: UserAvatar[],
        bannerAssetId: string | undefined,
        limits: TripReportLimits,
    ) {
        const parsedLimits = parseLimits(limits);
        this.id = id;
        this.createdAt = createdAt;
        this.title = title;
        this.dates = dates;
        this.relevantPages = relevantPages;
        this.blocks = blocks.map((block) => withReportCharacterLimits(block, parsedLimits));
        this.userAvatar = userAvatar;
        this.bannerAssetId = bannerAssetId;
        this.maxMapBlocks = parsedLimits.maxMapBlocks;
        this.maxImages = parsedLimits.maxImages;
        this.maxVideos = parsedLimits.maxVideos;
        this.titleCharacterLimit = parsedLimits.maxTitleCharacters;
        this.textHeaderCharacterLimit = parsedLimits.maxTextHeaderCharacters;
        this.textBodyCharacterLimit = parsedLimits.maxTextBodyCharacters;
        this.mediaCaptionCharacterLimit = parsedLimits.maxMediaCaptionCharacters;
    }

    /** Characters in {@link title} as typed, including spaces. */
    get titleCharacterCount(): number {
        return this.title.length;
    }

    /** Whether {@link title} is longer than {@link titleCharacterLimit}. Does not block saving. */
    isOverCharacterLimit(): boolean {
        return this.titleCharacterCount > this.titleCharacterLimit;
    }

    /** A new report authored by the signed-in user, whose profile details come from `author`. */
    static createDraft(
        author: UserAvatarFields,
        limits: TripReportLimits,
        now: Date = new Date(),
    ): TripReport {
        return new TripReport(
            createUuidV4(),
            now,
            DEFAULT_TRIP_REPORT_TITLE,
            TripReportDates.singleDay(now),
            [],
            [],
            [UserAvatar.create(author)],
            undefined,
            limits,
        );
    }

    private copy(changes: Partial<TripReportFields>): TripReport {
        const next: TripReportFields = {
            title: this.title,
            dates: this.dates,
            relevantPages: this.relevantPages,
            blocks: this.blocks,
            userAvatar: this.userAvatar,
            bannerAssetId: this.bannerAssetId,
            limits: this.limits,
            ...changes,
        };
        return new TripReport(
            this.id,
            this.createdAt,
            next.title,
            next.dates,
            next.relevantPages,
            next.blocks,
            next.userAvatar,
            next.bannerAssetId,
            next.limits,
        );
    }

    private get limits(): TripReportLimits {
        return {
            maxMapBlocks: this.maxMapBlocks,
            maxImages: this.maxImages,
            maxVideos: this.maxVideos,
            maxTitleCharacters: this.titleCharacterLimit,
            maxTextHeaderCharacters: this.textHeaderCharacterLimit,
            maxTextBodyCharacters: this.textBodyCharacterLimit,
            maxMediaCaptionCharacters: this.mediaCaptionCharacterLimit,
        };
    }

    /** Kept exactly as typed (even blank) so the editor can show it; see {@link validationErrors}. */
    withTitle(title: string): TripReport {
        return this.copy({ title });
    }

    get validationErrors(): TripReportValidationError[] {
        const errors: TripReportValidationError[] = [];
        if (this.title.trim().length === 0) errors.push('emptyTitle');
        return errors;
    }

    get isValid(): boolean {
        return this.validationErrors.length === 0;
    }

    withDates(dates: TripReportDates): TripReport {
        return this.copy({ dates });
    }

    /**
     * Sets the banner to a library image asset id. Pass `undefined` (or blank) to clear it.
     * Videos are not modeled here — the app must only pick images for the banner.
     */
    withBannerAssetId(bannerAssetId: string | undefined): TripReport {
        return this.copy({ bannerAssetId: parseOptionalBannerAssetId(bannerAssetId) });
    }

    withRelevantPages(relevantPages: TripReportPage[]): TripReport {
        return this.copy({ relevantPages });
    }

    withoutRelevantPage(pageId: string): TripReport {
        return this.withRelevantPages(this.relevantPages.filter((page) => page.id !== pageId));
    }

    get mapBlockCount(): number {
        return this.blocks.filter((block) => block.blockType === TripReportBlockType.Map).length;
    }

    get canAddMapBlock(): boolean {
        return this.mapBlockCount < this.maxMapBlocks;
    }

    get mediaBlockCount(): number {
        return this.blocks.filter((block) => block.blockType === TripReportBlockType.Media).length;
    }

    get imageCount(): number {
        return countMedia(this.blocks).images;
    }

    get videoCount(): number {
        return countMedia(this.blocks).videos;
    }

    get canAddImage(): boolean {
        return this.imageCount < this.maxImages;
    }

    get canAddVideo(): boolean {
        return this.videoCount < this.maxVideos;
    }

    /**
     * Map blocks past {@link maxMapBlocks} are ignored. Media blocks are not counted; their items
     * are kept only while the report is under {@link maxImages} and {@link maxVideos}. Items
     * already on the report stay even if a lower cap is supplied later.
     */
    withBlockAdded(block: TripReportBlock): TripReport {
        if (block.blockType === TripReportBlockType.Map && !this.canAddMapBlock) {
            return this;
        }
        const fitted = block instanceof TripReportMediaBlock ? this.fitMediaItems(undefined, block) : block;
        const next = withoutDanglingLinks(fitted, this.blocks);
        return this.copy({ blocks: [...this.blocks, next] });
    }

    /**
     * Content blocks in display order. Pass the report's current blocks, rearranged; this does
     * not add, remove, or edit a block. The same order returns this report.
     */
    withBlocks(blocks: readonly TripReportBlock[]): TripReport {
        if (
            blocks.length === this.blocks.length &&
            blocks.every((block, index) => block === this.blocks[index])
        ) {
            return this;
        }
        return this.copy({ blocks: [...blocks] });
    }

    /**
     * Replaces the block with `blockId` by `update(block)`. Links never point at a missing
     * feature afterwards: when a map block loses a segment, marker, or polygon, every link to it
     * is removed in the same update (the undo entry for a removed marker, segment, or polygon
     * remembers them so {@link withMapBlockUndone} can restore them), and a text or media block
     * that is updated to link to a missing feature loses that link.
     */
    withBlockUpdated(
        blockId: string,
        update: (block: TripReportBlock) => TripReportBlock,
    ): TripReport {
        let removedFeatureIds: Set<string> | undefined;
        const blocks = this.blocks.map((block) => {
            if (block.id !== blockId) return block;
            const next = update(block);
            if (next instanceof TripReportMediaBlock) {
                const previous = block instanceof TripReportMediaBlock ? block : undefined;
                return withoutDanglingLinks(this.fitMediaItems(previous, next), this.blocks);
            }
            if (next instanceof TripReportTextBlock) return withoutDanglingLinks(next, this.blocks);
            if (next instanceof TripReportMapBlock && block instanceof TripReportMapBlock) {
                const after = featureIdsOf(next);
                const removed = [...featureIdsOf(block)].filter((id) => !after.has(id));
                if (removed.length === 0) return next;
                removedFeatureIds = new Set(removed);
                return this.withUndoLinksCaptured(block, next, removedFeatureIds);
            }
            return next;
        });
        const ids = removedFeatureIds;
        return this.copy({
            blocks:
                ids === undefined
                    ? blocks
                    : dropLinks(blocks, (ref) => ref.mapBlockId === blockId && ids.has(ref.featureId)),
        });
    }

    /**
     * When `next`'s newest undo entry removes a marker, segment, or polygon that links point at,
     * stores those link targets on the entry.
     */
    private withUndoLinksCaptured(
        previous: TripReportMapBlock,
        next: TripReportMapBlock,
        removedFeatureIds: ReadonlySet<string>,
    ): TripReportMapBlock {
        const top = next.topUndoChange;
        if (top === previous.topUndoChange) return next;
        let featureId: string | undefined;
        let withLinks:
            | ((
                  targets: readonly TripReportLinkTarget[],
              ) => RemoveMarkerUndoChange | RemoveSegmentUndoChange | RemovePolygonUndoChange)
            | undefined;
        if (top instanceof RemoveMarkerUndoChange) {
            featureId = top.marker.id;
            withLinks = (targets) => top.withLinks(targets);
        } else if (top instanceof RemoveSegmentUndoChange) {
            featureId = top.segment.id;
            withLinks = (targets) => top.withLinks(targets);
        } else if (top instanceof RemovePolygonUndoChange) {
            featureId = top.polygon.id;
            withLinks = (targets) => top.withLinks(targets);
        }
        if (featureId === undefined || withLinks === undefined || !removedFeatureIds.has(featureId)) return next;
        const targets = this.featureLinkTargetsFor(new TripReportFeatureRef(next.id, featureId));
        return targets.length === 0 ? next : next.withTopUndoReplaced(withLinks(targets));
    }

    /**
     * Drops new images and videos that would pass the report caps. Items already on `previous`
     * keep their slot first, including when a later load uses a lower cap, so a kind change
     * cannot take a slot from media that is already on the report. A kind change that would
     * pass the new kind's cap keeps the previous item.
     */
    private fitMediaItems(
        previous: TripReportMediaBlock | undefined,
        next: TripReportMediaBlock,
    ): TripReportMediaBlock {
        const used = countMedia(this.blocks.filter((block) => block.id !== next.id));
        const previousById = new Map(previous?.items.map((item) => [item.id, item]) ?? []);
        let images = used.images;
        let videos = used.videos;
        const seen = new Set<string>();
        const resolved: Array<TripReportMediaItem | null> = [];

        const countOf = (kind: TripReportMediaKind) =>
            kind === TripReportMediaKind.Video ? videos : images;
        const maxOf = (kind: TripReportMediaKind) =>
            kind === TripReportMediaKind.Video ? this.maxVideos : this.maxImages;
        const reserve = (kind: TripReportMediaKind) => {
            if (kind === TripReportMediaKind.Video) videos += 1;
            else images += 1;
        };

        for (const item of next.items) {
            if (seen.has(item.id)) {
                resolved.push(null);
                continue;
            }
            seen.add(item.id);
            const prior = previousById.get(item.id);
            if (prior != null && prior.kind === item.kind) {
                reserve(item.kind);
                resolved.push(item);
                continue;
            }
            resolved.push(null);
        }

        seen.clear();
        const kept: TripReportMediaItem[] = [];
        for (let index = 0; index < next.items.length; index++) {
            const reserved = resolved[index];
            if (reserved != null) {
                kept.push(reserved);
                seen.add(reserved.id);
                continue;
            }
            const item = next.items[index]!;
            if (seen.has(item.id)) continue;
            const prior = previousById.get(item.id);
            if (countOf(item.kind) < maxOf(item.kind)) {
                reserve(item.kind);
                kept.push(item);
                seen.add(item.id);
                continue;
            }
            if (prior != null) {
                reserve(prior.kind);
                kept.push(prior);
                seen.add(prior.id);
            }
        }

        return next.withItems(kept);
    }

    /**
     * Removes the block. Removing a map block also removes every link to its features and clears
     * (and turns off) any media block's auto-link to it.
     */
    withBlockRemoved(blockId: string): TripReport {
        const removed = this.blocks.find((block) => block.id === blockId);
        const remaining = this.blocks.filter((block) => block.id !== blockId);
        if (!(removed instanceof TripReportMapBlock)) return this.copy({ blocks: remaining });
        const unlinked = dropLinks(remaining, (ref) => ref.mapBlockId === blockId).map((block) =>
            block instanceof TripReportMediaBlock && block.autoLinkMapBlockId === blockId
                ? block.withAutoLinkMapBlockId(undefined)
                : block,
        );
        return this.copy({ blocks: unlinked });
    }

    /** Map blocks in display order. The Nth is the "Map N" shown when choosing a map. */
    get mapBlocks(): TripReportMapBlock[] {
        return this.blocks.filter((block): block is TripReportMapBlock => block instanceof TripReportMapBlock);
    }

    get hasMapBlocks(): boolean {
        return this.blocks.some((block) => block instanceof TripReportMapBlock);
    }

    /** Whether any map block has a segment or marker to link to. */
    get hasLinkableFeatures(): boolean {
        return this.mapBlocks.some((block) => block.hasLinkableFeatures);
    }

    /**
     * Every text block and media item linked to a feature, keyed by {@link TripReportFeatureRef.key}.
     * Built once per report from the links stored on the blocks.
     */
    get featureLinkTargets(): ReadonlyMap<string, readonly TripReportLinkTarget[]> {
        if (this.cachedFeatureLinkTargets !== undefined) return this.cachedFeatureLinkTargets;
        const index = new Map<string, TripReportLinkTarget[]>();
        const add = (ref: TripReportFeatureRef, target: TripReportLinkTarget) => {
            const existing = index.get(ref.key);
            if (existing === undefined) index.set(ref.key, [target]);
            else existing.push(target);
        };
        for (const block of this.blocks) {
            if (block instanceof TripReportTextBlock) {
                if (block.linkedFeature != null) add(block.linkedFeature, { kind: 'text', blockId: block.id });
            } else if (block instanceof TripReportMediaBlock) {
                for (const item of block.items) {
                    if (item.linkedFeature != null) {
                        add(item.linkedFeature, { kind: 'media', blockId: block.id, itemId: item.id });
                    }
                }
            }
        }
        this.cachedFeatureLinkTargets = index;
        return index;
    }

    /** The text blocks and media items linked to `ref`, in block order. */
    featureLinkTargetsFor(ref: TripReportFeatureRef): readonly TripReportLinkTarget[] {
        return this.featureLinkTargets.get(ref.key) ?? [];
    }

    /** The map block and feature `ref` points at, or undefined when it no longer exists. */
    resolveFeature(
        ref: TripReportFeatureRef,
    ): { mapBlock: TripReportMapBlock; feature: TripReportLinkableFeature } | undefined {
        const mapBlock = this.blocks.find((block) => block.id === ref.mapBlockId);
        if (!(mapBlock instanceof TripReportMapBlock)) return undefined;
        const feature = mapBlock.findFeature(ref.featureId);
        return feature === undefined ? undefined : { mapBlock, feature };
    }

    /**
     * Undoes the map block's latest edit. Undoing the removal of a marker, segment, or polygon
     * also re-links the text blocks and media items that were linked to it, except any that no
     * longer exist or have since been linked to something else. Undoing an add, import, or split
     * removes features for good, and their links with them.
     */
    withMapBlockUndone(mapBlockId: string): TripReport {
        const mapBlock = this.blocks.find((block) => block.id === mapBlockId);
        if (!(mapBlock instanceof TripReportMapBlock) || mapBlock.undoStack.length === 0) return this;
        const top = mapBlock.topUndoChange;
        let featureId: string | undefined;
        let targets: readonly TripReportLinkTarget[] = [];
        if (top instanceof RemoveMarkerUndoChange) {
            featureId = top.marker.id;
            targets = top.links;
        } else if (top instanceof RemoveSegmentUndoChange) {
            featureId = top.segment.id;
            targets = top.links;
        } else if (top instanceof RemovePolygonUndoChange) {
            featureId = top.polygon.id;
            targets = top.links;
        }
        const undone = this.withBlockUpdated(mapBlockId, (block) => (block as TripReportMapBlock).undoChange());
        if (featureId === undefined || targets.length === 0) return undone;
        const restored = undone.blocks.find((block) => block.id === mapBlockId);
        if (!(restored instanceof TripReportMapBlock) || !restored.hasFeature(featureId)) return undone;
        const ref = new TripReportFeatureRef(mapBlockId, featureId);
        let report = undone;
        for (const target of targets) {
            const holder = report.blocks.find((block) => block.id === target.blockId);
            if (target.kind === 'text') {
                if (holder instanceof TripReportTextBlock && holder.linkedFeature == null) {
                    report = report.withBlockUpdated(holder.id, (block) =>
                        (block as TripReportTextBlock).withLinkedFeature(ref),
                    );
                }
            } else if (holder instanceof TripReportMediaBlock) {
                const item = holder.items.find((entry) => entry.id === target.itemId);
                if (item != null && item.linkedFeature == null) {
                    report = report.withBlockUpdated(holder.id, (block) =>
                        (block as TripReportMediaBlock).withItemLinkedFeature(item.id, ref),
                    );
                }
            }
        }
        return report;
    }

    /**
     * Adds `items` to a media block like {@link withBlockUpdated} would (so the image and video
     * caps apply), and, when the block's auto-link is on and its map still exists, links each
     * kept item that has a location to a marker on that map. `locations[i]` is the capture
     * position of `items[i]` (`null` or missing when unknown). An item reuses a marker when one
     * from the same media block, or created earlier in this batch, is within
     * {@link MediaLocationOptions.clusterRadiusMeters}; otherwise a new marker is made. Items that
     * already have a link are left alone. Without an active auto-link the items are added with no
     * markers.
     */
    withMediaItemsAddedWithLocations(
        mediaBlockId: string,
        items: readonly TripReportMediaItem[],
        locations: ReadonlyArray<TripReportWaypoint | null | undefined>,
        options: MediaLocationOptions,
    ): TripReport {
        const added = this.withBlockUpdated(mediaBlockId, (block) =>
            block instanceof TripReportMediaBlock ? block.withItemsAdded([...items]) : block,
        );
        const mediaBlock = added.blocks.find((block) => block.id === mediaBlockId);
        if (!(mediaBlock instanceof TripReportMediaBlock) || !mediaBlock.autoLinkEnabled) return added;
        const mapBlockId = mediaBlock.autoLinkMapBlockId;
        const target = added.blocks.find((block) => block.id === mapBlockId);
        if (mapBlockId === undefined || !(target instanceof TripReportMapBlock)) return added;
        let mapBlock: TripReportMapBlock = target;

        const keptIds = new Set(mediaBlock.items.map((item) => item.id));
        const newIds = new Set(items.map((item) => item.id));
        const radius = options.clusterRadiusMeters;

        // Markers this block's media already shares, then the ones made in this batch.
        const candidates: Array<{ id: string; position: TripReportWaypoint }> = [];
        const seenCandidates = new Set<string>();
        for (const item of mediaBlock.items) {
            const ref = item.linkedFeature;
            if (newIds.has(item.id) || ref == null || ref.mapBlockId !== mapBlockId) continue;
            const marker = mapBlock.markers.find((entry) => entry.id === ref.featureId);
            if (marker != null && !seenCandidates.has(marker.id)) {
                seenCandidates.add(marker.id);
                candidates.push({ id: marker.id, position: marker.position });
            }
        }

        const links = new Map<string, TripReportFeatureRef>();
        items.forEach((item, index) => {
            const location = locations[index];
            if (!keptIds.has(item.id) || item.linkedFeature != null || !isValidLocation(location)) return;
            let match: { id: string; position: TripReportWaypoint } | undefined;
            let matchDistance = Infinity;
            if (radius > 0) {
                for (const candidate of candidates) {
                    const distance = distanceMetersBetween(candidate.position, location);
                    if (distance <= radius && distance < matchDistance) {
                        match = candidate;
                        matchDistance = distance;
                    }
                }
            }
            if (match === undefined) {
                const result = mapBlock.withMarkerAdded(
                    location,
                    options.markerColor,
                    options.markerStyle ?? TripReportMarkerStyle.Camera,
                );
                mapBlock = result.block;
                match = { id: result.marker.id, position: result.marker.position };
                candidates.push(match);
            }
            links.set(item.id, new TripReportFeatureRef(mapBlockId, match.id));
        });
        if (links.size === 0) return added;

        const finalMap = mapBlock;
        return added
            .withBlockUpdated(mapBlockId, () => finalMap)
            .withBlockUpdated(mediaBlockId, (block) => {
                let updated = block as TripReportMediaBlock;
                for (const [itemId, ref] of links) updated = updated.withItemLinkedFeature(itemId, ref);
                return updated;
            });
    }

    toJSON(): TripReportJson {
        const json: TripReportJson = {
            schemaVersion: TRIP_REPORT_SCHEMA_VERSION,
            id: this.id,
            createdAt: this.createdAt.toISOString(),
            title: this.title.trim(),
            dates: this.dates.toJSON(),
            relevantPages: this.relevantPages.map((page) => JSON.parse(JSON.stringify(page))),
            blocks: this.blocks.map((block) => block.toJSON()),
            userAvatar: this.userAvatar.map((avatar) => avatar.toJSON()),
        };
        if (this.bannerAssetId != null) json.bannerAssetId = this.bannerAssetId;
        return json;
    }

    /**
     * Rebuilds a stored report. Malformed pages, blocks, or avatars are dropped so one bad entry
     * doesn't lose the rest of the draft; a missing id or dates throws. Links to features that
     * no longer exist, and auto-link maps that are not map blocks, are dropped.
     */
    static fromJSON(json: TripReportJson, limits: TripReportLimits): TripReport {
        if (typeof json.id !== 'string' || json.id.length === 0) {
            throw new Error('TripReport JSON is missing an id');
        }
        const createdAt = new Date(json.createdAt);
        const legacy = json as TripReportJson & { bannerImage?: unknown };
        const parsedLimits = parseLimits(limits);
        const parsedBlocks = parseEach(json.blocks, (block) =>
            TripReportBlock.fromResult(block, {
                textHeaderCharacterLimit: parsedLimits.maxTextHeaderCharacters,
                textBodyCharacterLimit: parsedLimits.maxTextBodyCharacters,
                mediaCaptionCharacterLimit: parsedLimits.maxMediaCaptionCharacters,
            }),
        );
        return new TripReport(
            json.id,
            Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
            typeof json.title === 'string' ? json.title : DEFAULT_TRIP_REPORT_TITLE,
            TripReportDates.fromJSON(json.dates),
            parseEach(json.relevantPages, (page) => PagePreview.fromResult(page) as TripReportPage),
            parsedBlocks.map((block) => withoutDanglingLinks(block, parsedBlocks)),
            parseEach(json.userAvatar, UserAvatar.fromJSON),
            parseOptionalBannerAssetId(json.bannerAssetId) ??
                parseOptionalBannerAssetId(legacy.bannerImage),
            limits,
        );
    }
}
