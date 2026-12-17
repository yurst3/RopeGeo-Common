import type { TripReportWaypoint } from '../features/tripReportLineSegment';
import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';
import { parseUndoWaypoint } from './parseUndoWaypoint';

export type MovePolygonWaypointUndoChangeJson = {
    type: 'movePolygonWaypoint';
    polygonId: string;
    waypointIndex: number;
    previousPosition: [number, number];
};

/** Undoes {@link TripReportMapBlock.withPolygonWaypointMoved} by restoring the prior position. */
export class MovePolygonWaypointUndoChange extends MapBlockUndoChange {
    readonly type = 'movePolygonWaypoint' as const;
    readonly polygonId: string;
    readonly waypointIndex: number;
    readonly previousPosition: TripReportWaypoint;

    constructor(polygonId: string, waypointIndex: number, previousPosition: TripReportWaypoint) {
        super();
        this.polygonId = polygonId;
        this.waypointIndex = waypointIndex;
        this.previousPosition = previousPosition;
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        return block.withPolygons(
            block.polygons.map((polygon) =>
                polygon.id === this.polygonId
                    ? polygon.withWaypointMoved(this.waypointIndex, this.previousPosition)
                    : polygon,
            ),
        );
    }

    toJSON(): MovePolygonWaypointUndoChangeJson {
        return {
            type: this.type,
            polygonId: this.polygonId,
            waypointIndex: this.waypointIndex,
            previousPosition: [this.previousPosition[0], this.previousPosition[1]],
        };
    }

    static fromResult(result: unknown): MovePolygonWaypointUndoChange {
        const r = result as Record<string, unknown>;
        return new MovePolygonWaypointUndoChange(
            MapBlockUndoChange.assertNonEmptyString(
                r.polygonId,
                'MovePolygonWaypointUndoChange.polygonId',
            ),
            MapBlockUndoChange.assertNonNegativeInteger(
                r.waypointIndex,
                'MovePolygonWaypointUndoChange.waypointIndex',
            ),
            parseUndoWaypoint(
                r.previousPosition,
                'MovePolygonWaypointUndoChange.previousPosition',
            ),
        );
    }
}
