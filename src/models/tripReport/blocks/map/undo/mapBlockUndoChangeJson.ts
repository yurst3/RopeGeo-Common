import type { AddMarkerUndoChangeJson } from './addMarkerUndoChange';
import type { AddPolygonUndoChangeJson } from './addPolygonUndoChange';
import type { AddPolygonWaypointUndoChangeJson } from './addPolygonWaypointUndoChange';
import type { AddSegmentUndoChangeJson } from './addSegmentUndoChange';
import type { AddWaypointUndoChangeJson } from './addWaypointUndoChange';
import type { ImportMapFileUndoChangeJson } from './importMapFileUndoChange';
import type { MoveMarkerUndoChangeJson } from './moveMarkerUndoChange';
import type { MovePolygonUndoChangeJson } from './movePolygonUndoChange';
import type { MovePolygonWaypointUndoChangeJson } from './movePolygonWaypointUndoChange';
import type { MoveWaypointUndoChangeJson } from './moveWaypointUndoChange';
import type { RemoveMarkerUndoChangeJson } from './removeMarkerUndoChange';
import type { RemovePolygonUndoChangeJson } from './removePolygonUndoChange';
import type { RemovePolygonWaypointUndoChangeJson } from './removePolygonWaypointUndoChange';
import type { RemoveSegmentUndoChangeJson } from './removeSegmentUndoChange';
import type { RemoveWaypointUndoChangeJson } from './removeWaypointUndoChange';
import type { SplitSegmentUndoChangeJson } from './splitSegmentUndoChange';

export type MapBlockUndoChangeJson =
    | AddSegmentUndoChangeJson
    | RemoveSegmentUndoChangeJson
    | AddMarkerUndoChangeJson
    | RemoveMarkerUndoChangeJson
    | MoveMarkerUndoChangeJson
    | MoveWaypointUndoChangeJson
    | AddWaypointUndoChangeJson
    | RemoveWaypointUndoChangeJson
    | SplitSegmentUndoChangeJson
    | AddPolygonUndoChangeJson
    | RemovePolygonUndoChangeJson
    | MovePolygonUndoChangeJson
    | AddPolygonWaypointUndoChangeJson
    | RemovePolygonWaypointUndoChangeJson
    | MovePolygonWaypointUndoChangeJson
    | ImportMapFileUndoChangeJson;
