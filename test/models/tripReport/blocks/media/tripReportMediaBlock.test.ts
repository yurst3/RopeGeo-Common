import { describe, it, expect, jest } from '@jest/globals';
import {
    TripReportBlock,
    TripReportBlockType,
    TripReportMediaBlock,
    TripReportMediaItem,
    TripReportMediaKind,
} from '../../../../../src/models';

const CAPTION_LIMIT = 200;
const BLOCK_LIMITS = {
    textHeaderCharacterLimit: 60,
    textBodyCharacterLimit: 2000,
    mediaCaptionCharacterLimit: CAPTION_LIMIT,
};

function item(assetId: string, kind: TripReportMediaKind = TripReportMediaKind.Image): TripReportMediaItem {
    return TripReportMediaItem.create({ assetId, kind, characterLimit: CAPTION_LIMIT });
}

describe('TripReportMediaBlock', () => {
    it('is a TripReportBlock with the media block type', () => {
        const block = TripReportMediaBlock.createEmpty(CAPTION_LIMIT);
        expect(block).toBeInstanceOf(TripReportBlock);
        expect(block.blockType).toBe(TripReportBlockType.Media);
        expect(block.id).toMatch(/^media-/);
        expect(block.items).toEqual([]);
    });

    it('round-trips through JSON', () => {
        const media = item('asset-1').withCaption('Pool');
        const block = TripReportMediaBlock.createEmpty(CAPTION_LIMIT).withItemAdded(media);
        const json = JSON.parse(JSON.stringify(block.toJSON()));
        expect(json).toEqual({
            blockType: 'media',
            id: block.id,
            items: [media.toJSON()],
        });
        expect(json).not.toHaveProperty('maxItems');
        expect(TripReportMediaBlock.fromResult(json, BLOCK_LIMITS)).toEqual(block);
        expect(TripReportBlock.fromResult(json, BLOCK_LIMITS)).toEqual(block);
    });

    it('appends every item', () => {
        const block = TripReportMediaBlock.createEmpty(CAPTION_LIMIT)
            .withItemAdded(item('a'))
            .withItemAdded(item('b'))
            .withItemsAdded([item('c'), item('d')]);
        expect(block.items.map((entry) => entry.assetId)).toEqual(['a', 'b', 'c', 'd']);
        expect(block.withItemsAdded([])).toBe(block);
    });

    it('reads older JSON that still includes maxItems without truncating', () => {
        const block = TripReportMediaBlock.fromResult(
            {
                blockType: 'media',
                id: 'media-1',
                maxItems: 1,
                items: [
                    { id: 'i1', assetId: 'a', kind: 'image', caption: '' },
                    { id: 'i2', assetId: 'b', kind: 'video', caption: '' },
                ],
            },
            BLOCK_LIMITS,
        );
        expect(block.items.map((entry) => entry.assetId)).toEqual(['a', 'b']);
        expect(block.toJSON()).not.toHaveProperty('maxItems');
    });

    it('updates captions and replaces assets', () => {
        const media = item('old');
        const block = TripReportMediaBlock.createEmpty(CAPTION_LIMIT)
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
            characterLimit: CAPTION_LIMIT,
        });
        const block = TripReportMediaBlock.createEmpty(CAPTION_LIMIT)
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
        const block = TripReportMediaBlock.createEmpty(CAPTION_LIMIT)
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
        const block = TripReportMediaBlock.fromResult(
            {
                blockType: 'media',
                id: 'media-1',
                items: [
                    { id: 'ok', assetId: 'a1', kind: 'image', caption: '' },
                    { id: '', assetId: 'bad', kind: 'image', caption: '' },
                ],
            },
            BLOCK_LIMITS,
        );
        warn.mockRestore();
        expect(block.items).toHaveLength(1);
        expect(block.items[0].assetId).toBe('a1');
    });

    it('rejects invalid payloads', () => {
        expect(TripReportMediaBlock.fromResult({ blockType: 'media', id: 'm1' }, BLOCK_LIMITS).items).toEqual([]);
        expect(() =>
            TripReportMediaBlock.fromResult({ blockType: 'media', id: 'm1', items: {} }, BLOCK_LIMITS),
        ).toThrow('TripReportMediaBlock.items must be an array');
        expect(() => TripReportMediaBlock.fromResult({ blockType: 'text', id: 'm1' }, BLOCK_LIMITS)).toThrow(
            'TripReportMediaBlock.blockType must be "media"',
        );
    });

    it('stamps the caption character limit onto items and keeps a soft overflow', () => {
        const media = TripReportMediaItem.create({
            assetId: 'asset-1',
            kind: TripReportMediaKind.Image,
            caption: 'Overflow',
            characterLimit: CAPTION_LIMIT,
        });
        const block = TripReportMediaBlock.createEmpty(4).withItemAdded(media);
        expect(block.captionCharacterLimit).toBe(4);
        expect(block.items[0].characterLimit).toBe(4);
        expect(block.items[0].characterCount).toBe(8);
        expect(block.items[0].isOverCharacterLimit()).toBe(true);
        expect(block.withItemCaption(media.id, 'Still too long').items[0].characterLimit).toBe(4);
        expect(block.toJSON()).not.toHaveProperty('captionCharacterLimit');
        expect(
            TripReportMediaBlock.fromResult(block.toJSON(), { ...BLOCK_LIMITS, mediaCaptionCharacterLimit: 4 })
                .items[0].characterLimit,
        ).toBe(4);
    });
});
