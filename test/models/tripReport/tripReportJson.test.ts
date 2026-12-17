import { describe, it, expect, jest } from '@jest/globals';
import {
    TripReport,
    TripReportDates,
    TripReportDraft,
    TripReportMapBlock,
    TripReportMediaBlock,
    TripReportMediaItem,
    TripReportMediaKind,
    TripReportTextBlock,
    type TripReportLimits,
} from '../../../src/models';

const AUTHOR = { name: 'Ethan', badgeRank: 'gold' as const, badgeIcon: 'tripReport' as const };

const LIMITS: TripReportLimits = {
    maxMapBlocks: 3,
    maxImages: 20,
    maxVideos: 5,
};

function sampleReport(): TripReport {
    return TripReport.createDraft(AUTHOR, LIMITS, new Date(2026, 9, 5, 15, 30))
        .withTitle('Canyon day')
        .withDates(new TripReportDates(new Date(2026, 9, 5), new Date(2026, 9, 7)))
        .withBlockAdded(TripReportTextBlock.createEmpty().withHeader('Approach').withBody('Hot.'))
        .withBlockAdded(
            TripReportMapBlock.createEmpty(10).withWaypointAppendedToActive([-109.5, 38.5], 'white'),
        )
        .withBlockAdded(TripReportMediaBlock.createEmpty());
}

describe('TripReport JSON', () => {
    it('round-trips through a JSON string', () => {
        const report = sampleReport();
        const json = JSON.parse(JSON.stringify(report.toJSON()));
        const restored = TripReport.fromJSON(json, LIMITS);
        expect(restored.toJSON()).toEqual(report.toJSON());
        expect(restored.blocks[0]).toBeInstanceOf(TripReportTextBlock);
        expect(restored.blocks[1]).toBeInstanceOf(TripReportMapBlock);
        expect(restored.blocks[2]).toBeInstanceOf(TripReportMediaBlock);
        expect(restored.userAvatar[0].badgeRank).toBe('gold');
    });

    it('stores dates as local calendar days', () => {
        const json = sampleReport().toJSON();
        expect(json.dates).toEqual({ start: '2026-10-05', end: '2026-10-07' });
        const restored = TripReport.fromJSON(json, LIMITS);
        expect(restored.dates.startDate.getDate()).toBe(5);
        expect(restored.dates.endDate?.getDate()).toBe(7);
    });

    it('drops malformed blocks instead of failing the report', () => {
        const json = sampleReport().toJSON();
        const broken = { ...json, blocks: [...json.blocks, { blockType: 'video', id: 'x' }] };
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const restored = TripReport.fromJSON(broken as typeof json, LIMITS);
        warn.mockRestore();
        expect(restored.blocks).toHaveLength(3);
    });
});

describe('TripReport block caps', () => {
    function image(assetId: string): TripReportMediaItem {
        return TripReportMediaItem.create({ assetId, kind: TripReportMediaKind.Image });
    }

    function video(assetId: string): TripReportMediaItem {
        return TripReportMediaItem.create({ assetId, kind: TripReportMediaKind.Video });
    }

    it('caps images and videos across any number of media blocks', () => {
        const limits: TripReportLimits = { maxMapBlocks: 1, maxImages: 2, maxVideos: 1 };
        let report = TripReport.createDraft(AUTHOR, limits);
        const first = TripReportMediaBlock.createEmpty();
        const second = TripReportMediaBlock.createEmpty();
        report = report.withBlockAdded(first).withBlockAdded(second);
        expect(report.mediaBlockCount).toBe(2);
        expect(report.canAddImage).toBe(true);
        expect(report.canAddVideo).toBe(true);

        report = report.withBlockUpdated(first.id, (block) =>
            (block as TripReportMediaBlock).withItemsAdded([image('a'), video('v1'), image('b')]),
        );
        report = report.withBlockUpdated(second.id, (block) =>
            (block as TripReportMediaBlock).withItemsAdded([image('c'), video('v2')]),
        );

        const firstItems = (report.blocks.find((block) => block.id === first.id) as TripReportMediaBlock)
            .items;
        const secondItems = (report.blocks.find((block) => block.id === second.id) as TripReportMediaBlock)
            .items;
        expect(firstItems.map((item) => item.assetId)).toEqual(['a', 'v1', 'b']);
        expect(secondItems.map((item) => item.assetId)).toEqual([]);
        expect(report.imageCount).toBe(2);
        expect(report.videoCount).toBe(1);
        expect(report.canAddImage).toBe(false);
        expect(report.canAddVideo).toBe(false);

        report = report.withBlockAdded(TripReportMapBlock.createEmpty(10));
        expect(report.canAddMapBlock).toBe(false);
        expect(report.withBlockAdded(TripReportMapBlock.createEmpty(10)).mapBlockCount).toBe(1);

        const restored = TripReport.fromJSON(report.toJSON(), limits);
        expect(restored.maxImages).toBe(2);
        expect(restored.maxVideos).toBe(1);
        expect(restored.toJSON()).not.toHaveProperty('maxImages');
        expect(report.withTitle('Renamed').maxMapBlocks).toBe(1);
    });

    it('keeps saved items when a lower cap is supplied and ignores new ones past it', () => {
        const wide: TripReportLimits = { maxMapBlocks: 1, maxImages: 5, maxVideos: 1 };
        const withImages = TripReport.createDraft(AUTHOR, wide).withBlockAdded(
            TripReportMediaBlock.createEmpty().withItemsAdded([image('a'), image('b'), image('c')]),
        );
        expect(withImages.imageCount).toBe(3);

        const tight: TripReportLimits = { maxMapBlocks: 1, maxImages: 1, maxVideos: 1 };
        const restored = TripReport.fromJSON(withImages.toJSON(), tight);
        expect(restored.imageCount).toBe(3);
        expect(restored.canAddImage).toBe(false);
        const media = restored.blocks[0] as TripReportMediaBlock;
        const next = restored.withBlockUpdated(media.id, (current) =>
            (current as TripReportMediaBlock).withItemAdded(image('d')),
        );
        expect((next.blocks[0] as TripReportMediaBlock).items.map((item) => item.assetId)).toEqual([
            'a',
            'b',
            'c',
        ]);
    });

    it('keeps the previous kind when a replacement would pass the other cap', () => {
        const limits: TripReportLimits = { maxMapBlocks: 1, maxImages: 2, maxVideos: 1 };
        const photo = image('still');
        const report = TripReport.createDraft(AUTHOR, limits).withBlockAdded(
            TripReportMediaBlock.createEmpty().withItemsAdded([photo, video('clip')]),
        );
        const media = report.blocks[0] as TripReportMediaBlock;
        const next = report.withBlockUpdated(media.id, (block) =>
            (block as TripReportMediaBlock).withItemAsset(photo.id, 'clip-2', TripReportMediaKind.Video),
        );
        const item = (next.blocks[0] as TripReportMediaBlock).items[0];
        expect(item.kind).toBe(TripReportMediaKind.Image);
        expect(item.assetId).toBe('still');
        expect(next.videoCount).toBe(1);
    });

    it('rejects non-positive limits', () => {
        expect(() => TripReport.createDraft(AUTHOR, { ...LIMITS, maxImages: 0 })).toThrow(
            'TripReport.maxImages must be a positive integer',
        );
    });
});

describe('TripReport validation', () => {
    it('flags a blank title and saves titles trimmed', () => {
        const report = sampleReport();
        expect(report.isValid).toBe(true);
        expect(report.withTitle('   ').validationErrors).toEqual(['emptyTitle']);
        expect(report.withTitle('  Canyon day ').toJSON().title).toBe('Canyon day');
    });
});

describe('TripReport banner asset', () => {
    it('stores a library asset id and clears with undefined or blank', () => {
        const report = sampleReport().withBannerAssetId('photos-asset-1');
        expect(report.bannerAssetId).toBe('photos-asset-1');
        expect(report.toJSON().bannerAssetId).toBe('photos-asset-1');
        expect(report.withBannerAssetId(undefined).bannerAssetId).toBeUndefined();
        expect(report.withBannerAssetId('   ').bannerAssetId).toBeUndefined();
    });

    it('reads legacy bannerImage JSON as bannerAssetId', () => {
        const json = {
            ...sampleReport().toJSON(),
            bannerImage: 'legacy-asset-id',
        };
        delete (json as { bannerAssetId?: string }).bannerAssetId;
        const restored = TripReport.fromJSON(json as ReturnType<TripReport['toJSON']>, LIMITS);
        expect(restored.bannerAssetId).toBe('legacy-asset-id');
        expect(restored.toJSON().bannerAssetId).toBe('legacy-asset-id');
        expect((restored.toJSON() as { bannerImage?: string }).bannerImage).toBeUndefined();
    });
});

describe('TripReport block order', () => {
    it('reorders blocks without changing them', () => {
        const report = sampleReport();
        const [text, map, media] = report.blocks;
        const reordered = report.withBlocks([media!, text!, map!]);
        expect(reordered.blocks.map((block) => block.id)).toEqual([media!.id, text!.id, map!.id]);
        expect(reordered.blocks[0]).toBe(media);
        expect(reordered.mapBlocks.map((block) => block.id)).toEqual([map!.id]);
        expect(reordered.title).toBe(report.title);
        expect(reordered.withBlocks(reordered.blocks)).toBe(reordered);
        expect(report.blocks.map((block) => block.id)).toEqual([text!.id, map!.id, media!.id]);
    });
});

describe('TripReportDraft', () => {
    it('summarizes a report and round-trips', () => {
        const report = sampleReport();
        const draft = TripReportDraft.fromTripReport(report, new Date('2026-10-08T12:00:00Z'));
        const restored = TripReportDraft.fromJSON(JSON.parse(JSON.stringify(draft.toJSON())));
        expect(restored.id).toBe(report.id);
        expect(restored.title).toBe('Canyon day');
        expect(restored.dates.isMultipleDays).toBe(true);
        expect(restored.updatedAt.toISOString()).toBe('2026-10-08T12:00:00.000Z');
    });
});
