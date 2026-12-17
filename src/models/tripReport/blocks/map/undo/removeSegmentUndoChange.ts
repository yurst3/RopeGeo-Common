import type { TripReportMapBlock } from '../tripReportMapBlock';
import type { TripReportLinkTarget } from '../features/tripReportFeatureRef';
import {
    TripReportLineSegment,
    type TripReportLineSegmentJson,
} from '../features/tripReportLineSegment';
import { MapBlockUndoChange } from './mapBlockUndoChange';

export type RemoveSegmentUndoChangeJson = {
    type: 'removeSegment';
    segment: TripReportLineSegmentJson;
    index: number;
    /** Text blocks and media items that were linked to the segment when it was removed. */
    links?: TripReportLinkTarget[];
};

/** Undoes {@link TripReportMapBlock.withSegmentRemoved} by re-inserting the segment. */
export class RemoveSegmentUndoChange extends MapBlockUndoChange {
    readonly type = 'removeSegment' as const;
    readonly segment: TripReportLineSegmentJson;
    readonly index: number;
    readonly links: readonly TripReportLinkTarget[];

    constructor(
        segment: TripReportLineSegmentJson,
        index: number,
        links: readonly TripReportLinkTarget[] = [],
    ) {
        super();
        this.segment = segment;
        this.index = index;
        this.links = links;
    }

    withLinks(targets: readonly TripReportLinkTarget[]): RemoveSegmentUndoChange {
        return new RemoveSegmentUndoChange(this.segment, this.index, targets);
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        const restored = TripReportLineSegment.fromJSON(this.segment);
        const index = Math.min(this.index, block.segments.length);
        const segments = [...block.segments.slice(0, index), restored, ...block.segments.slice(index)];
        return block.withSegments(segments);
    }

    toJSON(): RemoveSegmentUndoChangeJson {
        const json: RemoveSegmentUndoChangeJson = { type: this.type, segment: this.segment, index: this.index };
        if (this.links.length > 0) json.links = this.links.map((target) => ({ ...target }));
        return json;
    }

    static fromResult(result: unknown): RemoveSegmentUndoChange {
        const r = result as Record<string, unknown>;
        if (r.segment == null || typeof r.segment !== 'object' || Array.isArray(r.segment)) {
            throw new Error('RemoveSegmentUndoChange.segment must be an object');
        }
        // Validate by parsing; store the original JSON shape for toJSON fidelity.
        const segmentJson = r.segment as TripReportLineSegmentJson;
        TripReportLineSegment.fromJSON(segmentJson);
        return new RemoveSegmentUndoChange(
            segmentJson,
            MapBlockUndoChange.assertNonNegativeInteger(r.index, 'RemoveSegmentUndoChange.index'),
            MapBlockUndoChange.parseLinkTargets(r.links),
        );
    }
}
