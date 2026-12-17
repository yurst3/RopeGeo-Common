import { AddMarkerUndoChange } from './addMarkerUndoChange';
import { AddPolygonUndoChange } from './addPolygonUndoChange';
import { AddPolygonWaypointUndoChange } from './addPolygonWaypointUndoChange';
import { AddSegmentUndoChange } from './addSegmentUndoChange';
import { AddWaypointUndoChange } from './addWaypointUndoChange';
import { ImportMapFileUndoChange } from './importMapFileUndoChange';
import type { MapBlockUndoChange } from './mapBlockUndoChange';
import { MoveMarkerUndoChange } from './moveMarkerUndoChange';
import { MovePolygonUndoChange } from './movePolygonUndoChange';
import { MovePolygonWaypointUndoChange } from './movePolygonWaypointUndoChange';
import { MoveWaypointUndoChange } from './moveWaypointUndoChange';
import { RemoveMarkerUndoChange } from './removeMarkerUndoChange';
import { RemovePolygonUndoChange } from './removePolygonUndoChange';
import { RemovePolygonWaypointUndoChange } from './removePolygonWaypointUndoChange';
import { RemoveSegmentUndoChange } from './removeSegmentUndoChange';
import { RemoveWaypointUndoChange } from './removeWaypointUndoChange';
import { SplitSegmentUndoChange } from './splitSegmentUndoChange';

/** Dispatches a stored undo JSON object to the matching concrete {@link MapBlockUndoChange}. */
export function parseMapBlockUndoChange(result: unknown): MapBlockUndoChange {
    if (result == null || typeof result !== 'object' || Array.isArray(result)) {
        throw new Error('MapBlockUndoChange result must be an object');
    }
    const type = (result as { type?: unknown }).type;
    switch (type) {
        case 'addSegment':
            return AddSegmentUndoChange.fromResult(result);
        case 'removeSegment':
            return RemoveSegmentUndoChange.fromResult(result);
        case 'addMarker':
            return AddMarkerUndoChange.fromResult(result);
        case 'removeMarker':
            return RemoveMarkerUndoChange.fromResult(result);
        case 'moveMarker':
            return MoveMarkerUndoChange.fromResult(result);
        case 'moveWaypoint':
            return MoveWaypointUndoChange.fromResult(result);
        case 'addWaypoint':
            return AddWaypointUndoChange.fromResult(result);
        case 'removeWaypoint':
            return RemoveWaypointUndoChange.fromResult(result);
        case 'splitSegment':
            return SplitSegmentUndoChange.fromResult(result);
        case 'addPolygon':
            return AddPolygonUndoChange.fromResult(result);
        case 'removePolygon':
            return RemovePolygonUndoChange.fromResult(result);
        case 'movePolygon':
            return MovePolygonUndoChange.fromResult(result);
        case 'addPolygonWaypoint':
            return AddPolygonWaypointUndoChange.fromResult(result);
        case 'removePolygonWaypoint':
            return RemovePolygonWaypointUndoChange.fromResult(result);
        case 'movePolygonWaypoint':
            return MovePolygonWaypointUndoChange.fromResult(result);
        case 'importMapFile':
            return ImportMapFileUndoChange.fromResult(result);
        default:
            throw new Error(`Unknown MapBlockUndoChange.type: ${JSON.stringify(type)}`);
    }
}
