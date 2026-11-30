import { createBlockId } from '../createBlockId';
import { registerTripReportBlockParser, TripReportBlock } from '../tripReportBlock';
import { TripReportBlockType } from '../tripReportBlockType';
import {
    TripReportMediaItem,
    type TripReportMediaItemJson,
    type TripReportMediaKind,
} from './tripReportMediaItem';

export type TripReportMediaBlockJson = {
    blockType: TripReportBlockType.Media;
    id: string;
    items: TripReportMediaItemJson[];
    maxItems: number;
};

type MediaBlockFields = {
    items: TripReportMediaItem[];
    maxItems: number;
};

/**
 * A media section of a trip report: an ordered list of library-referenced images/videos, each
 * with its own caption. {@link maxItems} is set by the app at creation and persisted.
 */
export class TripReportMediaBlock extends TripReportBlock {
    readonly blockType = TripReportBlockType.Media;
    readonly items: TripReportMediaItem[];
    /** Max media items retained. Set by the app at creation (e.g. Mobile's per-block constant). */
    readonly maxItems: number;

    constructor(id: string, maxItems: number, items: TripReportMediaItem[] = []) {
        super(id);
        this.maxItems = assertPositiveInteger(maxItems, 'TripReportMediaBlock.maxItems');
        this.items = items;
    }

    static createEmpty(maxItems: number): TripReportMediaBlock {
        return new TripReportMediaBlock(createBlockId(TripReportBlockType.Media), maxItems);
    }

    get remainingSlots(): number {
        return Math.max(0, this.maxItems - this.items.length);
    }

    get canAddItem(): boolean {
        return this.remainingSlots > 0;
    }

    private copy(changes: Partial<MediaBlockFields>): TripReportMediaBlock {
        return new TripReportMediaBlock(
            this.id,
            changes.maxItems ?? this.maxItems,
            changes.items ?? this.items,
        );
    }

    /** Items past {@link maxItems} are ignored. */
    withItemAdded(item: TripReportMediaItem): TripReportMediaBlock {
        if (!this.canAddItem) return this;
        return this.copy({ items: [...this.items, item] });
    }

    /** Appends until {@link maxItems}; extras are ignored. */
    withItemsAdded(items: TripReportMediaItem[]): TripReportMediaBlock {
        if (items.length === 0 || !this.canAddItem) return this;
        const room = this.remainingSlots;
        return this.copy({ items: [...this.items, ...items.slice(0, room)] });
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
                : new TripReportMediaItem(itemId, item.assetId, item.kind, item.caption);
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

    toJSON(): TripReportMediaBlockJson {
        return {
            blockType: this.blockType,
            id: this.id,
            items: this.items.map((item) => item.toJSON()),
            maxItems: this.maxItems,
        };
    }

    static fromResult(result: unknown): TripReportMediaBlock {
        const r = TripReportBlock.assertBlockType(result, TripReportBlockType.Media, 'TripReportMediaBlock');
        const id = TripReportBlock.assertNonEmptyString(r.id, 'TripReportMediaBlock.id');
        const maxItems = assertPositiveInteger(r.maxItems, 'TripReportMediaBlock.maxItems');
        const rawItems = r.items;
        if (rawItems === undefined || rawItems === null) {
            return new TripReportMediaBlock(id, maxItems, []);
        }
        if (!Array.isArray(rawItems)) {
            throw new Error('TripReportMediaBlock.items must be an array');
        }
        const items: TripReportMediaItem[] = [];
        for (const entry of rawItems) {
            if (items.length >= maxItems) break;
            try {
                items.push(TripReportMediaItem.fromJSON(entry as TripReportMediaItemJson));
            } catch (error) {
                console.warn('[TripReportMediaBlock] skipped invalid media item', error);
            }
        }
        return new TripReportMediaBlock(id, maxItems, items);
    }
}

function assertPositiveInteger(value: unknown, context: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new Error(`${context} must be a positive integer, got: ${JSON.stringify(value)}`);
    }
    return value;
}

registerTripReportBlockParser(TripReportBlockType.Media, (res) => TripReportMediaBlock.fromResult(res));
