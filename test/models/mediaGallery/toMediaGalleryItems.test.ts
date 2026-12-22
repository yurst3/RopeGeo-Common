import { describe, it, expect } from '@jest/globals';
import { OfflineBetaSection } from '../../../src/models/betaSections/offlineBetaSection';
import { OfflineBetaSectionImage } from '../../../src/models/betaSections/offlineBetaSectionImage';
import { OnlineBetaSection } from '../../../src/models/betaSections/onlineBetaSection';
import { OnlineBetaSectionImage } from '../../../src/models/betaSections/onlineBetaSectionImage';
import { TripReportFeatureRef } from '../../../src/models/tripReport/blocks/map/features/tripReportFeatureRef';
import { TripReportMediaBlock } from '../../../src/models/tripReport/blocks/media/tripReportMediaBlock';
import {
    TripReportMediaItem,
    TripReportMediaKind,
} from '../../../src/models/tripReport/blocks/media/tripReportMediaItem';

const revision = new Date('2024-01-15T12:00:00Z');

function onlineImage(
    order: number,
    id: string,
    overrides: Partial<{
        bannerUrl: string | null;
        fullUrl: string | null;
        previewUrl: string | null;
        caption: string | null;
        authors: string[] | null;
        linkUrl: string;
    }> = {},
): OnlineBetaSectionImage {
    return new OnlineBetaSectionImage(
        order,
        id,
        overrides.bannerUrl === undefined ? `https://example.com/${id}-banner.jpg` : overrides.bannerUrl,
        overrides.fullUrl === undefined ? `https://example.com/${id}-full.jpg` : overrides.fullUrl,
        overrides.linkUrl ?? `https://example.com/${id}`,
        overrides.caption === undefined ? '<i>Caption</i>' : overrides.caption,
        revision,
        null,
        overrides.previewUrl === undefined ? `https://example.com/${id}-preview.jpg` : overrides.previewUrl,
        overrides.authors === undefined ? ['Ada'] : overrides.authors,
    );
}

describe('toMediaGalleryItem translators', () => {
    it('maps an online beta image using banner and full urls', () => {
        const image = onlineImage(0, 'img-1');
        expect(image.toMediaGalleryItem()).toEqual(
            expect.objectContaining({
                key: 'img-1',
                loadType: 'url',
                kind: 'image',
                previewUri: 'https://example.com/img-1-banner.jpg',
                fullUri: 'https://example.com/img-1-full.jpg',
                captionHtml: '<i>Caption</i>',
                authors: ['Ada'],
                linkUrl: 'https://example.com/img-1',
                assetId: null,
                linkedFeature: null,
            }),
        );
    });

    it('falls back through preview and remaining urls for an online image', () => {
        const image = onlineImage(0, 'img-1', {
            bannerUrl: null,
            fullUrl: null,
            previewUrl: 'https://example.com/preview.jpg',
        });
        const item = image.toMediaGalleryItem();
        expect(item?.previewUri).toBe('https://example.com/preview.jpg');
        expect(item?.fullUri).toBe('https://example.com/preview.jpg');
    });

    it('maps an offline beta image using downloaded paths', () => {
        const image = new OfflineBetaSectionImage(
            1,
            'img-off',
            '/offline/banner.jpg',
            '/offline/full.jpg',
            'https://example.com/file',
            'Local caption',
            revision,
            '/offline/preview.jpg',
            ['Bea'],
        );
        expect(image.toMediaGalleryItem()).toEqual(
            expect.objectContaining({
                key: 'img-off',
                loadType: 'url',
                kind: 'image',
                previewUri: '/offline/banner.jpg',
                fullUri: '/offline/full.jpg',
                captionHtml: 'Local caption',
                authors: ['Bea'],
                linkUrl: 'https://example.com/file',
            }),
        );
    });

    it('returns null when a beta image has no usable uri', () => {
        const image = onlineImage(0, 'img-missing', {
            bannerUrl: null,
            fullUrl: null,
            previewUrl: null,
        });
        expect(image.toMediaGalleryItem()).toBeNull();
    });

    it('maps beta section images sorted by order and omits missing uris', () => {
        const later = onlineImage(2, 'img-later');
        const missing = onlineImage(1, 'img-missing', {
            bannerUrl: null,
            fullUrl: null,
            previewUrl: null,
        });
        const earlier = onlineImage(0, 'img-earlier');
        const section = new OnlineBetaSection(0, 'Approach', 'Text', revision, [
            later,
            missing,
            earlier,
        ]);
        expect(section.toMediaGalleryItems().map((item) => item.key)).toEqual([
            'img-earlier',
            'img-later',
        ]);
    });

    it('maps an offline beta section', () => {
        const image = new OfflineBetaSectionImage(
            0,
            'img-off',
            null,
            '/offline/full.jpg',
            'https://example.com/file',
            null,
            revision,
        );
        const section = new OfflineBetaSection(0, 'Exit', 'Text', revision, [image]);
        const [item] = section.toMediaGalleryItems();
        expect(item.previewUri).toBe('/offline/full.jpg');
        expect(item.fullUri).toBe('/offline/full.jpg');
        expect(item.captionHtml).toBeNull();
    });

    it('maps a trip report media item and escapes a plain-text caption', () => {
        const linkedFeature = new TripReportFeatureRef('map-1', 'feat-1');
        const media = TripReportMediaItem.create({
            assetId: 'PHAsset-1',
            kind: TripReportMediaKind.Video,
            caption: 'Pool <deep> & cold',
            linkedFeature,
            characterLimit: 200,
        });
        expect(media.toMediaGalleryItem()).toEqual(
            expect.objectContaining({
                key: media.id,
                loadType: 'assetId',
                kind: 'video',
                assetId: 'PHAsset-1',
                captionHtml: 'Pool &lt;deep&gt; &amp; cold',
                linkedFeature,
                previewUri: null,
                fullUri: null,
                authors: null,
                linkUrl: null,
            }),
        );
    });

    it('maps an empty trip report caption to null html', () => {
        const media = TripReportMediaItem.create({
            assetId: 'PHAsset-1',
            kind: TripReportMediaKind.Image,
            characterLimit: 200,
        });
        expect(media.toMediaGalleryItem().captionHtml).toBeNull();
    });

    it('maps a trip report media block in stored order', () => {
        const first = TripReportMediaItem.create({
            assetId: 'a',
            kind: TripReportMediaKind.Image,
            caption: 'One',
            characterLimit: 200,
        });
        const second = TripReportMediaItem.create({
            assetId: 'b',
            kind: TripReportMediaKind.Video,
            caption: 'Two',
            characterLimit: 200,
        });
        const block = TripReportMediaBlock.createEmpty(200).withItemsAdded([first, second]);
        const items = block.toMediaGalleryItems();
        expect(items.map((item) => item.key)).toEqual([first.id, second.id]);
        expect(items.map((item) => item.assetId)).toEqual(['a', 'b']);
        expect(items.map((item) => item.captionHtml)).toEqual(['One', 'Two']);
    });
});
