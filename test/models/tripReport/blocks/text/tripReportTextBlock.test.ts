import { describe, it, expect } from '@jest/globals';
import { TripReportBlock, TripReportBlockType, TripReportTextBlock } from '../../../../../src/models';

const HEADER_LIMIT = 60;
const BODY_LIMIT = 2000;
const BLOCK_LIMITS = {
    textHeaderCharacterLimit: HEADER_LIMIT,
    textBodyCharacterLimit: BODY_LIMIT,
    mediaCaptionCharacterLimit: 200,
};

describe('TripReportTextBlock', () => {
    it('is a TripReportBlock with the text block type', () => {
        const block = TripReportTextBlock.createEmpty(HEADER_LIMIT, BODY_LIMIT);
        expect(block).toBeInstanceOf(TripReportBlock);
        expect(block.blockType).toBe(TripReportBlockType.Text);
        expect(block.id).toMatch(/^text-/);
    });

    it('round-trips through JSON', () => {
        const block = TripReportTextBlock.createEmpty(HEADER_LIMIT, BODY_LIMIT)
            .withHeader('Approach')
            .withBody('Hot and dry.');
        const json = JSON.parse(JSON.stringify(block.toJSON()));
        expect(json).toEqual({ blockType: 'text', id: block.id, header: 'Approach', body: 'Hot and dry.' });
        expect(TripReportTextBlock.fromResult(json, BLOCK_LIMITS)).toEqual(block);
    });

    it('reads a missing header or body as empty text', () => {
        const block = TripReportTextBlock.fromResult({ blockType: 'text', id: 't1' }, BLOCK_LIMITS);
        expect(block.header).toBe('');
        expect(block.body).toBe('');
    });

    it('rejects invalid payloads', () => {
        expect(() => TripReportTextBlock.fromResult({ blockType: 'text', id: '' }, BLOCK_LIMITS)).toThrow(
            'TripReportTextBlock.id must be a non-empty string',
        );
        expect(() =>
            TripReportTextBlock.fromResult({ blockType: 'text', id: 't1', body: 3 }, BLOCK_LIMITS),
        ).toThrow('TripReportTextBlock.body must be a string');
        expect(() => TripReportTextBlock.fromResult({ blockType: 'map', id: 't1' }, BLOCK_LIMITS)).toThrow(
            'TripReportTextBlock.blockType must be "text"',
        );
    });

    it('computes header and body counts and keeps a soft overflow', () => {
        const block = TripReportTextBlock.createEmpty(8, 10)
            .withHeader('Approach')
            .withBody('Hot and dry');
        expect(block.headerCharacterLimit).toBe(8);
        expect(block.bodyCharacterLimit).toBe(10);
        expect(block.headerCharacterCount).toBe(8);
        expect(block.bodyCharacterCount).toBe(11);
        expect(block.isHeaderOverCharacterLimit()).toBe(false);
        expect(block.isBodyOverCharacterLimit()).toBe(true);
        expect(block.body).toBe('Hot and dry');
        expect(block.withBody('Short').bodyCharacterLimit).toBe(10);
        expect(block.toJSON()).not.toHaveProperty('headerCharacterLimit');
        expect(block.toJSON()).not.toHaveProperty('bodyCharacterCount');
        expect(
            TripReportTextBlock.fromResult(block.toJSON(), {
                ...BLOCK_LIMITS,
                textHeaderCharacterLimit: 8,
                textBodyCharacterLimit: 10,
            }),
        ).toEqual(block);
    });
});
