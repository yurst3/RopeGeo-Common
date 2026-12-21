/**
 * Escapes plain text so it can be used as HTML without injecting tags.
 */
export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Normalizes a plain-text caption into HTML, or `null` when the text is empty.
 */
export function plainTextToCaptionHtml(text: string): string | null {
    const trimmed = text.trim();
    if (trimmed.length === 0) return null;
    return escapeHtml(trimmed);
}
