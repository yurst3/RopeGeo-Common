import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';

export type AddPolygonWaypointUndoChangeJson = {
    type: 'addPolygonWaypoint';
    polygonId: string;
    waypointIndex: number;
};

/** Undoes {@link TripReportMapBlock.withPolygonWaypointInserted} by removing the inserted waypoint. */
export class AddPolygonWaypointUndoChange extends MapBlockUndoChange {
    readonly type = 'addPolygonWaypoint' as const;
    readonly polygonId: string;
    readonly waypointIndex: number;

    constructor(polygonId: string, waypointIndex: number) {
        super();
        this.polygonId = polygonId;
        this.waypointIndex = waypointIndex;
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        return block.withPolygons(
            block.polygons.map((polygon) =>
                polygon.id === this.polygonId
                    ? polygon.withWaypointRemoved(this.waypointIndex)
                    : polygon,
            ),
        );
    }

    toJSON(): AddPolygonWaypointUndoChangeJson {
        return {
            type: this.type,
            polygonId: this.polygonId,
            waypointIndex: this.waypointIndex,
        };
    }

    static fromResult(result: unknown): AddPolygonWaypointUndoChange {
        const r = result as Record<string, unknown>;
        return new AddPolygonWaypointUndoChange(
            MapBlockUndoChange.assertNonEmptyString(
                r.polygonId,
                'AddPolygonWaypointUndoChange.polygonId',
            ),
            MapBlockUndoChange.assertNonNegativeInteger(
                r.waypointIndex,
                'AddPolygonWaypointUndoChange.waypointIndex',
            ),
        );
    }
}
