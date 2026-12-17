import type { TripReportMapBlock } from '../tripReportMapBlock';
import type { TripReportLinkTarget } from '../features/tripReportFeatureRef';
import { TripReportMarker, type TripReportMarkerJson } from '../features/tripReportMarker';
import { MapBlockUndoChange } from './mapBlockUndoChange';

export type RemoveMarkerUndoChangeJson = {
    type: 'removeMarker';
    marker: TripReportMarkerJson;
    index: number;
    /** Text blocks and media items that were linked to the marker when it was removed. */
    links?: TripReportLinkTarget[];
};

/** Undoes {@link TripReportMapBlock.withMarkerRemoved} by re-inserting the marker. */
export class RemoveMarkerUndoChange extends MapBlockUndoChange {
    readonly type = 'removeMarker' as const;
    readonly marker: TripReportMarkerJson;
    readonly index: number;
    readonly links: readonly TripReportLinkTarget[];

    constructor(marker: TripReportMarkerJson, index: number, links: readonly TripReportLinkTarget[] = []) {
        super();
        this.marker = marker;
        this.index = index;
        this.links = links;
    }

    withLinks(targets: readonly TripReportLinkTarget[]): RemoveMarkerUndoChange {
        return new RemoveMarkerUndoChange(this.marker, this.index, targets);
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        const restored = TripReportMarker.fromJSON(this.marker);
        const index = Math.min(this.index, block.markers.length);
        const markers = [...block.markers.slice(0, index), restored, ...block.markers.slice(index)];
        return block.withMarkers(markers);
    }

    toJSON(): RemoveMarkerUndoChangeJson {
        const json: RemoveMarkerUndoChangeJson = { type: this.type, marker: this.marker, index: this.index };
        if (this.links.length > 0) json.links = this.links.map((target) => ({ ...target }));
        return json;
    }

    static fromResult(result: unknown): RemoveMarkerUndoChange {
        const r = result as Record<string, unknown>;
        if (r.marker == null || typeof r.marker !== 'object' || Array.isArray(r.marker)) {
            throw new Error('RemoveMarkerUndoChange.marker must be an object');
        }
        const markerJson = r.marker as TripReportMarkerJson;
        TripReportMarker.fromJSON(markerJson);
        return new RemoveMarkerUndoChange(
            markerJson,
            MapBlockUndoChange.assertNonNegativeInteger(r.index, 'RemoveMarkerUndoChange.index'),
            MapBlockUndoChange.parseLinkTargets(r.links),
        );
    }
}
