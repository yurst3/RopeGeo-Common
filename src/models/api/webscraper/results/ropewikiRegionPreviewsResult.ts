import { Preview } from '../../../previews/preview';
import { RegionPreviewsCursor } from '../params/cursors/regionPreviewsCursor';
import {
    CursorPaginationResults,
    type ValidatedCursorPaginationResponse,
    CursorPaginationResultType,
    registerCursorPaginationParser,
} from '../../results/cursorPaginationResults';

/**
 * Result of getRopewikiRegionPreviews (GET /ropewiki/region/{id}/previews).
 */
export class RopewikiRegionPreviewsResult extends CursorPaginationResults<Preview> {
    constructor(
        results: Preview[],
        nextCursor: RegionPreviewsCursor | string | null,
    ) {
        const nextCursorStr =
            nextCursor === null
                ? null
                : typeof nextCursor === 'string'
                  ? nextCursor
                  : nextCursor.encodeBase64();
        super(results, nextCursorStr, CursorPaginationResultType.RopewikiRegionPreviews);
    }

    /**
     * Build from validated { results, nextCursor }. Decodes nextCursor to ensure valid.
     * Each result is validated via Preview.fromResult.
     */
    static fromResponseBody(
        body: ValidatedCursorPaginationResponse,
    ): RopewikiRegionPreviewsResult {
        const { results: resultsRaw, nextCursor } = body;
        if (nextCursor != null) {
            RegionPreviewsCursor.decodeBase64(nextCursor);
        }
        const results = resultsRaw.map((r) => Preview.fromResult(r));
        return new RopewikiRegionPreviewsResult(results, nextCursor);
    }
}

// Side-effect registration so the base `CursorPaginationResults` class does not import this
// subclass to route `fromResponseBody` (that would be a circular dependency).
registerCursorPaginationParser(
    CursorPaginationResultType.RopewikiRegionPreviews,
    (validated) => RopewikiRegionPreviewsResult.fromResponseBody(validated),
);
