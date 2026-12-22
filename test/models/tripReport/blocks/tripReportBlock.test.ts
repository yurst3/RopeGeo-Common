import { describe, it, expect } from '@jest/globals';
import {
    TRIP_REPORT_BLOCK_TYPES,
    TripReportBlock,
    TripReportBlockType,
    TripReportMapBlock,
    TripReportMediaBlock,
    TripReportMediaItem,
    TripReportMediaKind,
    TripReportTextBlock,
} from '../../../../src/models';

const BLOCK_LIMITS = {
    textHeaderCharacterLimit: 60,
    textBodyCharacterLimit: 2000,
    mediaCaptionCharacterLimit: 200,
};

describe('TripReportBlock.fromResult', () => {
    it('dispatches to the concrete block by blockType', () => {
        const text = TripReportTextBlock.createEmpty(
            BLOCK_LIMITS.textHeaderCharacterLimit,
            BLOCK_LIMITS.textBodyCharacterLimit,
        ).withHeader('Notes');
        const map = TripReportMapBlock.createEmpty(10).withWaypointAppendedToActive([-109.5, 38.5]);
        const media = TripReportMediaBlock.createEmpty(BLOCK_LIMITS.mediaCaptionCharacterLimit).withItemAdded(
            TripReportMediaItem.create({
                assetId: 'a1',
                kind: TripReportMediaKind.Image,
                characterLimit: BLOCK_LIMITS.mediaCaptionCharacterLimit,
            }),
        );
        const parsedText = TripReportBlock.fromResult(JSON.parse(JSON.stringify(text.toJSON())), BLOCK_LIMITS);
        const parsedMap = TripReportBlock.fromResult(JSON.parse(JSON.stringify(map.toJSON())), BLOCK_LIMITS);
        const parsedMedia = TripReportBlock.fromResult(JSON.parse(JSON.stringify(media.toJSON())), BLOCK_LIMITS);
        expect(parsedText).toBeInstanceOf(TripReportTextBlock);
        expect(parsedText).toEqual(text);
        expect(parsedMap).toBeInstanceOf(TripReportMapBlock);
        expect(parsedMap.toJSON()).toEqual(map.toJSON());
        expect(parsedMedia).toBeInstanceOf(TripReportMediaBlock);
        expect(parsedMedia).toEqual(media);
    });

    it('rejects non-objects and unknown block types', () => {
        expect(() => TripReportBlock.fromResult(null, BLOCK_LIMITS)).toThrow('TripReportBlock result must be an object');
        expect(() => TripReportBlock.fromResult({ blockType: 'video', id: 'v1' }, BLOCK_LIMITS)).toThrow(
            'TripReportBlock.blockType must be one of [text, map, media]',
        );
        expect(() => TripReportBlock.fromResult({ id: 'v1' }, BLOCK_LIMITS)).toThrow(
            'TripReportBlock.blockType must be one of',
        );
    });

    it('lists every block type', () => {
        expect([...TRIP_REPORT_BLOCK_TYPES].sort()).toEqual(Object.values(TripReportBlockType).sort());
    });
});
