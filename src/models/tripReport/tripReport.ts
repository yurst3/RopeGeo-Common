import type { OfflinePagePreview } from '../previews/offlinePagePreview';
import type { OnlinePagePreview } from '../previews/onlinePagePreview';
import { PagePreview } from '../previews/pagePreview';
import { createUuidV4 } from './createUuidV4';
import { UserAvatar, type UserAvatarFields, type UserAvatarJson } from './userAvatar';
import './blocks/registerTripReportBlockParsers';
import { TripReportBlock, type TripReportBlockJson } from './blocks/tripReportBlock';
import { TripReportBlockType } from './blocks/tripReportBlockType';
import { TripReportMediaBlock } from './blocks/media/tripReportMediaBlock';
import { TripReportMediaItem, TripReportMediaKind } from './blocks/media/tripReportMediaItem';
import { TripReportDates, type TripReportDatesJson } from './tripReportDates';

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
};

/** Bump when the stored JSON shape changes in a way {@link TripReport.fromJSON} must handle. */
export const TRIP_REPORT_SCHEMA_VERSION = 2;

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
    };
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
        this.blocks = blocks;
        this.userAvatar = userAvatar;
        this.bannerAssetId = bannerAssetId;
        this.maxMapBlocks = parsedLimits.maxMapBlocks;
        this.maxImages = parsedLimits.maxImages;
        this.maxVideos = parsedLimits.maxVideos;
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
        const next = block instanceof TripReportMediaBlock ? this.fitMediaItems(undefined, block) : block;
        return this.copy({ blocks: [...this.blocks, next] });
    }

    withBlockUpdated(
        blockId: string,
        update: (block: TripReportBlock) => TripReportBlock,
    ): TripReport {
        return this.copy({
            blocks: this.blocks.map((block) => {
                if (block.id !== blockId) return block;
                const next = update(block);
                if (!(next instanceof TripReportMediaBlock)) return next;
                const previous = block instanceof TripReportMediaBlock ? block : undefined;
                return this.fitMediaItems(previous, next);
            }),
        });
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

    withBlockRemoved(blockId: string): TripReport {
        return this.copy({ blocks: this.blocks.filter((block) => block.id !== blockId) });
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
     * doesn't lose the rest of the draft; a missing id or dates throws.
     */
    static fromJSON(json: TripReportJson, limits: TripReportLimits): TripReport {
        if (typeof json.id !== 'string' || json.id.length === 0) {
            throw new Error('TripReport JSON is missing an id');
        }
        const createdAt = new Date(json.createdAt);
        const legacy = json as TripReportJson & { bannerImage?: unknown };
        return new TripReport(
            json.id,
            Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
            typeof json.title === 'string' ? json.title : DEFAULT_TRIP_REPORT_TITLE,
            TripReportDates.fromJSON(json.dates),
            parseEach(json.relevantPages, (page) => PagePreview.fromResult(page) as TripReportPage),
            parseEach(json.blocks, (block) => TripReportBlock.fromResult(block)),
            parseEach(json.userAvatar, UserAvatar.fromJSON),
            parseOptionalBannerAssetId(json.bannerAssetId) ??
                parseOptionalBannerAssetId(legacy.bannerImage),
            limits,
        );
    }
}
