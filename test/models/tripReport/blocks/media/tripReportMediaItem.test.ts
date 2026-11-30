import { describe, it, expect } from '@jest/globals';
import {
    TripReportMediaItem,
    TripReportMediaKind,
} from '../../../../../src/models';

describe('TripReportMediaItem', () => {
    it('creates an item with a mediaItem id', () => {
        const item = TripReportMediaItem.create({
            assetId: 'PHAsset-1',
            kind: TripReportMediaKind.Image,
            caption: 'Rap 3',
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
        }).withCaption('Exit');
        const json = JSON.parse(JSON.stringify(item.toJSON()));
        expect(json).toEqual({
            id: item.id,
            assetId: 'asset-video',
            kind: 'video',
            caption: 'Exit',
        });
        expect(TripReportMediaItem.fromJSON(json)).toEqual(item);
    });

    it('reads a missing caption as empty text', () => {
        const item = TripReportMediaItem.fromJSON({
            id: 'mediaItem-1',
            assetId: 'a1',
            kind: TripReportMediaKind.Image,
        } as never);
        expect(item.caption).toBe('');
    });

    it('withAsset keeps the id and updates the library reference', () => {
        const item = TripReportMediaItem.create({
            assetId: 'old',
            kind: TripReportMediaKind.Image,
            caption: 'Keep me',
        });
        const next = item.withAsset('new', TripReportMediaKind.Video);
        expect(next.id).toBe(item.id);
        expect(next.assetId).toBe('new');
        expect(next.kind).toBe(TripReportMediaKind.Video);
        expect(next.caption).toBe('Keep me');
    });

    it('rejects invalid payloads', () => {
        expect(() =>
            TripReportMediaItem.fromJSON({
                id: '',
                assetId: 'a1',
                kind: TripReportMediaKind.Image,
                caption: '',
            }),
        ).toThrow('TripReportMediaItem.id must be a non-empty string');
        expect(() =>
            TripReportMediaItem.fromJSON({
                id: 'm1',
                assetId: 'a1',
                kind: 'audio' as never,
                caption: '',
            }),
        ).toThrow('TripReportMediaItem.kind must be one of');
    });
});
