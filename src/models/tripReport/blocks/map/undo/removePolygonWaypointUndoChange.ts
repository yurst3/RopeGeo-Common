import type { TripReportWaypoint } from '../features/tripReportLineSegment';
import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';
import { parseUndoWaypoint } from './parseUndoWaypoint';

export type RemovePolygonWaypointUndoChangeJson = {
    type: 'removePolygonWaypoint';
    polygonId: string;
    waypointIndex: number;
    waypoint: [number, number];
};

/** Undoes {@link TripReportMapBlock.withPolygonWaypointRemoved} by re-inserting the waypoint. */
export class RemovePolygonWaypointUndoChange extends MapBlockUndoChange {
    readonly type = 'removePolygonWaypoint' as const;
    readonly polygonId: string;
    readonly waypointIndex: number;
    readonly waypoint: TripReportWaypoint;

    constructor(polygonId: string, waypointIndex: number, waypoint: TripReportWaypoint) {
        super();
        this.polygonId = polygonId;
        this.waypointIndex = waypointIndex;
        this.waypoint = waypoint;
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        return block.withPolygons(
            block.polygons.map((polygon) =>
                polygon.id === this.polygonId
                    ? polygon.withWaypointInserted(this.waypointIndex, this.waypoint)
                    : polygon,
            ),
        );
    }

    toJSON(): RemovePolygonWaypointUndoChangeJson {
        return {
            type: this.type,
            polygonId: this.polygonId,
            waypointIndex: this.waypointIndex,
            waypoint: [this.waypoint[0], this.waypoint[1]],
        };
    }

    static fromResult(result: unknown): RemovePolygonWaypointUndoChange {
        const r = result as Record<string, unknown>;
        return new RemovePolygonWaypointUndoChange(
            MapBlockUndoChange.assertNonEmptyString(
                r.polygonId,
                'RemovePolygonWaypointUndoChange.polygonId',
            ),
            MapBlockUndoChange.assertNonNegativeInteger(
                r.waypointIndex,
                'RemovePolygonWaypointUndoChange.waypointIndex',
            ),
            parseUndoWaypoint(r.waypoint, 'RemovePolygonWaypointUndoChange.waypoint'),
        );
    }
}
