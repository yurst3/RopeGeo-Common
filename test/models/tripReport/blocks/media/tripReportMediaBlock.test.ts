import { describe, it, expect, jest } from '@jest/globals';
import {
    TripReportBlock,
    TripReportBlockType,
    TripReportMediaBlock,
    TripReportMediaItem,
    TripReportMediaKind,
} from '../../../../../src/models';

function item(assetId: string, kind: TripReportMediaKind = TripReportMediaKind.Image): TripReportMediaItem {
    return TripReportMediaItem.create({ assetId, kind });
}

describe('TripReportMediaBlock', () => {
    it('is a TripReportBlock with the media block type', () => {
        const block = TripReportMediaBlock.createEmpty(10);
        expect(block).toBeInstanceOf(TripReportBlock);
        expect(block.blockType).toBe(TripReportBlockType.Media);
        expect(block.id).toMatch(/^media-/);
        expect(block.maxItems).toBe(10);
        expect(block.items).toEqual([]);
        expect(block.canAddItem).toBe(true);
        expect(block.remainingSlots).toBe(10);
    });

    it('round-trips through JSON', () => {
        const media = item('asset-1').withCaption('Pool');
        const block = TripReportMediaBlock.createEmpty(6).withItemAdded(media);
        const json = JSON.parse(JSON.stringify(block.toJSON()));
        expect(json).toEqual({
            blockType: 'media',
            id: block.id,
            maxItems: 6,
            items: [media.toJSON()],
        });
        expect(TripReportMediaBlock.fromResult(json)).toEqual(block);
        expect(TripReportBlock.fromResult(json)).toEqual(block);
    });

    it('enforces maxItems when adding', () => {
        const block = TripReportMediaBlock.createEmpty(2)
            .withItemAdded(item('a'))
            .withItemAdded(item('b'))
            .withItemAdded(item('c'));
        expect(block.items).toHaveLength(2);
        expect(block.canAddItem).toBe(false);
        expect(block.withItemsAdded([item('d'), item('e')]).items).toHaveLength(2);
    });

    it('truncates withItemsAdded to remaining slots', () => {
        const block = TripReportMediaBlock.createEmpty(3).withItemAdded(item('a'));
        const next = block.withItemsAdded([item('b'), item('c'), item('d')]);
        expect(next.items.map((i) => i.assetId)).toEqual(['a', 'b', 'c']);
    });

    it('updates captions and replaces assets', () => {
        const media = item('old');
        const block = TripReportMediaBlock.createEmpty(5)
            .withItemAdded(media)
            .withItemCaption(media.id, 'New caption')
            .withItemAsset(media.id, 'fresh', TripReportMediaKind.Video);
        expect(block.items[0].caption).toBe('New caption');
        expect(block.items[0].assetId).toBe('fresh');
        expect(block.items[0].kind).toBe(TripReportMediaKind.Video);
        expect(block.items[0].id).toBe(media.id);
    });

    it('removes and replaces items by id', () => {
        const a = item('a');
        const b = item('b');
        const replacement = TripReportMediaItem.create({
            assetId: 'b2',
            kind: TripReportMediaKind.Image,
            caption: 'Replaced',
        });
        const block = TripReportMediaBlock.createEmpty(5)
            .withItemAdded(a)
            .withItemAdded(b)
            .withItemReplaced(b.id, replacement)
            .withItemRemoved(a.id);
        expect(block.items).toHaveLength(1);
        expect(block.items[0].id).toBe(b.id);
        expect(block.items[0].assetId).toBe('b2');
        expect(block.items[0].caption).toBe('Replaced');
    });

    it('reorders items by id list and by move', () => {
        const a = item('a');
        const b = item('b');
        const c = item('c');
        const block = TripReportMediaBlock.createEmpty(5)
            .withItemAdded(a)
            .withItemAdded(b)
            .withItemAdded(c);

        const reordered = block.withItemsReordered([c.id, a.id, b.id]);
        expect(reordered.items.map((i) => i.assetId)).toEqual(['c', 'a', 'b']);

        const moved = block.withItemMoved(c.id, 0);
        expect(moved.items.map((i) => i.assetId)).toEqual(['c', 'a', 'b']);

        expect(block.withItemsReordered([a.id, b.id])).toBe(block);
        expect(block.withItemsReordered([a.id, b.id, 'missing'])).toBe(block);
        expect(block.withItemsReordered([a.id, a.id, b.id])).toBe(block);
        expect(block.withItemMoved('missing', 0)).toBe(block);
        expect(block.withItemMoved(a.id, 0)).toBe(block);
        expect(block.withItemMoved(a.id, 99).items.map((i) => i.assetId)).toEqual(['b', 'c', 'a']);
    });

    it('skips malformed items when parsing', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const block = TripReportMediaBlock.fromResult({
            blockType: 'media',
            id: 'media-1',
            maxItems: 10,
            items: [
                { id: 'ok', assetId: 'a1', kind: 'image', caption: '' },
                { id: '', assetId: 'bad', kind: 'image', caption: '' },
            ],
        });
        warn.mockRestore();
        expect(block.items).toHaveLength(1);
        expect(block.items[0].assetId).toBe('a1');
    });

    it('rejects invalid payloads', () => {
        expect(() => TripReportMediaBlock.fromResult({ blockType: 'media', id: 'm1' })).toThrow(
            'TripReportMediaBlock.maxItems must be a positive integer',
        );
        expect(() =>
            TripReportMediaBlock.fromResult({ blockType: 'text', id: 'm1', maxItems: 1 }),
        ).toThrow('TripReportMediaBlock.blockType must be "media"');
    });
});
