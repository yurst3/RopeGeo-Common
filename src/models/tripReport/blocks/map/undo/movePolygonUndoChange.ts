import type { TripReportWaypoint } from '../features/tripReportLineSegment';
import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';
import { parseUndoWaypoint } from './parseUndoWaypoint';

export type MovePolygonUndoChangeJson = {
    type: 'movePolygon';
    polygonId: string;
    previousWaypoints: [number, number][];
};

/** Undoes {@link TripReportMapBlock.withPolygonMoved} by restoring prior waypoints. */
export class MovePolygonUndoChange extends MapBlockUndoChange {
    readonly type = 'movePolygon' as const;
    readonly polygonId: string;
    readonly previousWaypoints: readonly TripReportWaypoint[];

    constructor(polygonId: string, previousWaypoints: readonly TripReportWaypoint[]) {
        super();
        this.polygonId = polygonId;
        this.previousWaypoints = previousWaypoints;
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        return block.withPolygons(
            block.polygons.map((polygon) =>
                polygon.id === this.polygonId
                    ? polygon.withWaypoints(this.previousWaypoints)
                    : polygon,
            ),
        );
    }

    toJSON(): MovePolygonUndoChangeJson {
        return {
            type: this.type,
            polygonId: this.polygonId,
            previousWaypoints: this.previousWaypoints.map(([lng, lat]) => [lng, lat]),
        };
    }

    static fromResult(result: unknown): MovePolygonUndoChange {
        const r = result as Record<string, unknown>;
        if (!Array.isArray(r.previousWaypoints)) {
            throw new Error('MovePolygonUndoChange.previousWaypoints must be an array');
        }
        return new MovePolygonUndoChange(
            MapBlockUndoChange.assertNonEmptyString(r.polygonId, 'MovePolygonUndoChange.polygonId'),
            r.previousWaypoints.map((entry, index) =>
                parseUndoWaypoint(entry, `MovePolygonUndoChange.previousWaypoints[${index}]`),
            ),
        );
    }
}
