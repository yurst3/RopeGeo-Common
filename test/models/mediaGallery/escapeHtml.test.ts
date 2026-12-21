import { describe, it, expect } from '@jest/globals';
import { escapeHtml, plainTextToCaptionHtml } from '../../../src/models/mediaGallery/escapeHtml';

describe('escapeHtml', () => {
    it('escapes markup-sensitive characters', () => {
        expect(escapeHtml(`A <b>pool</b> & "rope" 'line'`)).toBe(
            'A &lt;b&gt;pool&lt;/b&gt; &amp; &quot;rope&quot; &#39;line&#39;',
        );
    });
});

describe('plainTextToCaptionHtml', () => {
    it('returns escaped html for non-empty text', () => {
        expect(plainTextToCaptionHtml('  Rap 3 <see map>  ')).toBe('Rap 3 &lt;see map&gt;');
    });

    it('returns null for empty or whitespace text', () => {
        expect(plainTextToCaptionHtml('')).toBeNull();
        expect(plainTextToCaptionHtml('   ')).toBeNull();
    });
});
