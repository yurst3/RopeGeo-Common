import { describe, it, expect, jest } from '@jest/globals';
import {
    RemoveMarkerUndoChange,
    RemoveSegmentUndoChange,
    TRIP_REPORT_SCHEMA_VERSION,
    TripReport,
    TripReportFeatureRef,
    TripReportMapBlock,
    TripReportMarkerStyle,
    TripReportMediaBlock,
    TripReportMediaItem,
    TripReportMediaKind,
    TripReportTextBlock,
    parseMapBlockUndoChange,
    type TripReportLimits,
} from '../../../src/models';

const AUTHOR = { name: 'Ethan', badgeBorder: 'gold' as const, badgeIcon: 'tripReport' as const };
const LIMITS: TripReportLimits = {
    maxMapBlocks: 3,
    maxImages: 4,
    maxVideos: 2,
    maxTitleCharacters: 80,
    maxTextHeaderCharacters: 60,
    maxTextBodyCharacters: 2000,
    maxMediaCaptionCharacters: 200,
};

const BLOCK_LIMITS = {
    textHeaderCharacterLimit: LIMITS.maxTextHeaderCharacters,
    textBodyCharacterLimit: LIMITS.maxTextBodyCharacters,
    mediaCaptionCharacterLimit: LIMITS.maxMediaCaptionCharacters,
};

function image(assetId: string): TripReportMediaItem {
    return TripReportMediaItem.create({
        assetId,
        kind: TripReportMediaKind.Image,
        characterLimit: LIMITS.maxMediaCaptionCharacters,
    });
}

type Fixture = {
    report: TripReport;
    mapId: string;
    markerId: string;
    segmentId: string;
    textId: string;
    mediaId: string;
    itemId: string;
};

/** One map (a marker and a segment), a text block, and a media block with one image. */
function fixture(): Fixture {
    const withMarker = TripReportMapBlock.createEmpty(10).withMarkerAdded([-109.5, 38.5]);
    const map = withMarker.block.withWaypointAppendedToActive([-109.4, 38.4]);
    const text = TripReportTextBlock.createEmpty(
        LIMITS.maxTextHeaderCharacters,
        LIMITS.maxTextBodyCharacters,
    ).withBody('Look here');
    const item = image('a1');
    const media = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters).withItemAdded(item);
    const report = TripReport.createDraft(AUTHOR, LIMITS)
        .withBlockAdded(map)
        .withBlockAdded(text)
        .withBlockAdded(media);
    return {
        report,
        mapId: map.id,
        markerId: withMarker.marker.id,
        segmentId: map.segments[0]!.id,
        textId: text.id,
        mediaId: media.id,
        itemId: item.id,
    };
}

function linked(f: Fixture, featureId: string): TripReport {
    const ref = new TripReportFeatureRef(f.mapId, featureId);
    return f.report
        .withBlockUpdated(f.textId, (b) => (b as TripReportTextBlock).withLinkedFeature(ref))
        .withBlockUpdated(f.mediaId, (b) => (b as TripReportMediaBlock).withItemLinkedFeature(f.itemId, ref));
}

function textLink(report: TripReport, id: string) {
    return (report.blocks.find((b) => b.id === id) as TripReportTextBlock).linkedFeature;
}

function itemLink(report: TripReport, mediaId: string, itemId: string) {
    const block = report.blocks.find((b) => b.id === mediaId) as TripReportMediaBlock;
    return block.items.find((i) => i.id === itemId)!.linkedFeature;
}

function mediaBlock(report: TripReport, id: string): TripReportMediaBlock {
    return report.blocks.find((b) => b.id === id) as TripReportMediaBlock;
}

describe('links on text blocks and media items', () => {
    const ref = new TripReportFeatureRef('map-1', 'marker-1');

    it('keeps the link through header, body, caption, and asset changes', () => {
        const text = TripReportTextBlock.createEmpty(
            LIMITS.maxTextHeaderCharacters,
            LIMITS.maxTextBodyCharacters,
        ).withLinkedFeature(ref);
        expect(text.withHeader('H').withBody('B').linkedFeature).toBe(ref);

        const item = image('a').withLinkedFeature(ref);
        expect(item.withCaption('c').linkedFeature).toBe(ref);
        expect(item.withAsset('b', TripReportMediaKind.Video).linkedFeature).toBe(ref);
    });

    it('sets, replaces, and clears links, returning the same instance for no-ops', () => {
        const text = TripReportTextBlock.createEmpty(
            LIMITS.maxTextHeaderCharacters,
            LIMITS.maxTextBodyCharacters,
        );
        expect(text.withLinkedFeature(undefined)).toBe(text);
        const linkedText = text.withLinkedFeature(ref);
        expect(linkedText.withLinkedFeature(new TripReportFeatureRef('map-1', 'marker-1'))).toBe(linkedText);
        expect(linkedText.withLinkedFeature(undefined).linkedFeature).toBeUndefined();
    });

    it('round-trips through JSON and reads a malformed link as unlinked', () => {
        const text = TripReportTextBlock.createEmpty(
            LIMITS.maxTextHeaderCharacters,
            LIMITS.maxTextBodyCharacters,
        ).withLinkedFeature(ref);
        expect(
            TripReportTextBlock.fromResult(text.toJSON(), BLOCK_LIMITS).linkedFeature?.equals(ref),
        ).toBe(true);
        const item = image('a').withLinkedFeature(ref);
        expect(
            TripReportMediaItem.fromJSON(item.toJSON(), LIMITS.maxMediaCaptionCharacters).linkedFeature?.equals(
                ref,
            ),
        ).toBe(true);

        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        expect(
            TripReportTextBlock.fromResult({ ...text.toJSON(), linkedFeature: 5 }, BLOCK_LIMITS).linkedFeature,
        ).toBeUndefined();
        expect(
            TripReportMediaItem.fromJSON(
                { ...item.toJSON(), linkedFeature: { mapBlockId: '' } as never },
                LIMITS.maxMediaCaptionCharacters,
            ).linkedFeature,
        ).toBeUndefined();
        warn.mockRestore();
        expect(
            TripReportTextBlock.createEmpty(
                LIMITS.maxTextHeaderCharacters,
                LIMITS.maxTextBodyCharacters,
            ).toJSON(),
        ).not.toHaveProperty('linkedFeature');
    });

    it('links a media item by id through the block and keeps the link when replaced', () => {
        const item = image('a');
        const block = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters).withItemAdded(item);
        const next = block.withItemLinkedFeature(item.id, ref);
        expect(next.items[0]!.linkedFeature).toBe(ref);
        expect(block.withItemLinkedFeature('missing', ref)).toBe(block);
        expect(next.withItemLinkedFeature(item.id, ref)).toBe(next);
        const replaced = next.withItemReplaced(
            item.id,
            new TripReportMediaItem(
                'other',
                'b',
                TripReportMediaKind.Image,
                LIMITS.maxMediaCaptionCharacters,
                '',
                ref,
            ),
        );
        expect(replaced.items[0]!.id).toBe(item.id);
        expect(replaced.items[0]!.linkedFeature).toBe(ref);
    });
});

describe('media block auto-link', () => {
    it('keeps the target when switched off and clears both with the target', () => {
        const block = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters).withAutoLinkMapBlockId(
            'map-1',
        );
        expect(block.autoLinkEnabled).toBe(false);
        const on = block.withAutoLinkEnabled(true);
        expect(on.autoLinkEnabled).toBe(true);
        const off = on.withAutoLinkEnabled(false);
        expect(off.autoLinkEnabled).toBe(false);
        expect(off.autoLinkMapBlockId).toBe('map-1');
        expect(on.withAutoLinkMapBlockId('map-2').autoLinkEnabled).toBe(true);
        const cleared = on.withAutoLinkMapBlockId(undefined);
        expect(cleared.autoLinkMapBlockId).toBeUndefined();
        expect(cleared.autoLinkEnabled).toBe(false);
    });

    it('cannot be turned on without a target and normalizes enabled-without-target to off', () => {
        const block = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters);
        expect(block.withAutoLinkEnabled(true)).toBe(block);
        expect(
            new TripReportMediaBlock('m', LIMITS.maxMediaCaptionCharacters, [], undefined, true).autoLinkEnabled,
        ).toBe(false);
        expect(
            TripReportMediaBlock.fromResult(
                { blockType: 'media', id: 'm', autoLinkEnabled: true },
                BLOCK_LIMITS,
            ).autoLinkEnabled,
        ).toBe(false);
    });

    it('survives item edits and round-trips through JSON; old saves read as off', () => {
        const item = image('a');
        const block = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters)
            .withItemAdded(item)
            .withAutoLinkMapBlockId('map-1')
            .withAutoLinkEnabled(true)
            .withItemCaption(item.id, 'hi');
        expect(block.autoLinkEnabled).toBe(true);
        const restored = TripReportMediaBlock.fromResult(block.toJSON(), BLOCK_LIMITS);
        expect(restored.autoLinkMapBlockId).toBe('map-1');
        expect(restored.autoLinkEnabled).toBe(true);

        const off = block.withAutoLinkEnabled(false);
        const offRestored = TripReportMediaBlock.fromResult(off.toJSON(), BLOCK_LIMITS);
        expect(offRestored.autoLinkMapBlockId).toBe('map-1');
        expect(offRestored.autoLinkEnabled).toBe(false);

        const old = TripReportMediaBlock.fromResult({ blockType: 'media', id: 'm', items: [] }, BLOCK_LIMITS);
        expect(old.autoLinkMapBlockId).toBeUndefined();
        expect(old.autoLinkEnabled).toBe(false);
        expect(old.toJSON()).not.toHaveProperty('autoLinkMapBlockId');
    });
});

describe('TripReportMapBlock feature lookup', () => {
    it('finds markers and segments but not other ids', () => {
        const f = fixture();
        const map = f.report.blocks[0] as TripReportMapBlock;
        expect(map.hasFeature(f.markerId)).toBe(true);
        expect(map.hasFeature(f.segmentId)).toBe(true);
        expect(map.hasFeature('nope')).toBe(false);
        const marker = map.findFeature(f.markerId)!;
        expect(marker.kind).toBe('marker');
        expect(marker.bounds).toMatchObject({ north: 38.5, south: 38.5, east: -109.5, west: -109.5 });
        expect(map.findFeature(f.segmentId)!.kind).toBe('segment');
        expect(map.findFeature('nope')).toBeUndefined();
        expect(map.hasLinkableFeatures).toBe(true);
        expect(TripReportMapBlock.createEmpty(5).hasLinkableFeatures).toBe(false);
    });

    it('withMarkerAdded returns the new marker and matches withNewMarker', () => {
        const empty = TripReportMapBlock.createEmpty(5);
        const { block, marker } = empty.withMarkerAdded([-100, 40]);
        expect(block.markers).toEqual([marker]);
        expect(block.undoStack).toHaveLength(1);
        expect(empty.withNewMarker([-100, 40]).markers[0]!.name).toBe(marker.name);
    });
});

describe('TripReport feature link targets', () => {
    it('lists every text block and media item linked to a feature', () => {
        const f = fixture();
        const report = linked(f, f.markerId);
        const ref = new TripReportFeatureRef(f.mapId, f.markerId);
        expect(report.featureLinkTargetsFor(ref)).toEqual([
            { kind: 'text', blockId: f.textId },
            { kind: 'media', blockId: f.mediaId, itemId: f.itemId },
        ]);
        expect(report.featureLinkTargetsFor(new TripReportFeatureRef(f.mapId, f.segmentId))).toEqual([]);
        expect(report.resolveFeature(ref)?.feature.kind).toBe('marker');
        expect(report.resolveFeature(new TripReportFeatureRef(f.mapId, 'nope'))).toBeUndefined();
    });

    it('reflects changes on the next report and reports map helpers', () => {
        const f = fixture();
        const report = linked(f, f.markerId);
        const unlinked = report.withBlockUpdated(f.textId, (b) => (b as TripReportTextBlock).withLinkedFeature(undefined));
        expect(unlinked.featureLinkTargetsFor(new TripReportFeatureRef(f.mapId, f.markerId))).toHaveLength(1);
        expect(report.featureLinkTargetsFor(new TripReportFeatureRef(f.mapId, f.markerId))).toHaveLength(2);
        expect(report.mapBlocks.map((b) => b.id)).toEqual([f.mapId]);
        expect(report.hasMapBlocks).toBe(true);
        expect(report.hasLinkableFeatures).toBe(true);
        expect(TripReport.createDraft(AUTHOR, LIMITS).hasMapBlocks).toBe(false);
    });

    it('does not accept a link to a feature that does not exist', () => {
        const f = fixture();
        const report = f.report.withBlockUpdated(f.textId, (b) =>
            (b as TripReportTextBlock).withLinkedFeature(new TripReportFeatureRef(f.mapId, 'nope')),
        );
        expect(textLink(report, f.textId)).toBeUndefined();
    });
});

describe('link cleanup', () => {
    it('removes links when a marker is deleted', () => {
        const f = fixture();
        const report = linked(f, f.markerId).withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withMarkerRemoved(f.markerId),
        );
        expect(textLink(report, f.textId)).toBeUndefined();
        expect(itemLink(report, f.mediaId, f.itemId)).toBeUndefined();
    });

    it('removes links when a segment is deleted and leaves other links alone', () => {
        const f = fixture();
        const withMarkerLink = f.report.withBlockUpdated(f.textId, (b) =>
            (b as TripReportTextBlock).withLinkedFeature(new TripReportFeatureRef(f.mapId, f.markerId)),
        );
        const withBoth = withMarkerLink.withBlockUpdated(f.mediaId, (b) =>
            (b as TripReportMediaBlock).withItemLinkedFeature(f.itemId, new TripReportFeatureRef(f.mapId, f.segmentId)),
        );
        const report = withBoth.withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withSegmentRemoved(f.segmentId),
        );
        expect(itemLink(report, f.mediaId, f.itemId)).toBeUndefined();
        expect(textLink(report, f.textId)?.featureId).toBe(f.markerId);
    });

    it('removes links when undoing the add of a linked feature', () => {
        const f = fixture();
        const added = f.report.withBlockUpdated(f.mapId, (b) => (b as TripReportMapBlock).withMarkerAdded([-1, 1]).block);
        const newMarker = (added.blocks[0] as TripReportMapBlock).markers[1]!;
        const withLink = added.withBlockUpdated(f.textId, (b) =>
            (b as TripReportTextBlock).withLinkedFeature(new TripReportFeatureRef(f.mapId, newMarker.id)),
        );
        const undone = withLink.withMapBlockUndone(f.mapId);
        expect((undone.blocks[0] as TripReportMapBlock).hasFeature(newMarker.id)).toBe(false);
        expect(textLink(undone, f.textId)).toBeUndefined();
    });

    it('removes links and clears auto-link when the map block is removed', () => {
        const f = fixture();
        const withAuto = linked(f, f.markerId).withBlockUpdated(f.mediaId, (b) =>
            (b as TripReportMediaBlock).withAutoLinkMapBlockId(f.mapId).withAutoLinkEnabled(true),
        );
        const report = withAuto.withBlockRemoved(f.mapId);
        expect(textLink(report, f.textId)).toBeUndefined();
        expect(itemLink(report, f.mediaId, f.itemId)).toBeUndefined();
        expect(mediaBlock(report, f.mediaId).autoLinkMapBlockId).toBeUndefined();
        expect(mediaBlock(report, f.mediaId).autoLinkEnabled).toBe(false);
    });

    it('keeps the auto-link when a different block is removed', () => {
        const f = fixture();
        const withAuto = f.report.withBlockUpdated(f.mediaId, (b) =>
            (b as TripReportMediaBlock).withAutoLinkMapBlockId(f.mapId).withAutoLinkEnabled(true),
        );
        const report = withAuto.withBlockRemoved(f.textId);
        expect(mediaBlock(report, f.mediaId).autoLinkEnabled).toBe(true);
    });

    it('drops unresolved links and auto-link targets when loading', () => {
        const f = fixture();
        const report = linked(f, f.markerId).withBlockUpdated(f.mediaId, (b) =>
            (b as TripReportMediaBlock).withAutoLinkMapBlockId(f.mapId).withAutoLinkEnabled(true),
        );
        const json = JSON.parse(JSON.stringify(report.toJSON()));
        const restored = TripReport.fromJSON(json, LIMITS);
        expect(textLink(restored, f.textId)?.featureId).toBe(f.markerId);
        expect(mediaBlock(restored, f.mediaId).autoLinkEnabled).toBe(true);

        const broken = JSON.parse(JSON.stringify(json));
        broken.blocks[0].markers = [];
        broken.blocks[1].linkedFeature.mapBlockId = 'gone';
        broken.blocks[2].autoLinkMapBlockId = 'gone';
        const loaded = TripReport.fromJSON(broken, LIMITS);
        expect(textLink(loaded, f.textId)).toBeUndefined();
        expect(itemLink(loaded, f.mediaId, f.itemId)).toBeUndefined();
        expect(mediaBlock(loaded, f.mediaId).autoLinkMapBlockId).toBeUndefined();
        expect(mediaBlock(loaded, f.mediaId).autoLinkEnabled).toBe(false);
    });

    it('writes schema version 3', () => {
        expect(TRIP_REPORT_SCHEMA_VERSION).toBe(3);
        expect(fixture().report.toJSON().schemaVersion).toBe(3);
    });
});

describe('undo restores links', () => {
    it('restores marker links, keeping the feature id', () => {
        const f = fixture();
        const removed = linked(f, f.markerId).withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withMarkerRemoved(f.markerId),
        );
        const top = (removed.blocks[0] as TripReportMapBlock).topUndoChange as RemoveMarkerUndoChange;
        expect(top).toBeInstanceOf(RemoveMarkerUndoChange);
        expect(top.links).toEqual([
            { kind: 'text', blockId: f.textId },
            { kind: 'media', blockId: f.mediaId, itemId: f.itemId },
        ]);
        const undone = removed.withMapBlockUndone(f.mapId);
        expect(textLink(undone, f.textId)?.equals(new TripReportFeatureRef(f.mapId, f.markerId))).toBe(true);
        expect(itemLink(undone, f.mediaId, f.itemId)?.featureId).toBe(f.markerId);
    });

    it('restores segment links', () => {
        const f = fixture();
        const removed = linked(f, f.segmentId).withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withSegmentRemoved(f.segmentId),
        );
        expect((removed.blocks[0] as TripReportMapBlock).topUndoChange).toBeInstanceOf(RemoveSegmentUndoChange);
        const undone = removed.withMapBlockUndone(f.mapId);
        expect(textLink(undone, f.textId)?.featureId).toBe(f.segmentId);
        expect(itemLink(undone, f.mediaId, f.itemId)?.featureId).toBe(f.segmentId);
    });

    it('skips targets whose source was deleted or has since been relinked', () => {
        const f = fixture();
        const removed = linked(f, f.markerId).withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withMarkerRemoved(f.markerId),
        );
        const other = new TripReportFeatureRef(f.mapId, f.segmentId);
        const changed = removed
            .withBlockUpdated(f.textId, (b) => (b as TripReportTextBlock).withLinkedFeature(other))
            .withBlockUpdated(f.mediaId, (b) => (b as TripReportMediaBlock).withItemRemoved(f.itemId));
        const undone = changed.withMapBlockUndone(f.mapId);
        expect(textLink(undone, f.textId)?.featureId).toBe(f.segmentId);
        expect(mediaBlock(undone, f.mediaId).items).toHaveLength(0);
    });

    it('does nothing when the undo stack is empty or the block is not a map', () => {
        const f = fixture();
        expect(f.report.withMapBlockUndone(f.textId)).toBe(f.report);
        const empty = TripReport.createDraft(AUTHOR, LIMITS).withBlockAdded(TripReportMapBlock.createEmpty(5));
        expect(empty.withMapBlockUndone(empty.blocks[0]!.id)).toBe(empty);
    });

    it('round-trips undo entries with and without links, and reads old entries', () => {
        const f = fixture();
        const removed = linked(f, f.markerId).withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withMarkerRemoved(f.markerId),
        );
        const restored = TripReport.fromJSON(JSON.parse(JSON.stringify(removed.toJSON())), LIMITS);
        const top = (restored.blocks[0] as TripReportMapBlock).topUndoChange as RemoveMarkerUndoChange;
        expect(top.links).toHaveLength(2);
        expect(restored.withMapBlockUndone(f.mapId).featureLinkTargetsFor(new TripReportFeatureRef(f.mapId, f.markerId))).toHaveLength(2);

        const plain = new RemoveMarkerUndoChange(top.marker, 0);
        expect(plain.toJSON()).not.toHaveProperty('links');
        const old = parseMapBlockUndoChange({ type: 'removeMarker', marker: top.marker, index: 0 });
        expect((old as RemoveMarkerUndoChange).links).toEqual([]);

        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const lenient = parseMapBlockUndoChange({
            ...plain.toJSON(),
            links: [{ kind: 'text', blockId: 'a' }, { kind: 'bogus' }, 7],
        }) as RemoveMarkerUndoChange;
        warn.mockRestore();
        expect(lenient.links).toEqual([{ kind: 'text', blockId: 'a' }]);
    });

    it('does not capture links for entries that are not marker or segment removals', () => {
        const f = fixture();
        const moved = linked(f, f.markerId).withBlockUpdated(f.mapId, (b) =>
            (b as TripReportMapBlock).withMarkerMoved(f.markerId, [-1, 1]),
        );
        expect(textLink(moved, f.textId)?.featureId).toBe(f.markerId);
        expect((moved.blocks[0] as TripReportMapBlock).topUndoChange?.withLinks([{ kind: 'text', blockId: 'x' }])).toBe(
            (moved.blocks[0] as TripReportMapBlock).topUndoChange,
        );
    });

    it('loses stored links when the entry falls off the undo stack', () => {
        const f = fixture();
        const small = TripReportMapBlock.createEmpty(1).withMarkerAdded([-109.5, 38.5]);
        const text = TripReportTextBlock.createEmpty(
            LIMITS.maxTextHeaderCharacters,
            LIMITS.maxTextBodyCharacters,
        );
        const report = TripReport.createDraft(AUTHOR, LIMITS).withBlockAdded(small.block).withBlockAdded(text);
        const ref = new TripReportFeatureRef(small.block.id, small.marker.id);
        const removed = report
            .withBlockUpdated(text.id, (b) => (b as TripReportTextBlock).withLinkedFeature(ref))
            .withBlockUpdated(small.block.id, (b) => (b as TripReportMapBlock).withMarkerRemoved(small.marker.id))
            .withBlockUpdated(small.block.id, (b) => (b as TripReportMapBlock).withMarkerAdded([0, 0]).block);
        const undone = removed.withMapBlockUndone(small.block.id);
        expect((undone.blocks[0] as TripReportMapBlock).hasFeature(small.marker.id)).toBe(false);
        expect(textLink(undone, text.id)).toBeUndefined();
        expect(f.report.blocks).toHaveLength(3);
    });
});

describe('withMediaItemsAddedWithLocations', () => {
    const OPTIONS = { clusterRadiusMeters: 50 };

    function autoFixture(enabled = true) {
        const map = TripReportMapBlock.createEmpty(10);
        const media = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters)
            .withAutoLinkMapBlockId(map.id)
            .withAutoLinkEnabled(enabled);
        const report = TripReport.createDraft(AUTHOR, LIMITS).withBlockAdded(map).withBlockAdded(media);
        return { report, mapId: map.id, mediaId: media.id };
    }

    function markers(report: TripReport, mapId: string) {
        return (report.blocks.find((b) => b.id === mapId) as TripReportMapBlock).markers;
    }

    it('creates a camera marker per located item and links the item to it', () => {
        const { report, mapId, mediaId } = autoFixture();
        const items = [image('a'), image('b'), image('c')];
        const result = report.withMediaItemsAddedWithLocations(
            mediaId,
            items,
            [[-109.5, 38.5], [-100.0, 40.0], null],
            OPTIONS,
        );
        const created = markers(result, mapId);
        expect(created).toHaveLength(2);
        expect(created[0]!.style).toBe(TripReportMarkerStyle.Camera);
        const block = mediaBlock(result, mediaId);
        expect(block.items).toHaveLength(3);
        expect(block.items[0]!.linkedFeature?.featureId).toBe(created[0]!.id);
        expect(block.items[1]!.linkedFeature?.featureId).toBe(created[1]!.id);
        expect(block.items[2]!.linkedFeature).toBeUndefined();
        expect(block.items[0]!.linkedFeature?.mapBlockId).toBe(mapId);
        expect(result.featureLinkTargetsFor(new TripReportFeatureRef(mapId, created[0]!.id))).toHaveLength(1);
    });

    it('clusters nearby items in one batch and across batches in the same block', () => {
        const { report, mapId, mediaId } = autoFixture();
        const first = report.withMediaItemsAddedWithLocations(
            mediaId,
            [image('a'), image('b'), image('c')],
            [[-109.5, 38.5], [-109.50001, 38.50001], [-109.4, 38.4]],
            OPTIONS,
        );
        expect(markers(first, mapId)).toHaveLength(2);
        const block = mediaBlock(first, mediaId);
        expect(block.items[0]!.linkedFeature?.featureId).toBe(block.items[1]!.linkedFeature?.featureId);

        const second = first.withMediaItemsAddedWithLocations(mediaId, [image('d')], [[-109.50002, 38.5]], OPTIONS);
        expect(markers(second, mapId)).toHaveLength(2);
        expect(mediaBlock(second, mediaId).items[3]!.linkedFeature?.featureId).toBe(
            block.items[0]!.linkedFeature?.featureId,
        );
    });

    it('does not reuse markers made by other blocks and gives each item its own marker at radius zero', () => {
        const { report, mapId, mediaId } = autoFixture();
        const existing = report.withBlockUpdated(mapId, (b) => (b as TripReportMapBlock).withMarkerAdded([-109.5, 38.5]).block);
        const result = existing.withMediaItemsAddedWithLocations(mediaId, [image('a')], [[-109.5, 38.5]], OPTIONS);
        expect(markers(result, mapId)).toHaveLength(2);

        const zero = report.withMediaItemsAddedWithLocations(
            mediaId,
            [image('a'), image('b')],
            [[-109.5, 38.5], [-109.5, 38.5]],
            { clusterRadiusMeters: 0 },
        );
        expect(markers(zero, mapId)).toHaveLength(2);
    });

    it('only adds items when auto-link is off, has no map, or the map is gone', () => {
        const off = autoFixture(false);
        const offResult = off.report.withMediaItemsAddedWithLocations(off.mediaId, [image('a')], [[-1, 1]], OPTIONS);
        expect(markers(offResult, off.mapId)).toHaveLength(0);
        expect(mediaBlock(offResult, off.mediaId).items).toHaveLength(1);
        expect(mediaBlock(offResult, off.mediaId).items[0]!.linkedFeature).toBeUndefined();

        const gone = autoFixture().report.withBlockRemoved(off.mapId);
        const media = TripReportMediaBlock.createEmpty(LIMITS.maxMediaCaptionCharacters);
        const noMap = gone.withBlockAdded(media).withMediaItemsAddedWithLocations(media.id, [image('a')], [[-1, 1]], OPTIONS);
        expect(mediaBlock(noMap, media.id).items).toHaveLength(1);
    });

    it('ignores invalid locations and items that the caps dropped', () => {
        const { report, mapId, mediaId } = autoFixture();
        const invalid = report.withMediaItemsAddedWithLocations(
            mediaId,
            [image('a'), image('b'), image('c')],
            [[Number.NaN, 0], [500, 0], [0, 95]],
            OPTIONS,
        );
        expect(markers(invalid, mapId)).toHaveLength(0);

        const items = [1, 2, 3, 4, 5, 6].map((n) => image(`i${n}`));
        const locations = items.map((_, i) => [-100 + i, 40] as const);
        const capped = report.withMediaItemsAddedWithLocations(mediaId, items, locations, OPTIONS);
        expect(mediaBlock(capped, mediaId).items).toHaveLength(LIMITS.maxImages);
        expect(markers(capped, mapId)).toHaveLength(LIMITS.maxImages);
    });

    it('leaves items that already have a link alone and undoing a created marker removes its link', () => {
        const { report, mapId, mediaId } = autoFixture();
        const ref = new TripReportFeatureRef(mapId, 'preset');
        const preset = image('a').withLinkedFeature(ref);
        const kept = report.withMediaItemsAddedWithLocations(mediaId, [preset], [[-1, 1]], OPTIONS);
        expect(markers(kept, mapId)).toHaveLength(0);

        const made = report.withMediaItemsAddedWithLocations(mediaId, [image('b')], [[-1, 1]], OPTIONS);
        const undone = made.withMapBlockUndone(mapId);
        expect(markers(undone, mapId)).toHaveLength(0);
        expect(mediaBlock(undone, mediaId).items[0]!.linkedFeature).toBeUndefined();
    });
});
