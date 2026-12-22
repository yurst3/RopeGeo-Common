import type { MediaGalleryItem } from '../../../mediaGallery/mediaGalleryItem';
import type { TripReportFeatureRef } from '../map/features/tripReportFeatureRef';
import { createBlockId } from '../createBlockId';
import {
    registerTripReportBlockParser,
    TripReportBlock,
    type TripReportBlockCharacterLimits,
} from '../tripReportBlock';
import { TripReportBlockType } from '../tripReportBlockType';
import {
    TripReportMediaItem,
    type TripReportMediaItemJson,
    type TripReportMediaKind,
} from './tripReportMediaItem';
import { assertTripReportCharacterLimit } from '../../tripReportCharacterLimit';

export type TripReportMediaBlockJson = {
    blockType: TripReportBlockType.Media;
    id: string;
    items: TripReportMediaItemJson[];
    /** The map block new located media is marked on. Kept while auto-linking is switched off. */
    autoLinkMapBlockId?: string;
    /** Whether newly added located media gets a marker on {@link autoLinkMapBlockId}. */
    autoLinkEnabled?: boolean;
};

type MediaBlockFields = {
    items: TripReportMediaItem[];
    autoLinkMapBlockId: string | undefined;
    autoLinkEnabled: boolean;
    captionCharacterLimit: number;
};

/**
 * A media section of a trip report: an ordered list of library-referenced images/videos, each
 * with its own caption. Item count is unbounded here; the report caps total images and videos.
 *
 * The block can also remember a map block to mark photo locations on ({@link autoLinkMapBlockId})
 * and whether that is switched on ({@link autoLinkEnabled}). They are separate so turning the
 * setting off keeps the chosen map. The flag is only ever on while a map is chosen.
 */
export class TripReportMediaBlock extends TripReportBlock {
    readonly blockType = TripReportBlockType.Media;
    readonly items: TripReportMediaItem[];
    /** The remembered target map block, or undefined when none has been chosen. */
    readonly autoLinkMapBlockId?: string;
    /** True only while auto-linking is on; always false when there is no target map. */
    readonly autoLinkEnabled: boolean;
    /** Soft cap applied to every item caption. Not written to JSON. */
    readonly captionCharacterLimit: number;

    constructor(
        id: string,
        captionCharacterLimit: number,
        items: TripReportMediaItem[] = [],
        autoLinkMapBlockId?: string,
        autoLinkEnabled = false,
    ) {
        super(id);
        this.captionCharacterLimit = assertTripReportCharacterLimit(
            captionCharacterLimit,
            'TripReportMediaBlock.captionCharacterLimit',
        );
        this.items = items.map((item) => item.withCharacterLimit(this.captionCharacterLimit));
        const target =
            typeof autoLinkMapBlockId === 'string' && autoLinkMapBlockId.trim().length > 0
                ? autoLinkMapBlockId
                : undefined;
        this.autoLinkMapBlockId = target;
        this.autoLinkEnabled = target !== undefined && autoLinkEnabled;
    }

    static createEmpty(captionCharacterLimit: number): TripReportMediaBlock {
        return new TripReportMediaBlock(createBlockId(TripReportBlockType.Media), captionCharacterLimit);
    }

    private copy(changes: Partial<MediaBlockFields>): TripReportMediaBlock {
        return new TripReportMediaBlock(
            this.id,
            changes.captionCharacterLimit ?? this.captionCharacterLimit,
            changes.items ?? this.items,
            'autoLinkMapBlockId' in changes ? changes.autoLinkMapBlockId : this.autoLinkMapBlockId,
            changes.autoLinkEnabled ?? this.autoLinkEnabled,
        );
    }

    /** Applies the app's soft caption cap to this block and its items. Same limit returns this block. */
    withCaptionCharacterLimit(captionCharacterLimit: number): TripReportMediaBlock {
        if (captionCharacterLimit === this.captionCharacterLimit) {
            const stamped = this.items.every((item) => item.characterLimit === captionCharacterLimit);
            if (stamped) return this;
        }
        return this.copy({ captionCharacterLimit });
    }

    /**
     * Chooses the map new located media is marked on, or clears it with `undefined` (which also
     * turns auto-linking off). Does not change whether auto-linking is on.
     */
    withAutoLinkMapBlockId(mapBlockId: string | undefined): TripReportMediaBlock {
        const target = mapBlockId?.trim() ? mapBlockId : undefined;
        if (target === this.autoLinkMapBlockId) return this;
        return this.copy({
            autoLinkMapBlockId: target,
            autoLinkEnabled: target === undefined ? false : this.autoLinkEnabled,
        });
    }

    /** Turns auto-linking on or off, keeping the chosen map. Turning it on needs a chosen map. */
    withAutoLinkEnabled(enabled: boolean): TripReportMediaBlock {
        const next = enabled && this.autoLinkMapBlockId !== undefined;
        return next === this.autoLinkEnabled ? this : this.copy({ autoLinkEnabled: next });
    }

    withItemAdded(item: TripReportMediaItem): TripReportMediaBlock {
        return this.copy({ items: [...this.items, item] });
    }

    withItemsAdded(items: TripReportMediaItem[]): TripReportMediaBlock {
        if (items.length === 0) return this;
        return this.copy({ items: [...this.items, ...items] });
    }

    /** Replaces the item list. Same contents (by reference, in order) return this block. */
    withItems(items: readonly TripReportMediaItem[]): TripReportMediaBlock {
        if (
            items.length === this.items.length &&
            items.every((item, index) => item === this.items[index])
        ) {
            return this;
        }
        return this.copy({ items: [...items] });
    }

    withItemRemoved(itemId: string): TripReportMediaBlock {
        const next = this.items.filter((item) => item.id !== itemId);
        return next.length === this.items.length ? this : this.copy({ items: next });
    }

    /** Replaces the item with the same id; unknown ids are ignored. */
    withItemReplaced(itemId: string, item: TripReportMediaItem): TripReportMediaBlock {
        let found = false;
        const next = this.items.map((existing) => {
            if (existing.id !== itemId) return existing;
            found = true;
            return item.id === itemId
                ? item
                : new TripReportMediaItem(
                      itemId,
                      item.assetId,
                      item.kind,
                      this.captionCharacterLimit,
                      item.caption,
                      item.linkedFeature,
                  );
        });
        return found ? this.copy({ items: next }) : this;
    }

    withItemCaption(itemId: string, caption: string): TripReportMediaBlock {
        let found = false;
        const next = this.items.map((item) => {
            if (item.id !== itemId) return item;
            found = true;
            return item.withCaption(caption);
        });
        return found ? this.copy({ items: next }) : this;
    }

    /** Links an item to `ref`, or removes its link with `undefined`. Unknown ids are ignored. */
    withItemLinkedFeature(itemId: string, ref: TripReportFeatureRef | undefined): TripReportMediaBlock {
        let found = false;
        let changed = false;
        const next = this.items.map((item) => {
            if (item.id !== itemId) return item;
            found = true;
            const updated = item.withLinkedFeature(ref);
            if (updated !== item) changed = true;
            return updated;
        });
        return found && changed ? this.copy({ items: next }) : this;
    }

    /** Convenience for re-picking media onto an existing slot while keeping its id. */
    withItemAsset(
        itemId: string,
        assetId: string,
        kind: TripReportMediaKind,
        caption?: string,
    ): TripReportMediaBlock {
        let found = false;
        const next = this.items.map((item) => {
            if (item.id !== itemId) return item;
            found = true;
            return item.withAsset(assetId, kind, caption ?? item.caption);
        });
        return found ? this.copy({ items: next }) : this;
    }

    /**
     * Moves the item with `itemId` to `toIndex` (clamped into range). Unknown ids and no-ops
     * return this block unchanged.
     */
    withItemMoved(itemId: string, toIndex: number): TripReportMediaBlock {
        if (!Number.isInteger(toIndex) || this.items.length === 0) return this;
        const fromIndex = this.items.findIndex((item) => item.id === itemId);
        if (fromIndex < 0) return this;
        const clamped = Math.max(0, Math.min(toIndex, this.items.length - 1));
        if (fromIndex === clamped) return this;
        const next = [...this.items];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(clamped, 0, moved!);
        return this.copy({ items: next });
    }

    /**
     * Reorders items to match `orderedIds`. `orderedIds` must be a permutation of the current
     * item ids (same members, no duplicates); otherwise this block is unchanged.
     */
    withItemsReordered(orderedIds: readonly string[]): TripReportMediaBlock {
        if (orderedIds.length !== this.items.length || this.items.length === 0) return this;
        const byId = new Map(this.items.map((item) => [item.id, item]));
        if (byId.size !== this.items.length) return this;
        const next: TripReportMediaItem[] = [];
        const seen = new Set<string>();
        for (const id of orderedIds) {
            if (seen.has(id)) return this;
            const item = byId.get(id);
            if (item === undefined) return this;
            seen.add(id);
            next.push(item);
        }
        if (seen.size !== this.items.length) return this;
        let changed = false;
        for (let i = 0; i < next.length; i++) {
            if (next[i] !== this.items[i]) {
                changed = true;
                break;
            }
        }
        return changed ? this.copy({ items: next }) : this;
    }

    /** Maps items onto gallery items in stored order. */
    toMediaGalleryItems(): MediaGalleryItem[] {
        return this.items.map((item) => item.toMediaGalleryItem());
    }

    toJSON(): TripReportMediaBlockJson {
        const json: TripReportMediaBlockJson = {
            blockType: this.blockType,
            id: this.id,
            items: this.items.map((item) => item.toJSON()),
        };
        if (this.autoLinkMapBlockId !== undefined) {
            json.autoLinkMapBlockId = this.autoLinkMapBlockId;
            if (this.autoLinkEnabled) json.autoLinkEnabled = true;
        }
        return json;
    }

    /**
     * `maxItems` from older JSON is ignored. Saved items are kept even when there are more of
     * them than a report's current image or video cap; the report enforces that cap when items
     * are added.
     */
    static fromResult(result: unknown, limits: TripReportBlockCharacterLimits): TripReportMediaBlock {
        const r = TripReportBlock.assertBlockType(result, TripReportBlockType.Media, 'TripReportMediaBlock');
        const id = TripReportBlock.assertNonEmptyString(r.id, 'TripReportMediaBlock.id');
        const rawItems = r.items;
        const autoLinkMapBlockId =
            typeof r.autoLinkMapBlockId === 'string' && r.autoLinkMapBlockId.trim().length > 0
                ? r.autoLinkMapBlockId
                : undefined;
        const autoLinkEnabled = r.autoLinkEnabled === true;
        const captionCharacterLimit = limits.mediaCaptionCharacterLimit;
        if (rawItems === undefined || rawItems === null) {
            return new TripReportMediaBlock(
                id,
                captionCharacterLimit,
                [],
                autoLinkMapBlockId,
                autoLinkEnabled,
            );
        }
        if (!Array.isArray(rawItems)) {
            throw new Error('TripReportMediaBlock.items must be an array');
        }
        const items: TripReportMediaItem[] = [];
        for (const entry of rawItems) {
            try {
                items.push(
                    TripReportMediaItem.fromJSON(
                        entry as TripReportMediaItemJson,
                        captionCharacterLimit,
                    ),
                );
            } catch (error) {
                console.warn('[TripReportMediaBlock] skipped invalid media item', error);
            }
        }
        return new TripReportMediaBlock(
            id,
            captionCharacterLimit,
            items,
            autoLinkMapBlockId,
            autoLinkEnabled,
        );
    }
}

registerTripReportBlockParser(TripReportBlockType.Media, (res, limits) =>
    TripReportMediaBlock.fromResult(res, limits),
);
