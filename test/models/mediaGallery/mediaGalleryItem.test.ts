import { describe, it, expect } from '@jest/globals';
import { MediaGalleryItem } from '../../../src/models/mediaGallery/mediaGalleryItem';
import { TripReportFeatureRef } from '../../../src/models/tripReport/blocks/map/features/tripReportFeatureRef';

describe('MediaGalleryItem', () => {
    it('constructs a url item and fills a missing rendition from the other', () => {
        const previewOnly = new MediaGalleryItem({
            key: 'img-1',
            loadType: 'url',
            kind: 'image',
            previewUri: 'https://example.com/banner.jpg',
            captionHtml: '<b>Rap</b>',
            authors: ['Ada'],
            linkUrl: 'https://example.com/file',
        });
        expect(previewOnly.previewUri).toBe('https://example.com/banner.jpg');
        expect(previewOnly.fullUri).toBe('https://example.com/banner.jpg');
        expect(previewOnly.assetId).toBeNull();
        expect(previewOnly.captionHtml).toBe('<b>Rap</b>');
        expect(previewOnly.authors).toEqual(['Ada']);
        expect(previewOnly.linkUrl).toBe('https://example.com/file');
        expect(previewOnly.linkedFeature).toBeNull();

        const fullOnly = new MediaGalleryItem({
            key: 'img-2',
            loadType: 'url',
            kind: 'image',
            fullUri: 'https://example.com/full.jpg',
        });
        expect(fullOnly.previewUri).toBe('https://example.com/full.jpg');
        expect(fullOnly.fullUri).toBe('https://example.com/full.jpg');
    });

    it('constructs an assetId item', () => {
        const linkedFeature = new TripReportFeatureRef('map-1', 'feat-1');
        const item = new MediaGalleryItem({
            key: 'media-1',
            loadType: 'assetId',
            kind: 'video',
            assetId: 'PHAsset-1',
            captionHtml: 'Exit &amp; hike',
            linkedFeature,
        });
        expect(item.assetId).toBe('PHAsset-1');
        expect(item.previewUri).toBeNull();
        expect(item.fullUri).toBeNull();
        expect(item.kind).toBe('video');
        expect(item.linkedFeature).toBe(linkedFeature);
        expect(item.authors).toBeNull();
        expect(item.linkUrl).toBeNull();
    });

    it('requires assetId when loadType is "assetId"', () => {
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'media-1',
                    loadType: 'assetId',
                    kind: 'image',
                }),
        ).toThrow('MediaGalleryItem.assetId must be a non-empty string when loadType is "assetId"');
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'media-1',
                    loadType: 'assetId',
                    kind: 'image',
                    assetId: '   ',
                }),
        ).toThrow('MediaGalleryItem.assetId must be a non-empty string when loadType is "assetId"');
    });

    it('requires a url source when loadType is "url"', () => {
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'img-1',
                    loadType: 'url',
                    kind: 'image',
                }),
        ).toThrow(
            'MediaGalleryItem.previewUri or MediaGalleryItem.fullUri must be a non-empty string when loadType is "url"',
        );
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'img-1',
                    loadType: 'url',
                    kind: 'image',
                    previewUri: '  ',
                    fullUri: null,
                }),
        ).toThrow(
            'MediaGalleryItem.previewUri or MediaGalleryItem.fullUri must be a non-empty string when loadType is "url"',
        );
    });

    it('rejects mixed sources for the chosen loadType', () => {
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'img-1',
                    loadType: 'url',
                    kind: 'image',
                    previewUri: 'https://example.com/banner.jpg',
                    assetId: 'PHAsset-1',
                }),
        ).toThrow('MediaGalleryItem.assetId must be null when loadType is "url"');
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'media-1',
                    loadType: 'assetId',
                    kind: 'image',
                    assetId: 'PHAsset-1',
                    previewUri: 'https://example.com/banner.jpg',
                }),
        ).toThrow(
            'MediaGalleryItem.previewUri and MediaGalleryItem.fullUri must be null when loadType is "assetId"',
        );
    });

    it('rejects invalid key, loadType, and kind', () => {
        expect(
            () =>
                new MediaGalleryItem({
                    key: '',
                    loadType: 'url',
                    kind: 'image',
                    previewUri: 'https://example.com/banner.jpg',
                }),
        ).toThrow('MediaGalleryItem.key must be a non-empty string');
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'img-1',
                    loadType: 'file' as never,
                    kind: 'image',
                    previewUri: 'https://example.com/banner.jpg',
                }),
        ).toThrow('MediaGalleryItem.loadType must be one of');
        expect(
            () =>
                new MediaGalleryItem({
                    key: 'img-1',
                    loadType: 'url',
                    kind: 'audio' as never,
                    previewUri: 'https://example.com/banner.jpg',
                }),
        ).toThrow('MediaGalleryItem.kind must be one of');
    });
});
