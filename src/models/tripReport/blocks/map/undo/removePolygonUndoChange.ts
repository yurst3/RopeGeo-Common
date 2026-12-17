import type { TripReportLinkTarget } from '../features/tripReportFeatureRef';
import {
    TripReportPolygon,
    type TripReportPolygonJson,
} from '../features/tripReportPolygon';
import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';

export type RemovePolygonUndoChangeJson = {
    type: 'removePolygon';
    polygon: TripReportPolygonJson;
    index: number;
    /** Text blocks and media items that were linked to the polygon when it was removed. */
    links?: TripReportLinkTarget[];
};

/** Undoes {@link TripReportMapBlock.withPolygonRemoved} by re-inserting the polygon. */
export class RemovePolygonUndoChange extends MapBlockUndoChange {
    readonly type = 'removePolygon' as const;
    readonly polygon: TripReportPolygonJson;
    readonly index: number;
    readonly links: readonly TripReportLinkTarget[];

    constructor(
        polygon: TripReportPolygonJson,
        index: number,
        links: readonly TripReportLinkTarget[] = [],
    ) {
        super();
        this.polygon = polygon;
        this.index = index;
        this.links = links;
    }

    withLinks(targets: readonly TripReportLinkTarget[]): RemovePolygonUndoChange {
        return new RemovePolygonUndoChange(this.polygon, this.index, targets);
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        const restored = TripReportPolygon.fromJSON(this.polygon);
        const index = Math.min(this.index, block.polygons.length);
        const polygons = [
            ...block.polygons.slice(0, index),
            restored,
            ...block.polygons.slice(index),
        ];
        return block.withPolygons(polygons);
    }

    toJSON(): RemovePolygonUndoChangeJson {
        const json: RemovePolygonUndoChangeJson = {
            type: this.type,
            polygon: this.polygon,
            index: this.index,
        };
        if (this.links.length > 0) json.links = this.links.map((target) => ({ ...target }));
        return json;
    }

    static fromResult(result: unknown): RemovePolygonUndoChange {
        const r = result as Record<string, unknown>;
        if (r.polygon == null || typeof r.polygon !== 'object' || Array.isArray(r.polygon)) {
            throw new Error('RemovePolygonUndoChange.polygon must be an object');
        }
        const polygonJson = r.polygon as TripReportPolygonJson;
        TripReportPolygon.fromJSON(polygonJson);
        return new RemovePolygonUndoChange(
            polygonJson,
            MapBlockUndoChange.assertNonNegativeInteger(r.index, 'RemovePolygonUndoChange.index'),
            MapBlockUndoChange.parseLinkTargets(r.links),
        );
    }
}
