import { describe, it, expect } from '@jest/globals';
import {
    TripReportMediaItem,
    TripReportMediaKind,
} from '../../../../../src/models';

const CAPTION_LIMIT = 200;

describe('TripReportMediaItem', () => {
    it('creates an item with a mediaItem id', () => {
        const item = TripReportMediaItem.create({
            assetId: 'PHAsset-1',
            kind: TripReportMediaKind.Image,
            caption: 'Rap 3',
            characterLimit: CAPTION_LIMIT,
        });
        expect(item.id).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        );
        expect(item.assetId).toBe('PHAsset-1');
        expect(item.kind).toBe(TripReportMediaKind.Image);
        expect(item.caption).toBe('Rap 3');
    });

    it('round-trips through JSON', () => {
        const item = TripReportMediaItem.create({
            assetId: 'asset-video',
            kind: TripReportMediaKind.Video,
            characterLimit: CAPTION_LIMIT,
        }).withCaption('Exit');
        const json = JSON.parse(JSON.stringify(item.toJSON()));
        expect(json).toEqual({
            id: item.id,
            assetId: 'asset-video',
            kind: 'video',
            caption: 'Exit',
        });
        expect(TripReportMediaItem.fromJSON(json, CAPTION_LIMIT)).toEqual(item);
    });

    it('reads a missing caption as empty text', () => {
        const item = TripReportMediaItem.fromJSON(
            {
                id: 'mediaItem-1',
                assetId: 'a1',
                kind: TripReportMediaKind.Image,
            } as never,
            CAPTION_LIMIT,
        );
        expect(item.caption).toBe('');
    });

    it('withAsset keeps the id and updates the library reference', () => {
        const item = TripReportMediaItem.create({
            assetId: 'old',
            kind: TripReportMediaKind.Image,
            caption: 'Keep me',
            characterLimit: CAPTION_LIMIT,
        });
        const next = item.withAsset('new', TripReportMediaKind.Video);
        expect(next.id).toBe(item.id);
        expect(next.assetId).toBe('new');
        expect(next.kind).toBe(TripReportMediaKind.Video);
        expect(next.caption).toBe('Keep me');
    });

    it('rejects invalid payloads', () => {
        expect(() =>
            TripReportMediaItem.fromJSON(
                {
                    id: '',
                    assetId: 'a1',
                    kind: TripReportMediaKind.Image,
                    caption: '',
                },
                CAPTION_LIMIT,
            ),
        ).toThrow('TripReportMediaItem.id must be a non-empty string');
        expect(() =>
            TripReportMediaItem.fromJSON(
                {
                    id: 'm1',
                    assetId: 'a1',
                    kind: 'audio' as never,
                    caption: '',
                },
                CAPTION_LIMIT,
            ),
        ).toThrow('TripReportMediaItem.kind must be one of');
    });

    it('computes the caption count and keeps a soft overflow', () => {
        const item = TripReportMediaItem.create({
            assetId: 'PHAsset-1',
            kind: TripReportMediaKind.Image,
            caption: 'Too long',
            characterLimit: 4,
        });
        expect(item.characterLimit).toBe(4);
        expect(item.characterCount).toBe(8);
        expect(item.isOverCharacterLimit()).toBe(true);
        expect(item.caption).toBe('Too long');
        expect(item.withCaption('Ok').characterLimit).toBe(4);
        expect(item.withCaption('Ok').isOverCharacterLimit()).toBe(false);
        expect(item.toJSON()).not.toHaveProperty('characterLimit');
        expect(item.toJSON()).not.toHaveProperty('characterCount');
        expect(TripReportMediaItem.fromJSON(item.toJSON(), 4)).toEqual(item);
    });
});
