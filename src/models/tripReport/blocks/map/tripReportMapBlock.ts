import type { Feature, GeoJsonProperties, Point, Polygon } from 'geojson';
import { EnrichedGeoJsonMapFile } from '../../../mapFile/enrichedGeoJsonMapFile';
import { mapFileExportSupportsPolygons, type MapFileExportFormat } from '../../../mapFile/util/formats';
import { LEGEND_ID_PROPERTY, ROPEGEO_PROPERTY, STYLE_PROPERTY } from '../../../mapFile/util/properties';
import { Bounds } from '../../../minimap/bounds';
import {
    TripReportLineSegment,
    waypointOffsetToward,
    type TripReportLineColor,
    type TripReportLineSegmentJson,
    type TripReportWaypoint,
} from './features/tripReportLineSegment';
import {
    TripReportMarker,
    type TripReportMarkerJson,
    type TripReportMarkerStyle,
} from './features/tripReportMarker';
import {
    TRIP_REPORT_POLYGON_MIN_WAYPOINTS,
    TripReportPolygon,
    type TripReportPolygonJson,
} from './features/tripReportPolygon';
import { AddMarkerUndoChange } from './undo/addMarkerUndoChange';
import { AddPolygonUndoChange } from './undo/addPolygonUndoChange';
import { AddPolygonWaypointUndoChange } from './undo/addPolygonWaypointUndoChange';
import { AddSegmentUndoChange } from './undo/addSegmentUndoChange';
import { AddWaypointUndoChange } from './undo/addWaypointUndoChange';
import { ImportMapFileUndoChange } from './undo/importMapFileUndoChange';
import { MapBlockUndoChange, type MapBlockUndoChangeJson } from './undo/mapBlockUndoChange';
import { MoveMarkerUndoChange } from './undo/moveMarkerUndoChange';
import { MovePolygonUndoChange } from './undo/movePolygonUndoChange';
import { MovePolygonWaypointUndoChange } from './undo/movePolygonWaypointUndoChange';
import { MoveWaypointUndoChange } from './undo/moveWaypointUndoChange';
import { RemoveMarkerUndoChange } from './undo/removeMarkerUndoChange';
import { RemovePolygonUndoChange } from './undo/removePolygonUndoChange';
import { RemovePolygonWaypointUndoChange } from './undo/removePolygonWaypointUndoChange';
import { RemoveSegmentUndoChange } from './undo/removeSegmentUndoChange';
import { RemoveWaypointUndoChange } from './undo/removeWaypointUndoChange';
import { SplitSegmentUndoChange } from './undo/splitSegmentUndoChange';
import { createBlockId } from '../createBlockId';
import { registerTripReportBlockParser, TripReportBlock } from '../tripReportBlock';
import { TripReportBlockType } from '../tripReportBlockType';

export type TripReportMapBlockJson = {
    blockType: TripReportBlockType.Map;
    id: string;
    segments: TripReportLineSegmentJson[];
    nextSegmentNumber?: number;
    markers?: TripReportMarkerJson[];
    nextMarkerNumber?: number;
    polygons?: TripReportPolygonJson[];
    nextPolygonNumber?: number;
    /** @deprecated Legacy only — migrated in fromResult */
    features?: Feature[];
    /** @deprecated Legacy only — migrated in fromResult */
    legend?: Record<string, Record<string, unknown>>;
    /** Differential undo stack for geometric edits; oldest first. */
    undoStack?: MapBlockUndoChangeJson[];
    /**
     * Max undo entries retained. Owned by the app (e.g. Mobile); persisted so loaded blocks keep
     * the cap they were created with.
     */
    maxUndoStackSize?: number;
};

/**
 * A feature other blocks can link to, found by id. `bounds` is null for a segment or polygon
 * that has no waypoints.
 */
export type TripReportLinkableFeature =
    | { kind: 'segment'; segment: TripReportLineSegment; bounds: Bounds | null }
    | { kind: 'marker'; marker: TripReportMarker; bounds: Bounds }
    | { kind: 'polygon'; polygon: TripReportPolygon; bounds: Bounds | null };

export type ImportMapFileOptions = {
    /**
     * Color for imported lines and points without a RopeGeo color or a recognizable color
     * property.
     */
    newSegmentColor?: TripReportLineColor;
};

/** Why a map-file feature was not added to the block. */
export type MapFileImportSkipReason =
    | 'tooFewPoints'
    | 'unsupportedGeometry'
    | 'duplicateId'
    | 'missingLegend';

export type MapFileImportSkippedFeature = {
    id?: string;
    name?: string;
    reason: MapFileImportSkipReason;
};

export type MapFileImportResult = {
    /** The block with the import applied, or the same block when nothing was added. */
    block: TripReportMapBlock;
    /** Ids of everything this import actually added. */
    imported: { segmentIds: string[]; markerIds: string[]; polygonIds: string[] };
    /** Features that were left out, with the reason. */
    skipped: MapFileImportSkippedFeature[];
};

export type ToEnrichedGeoJsonMapFileOptions = {
    /** Target export format. Polygons become lines when the format cannot represent them. */
    format?: MapFileExportFormat;
    /** Explicit override; `false` always exports polygons as lines. Defaults to true. */
    supportsPolygons?: boolean;
};

type MapBlockFields = {
    segments: TripReportLineSegment[];
    nextSegmentNumber: number;
    markers: TripReportMarker[];
    nextMarkerNumber: number;
    polygons: TripReportPolygon[];
    nextPolygonNumber: number;
    undoStack: readonly MapBlockUndoChange[];
    maxUndoStackSize: number;
};

const SEGMENT_NAME_PATTERN = /^Segment (\d+)$/;
const MARKER_NAME_PATTERN = /^Marker (\d+)$/;
const POLYGON_NAME_PATTERN = /^Polygon (\d+)$/;

function stringProperty(props: GeoJsonProperties, key: string): string | null {
    const value = props?.[key];
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function explicitNameOf(feature: Feature): string | null {
    return stringProperty(feature.properties, STYLE_PROPERTY.name) ?? stringProperty(feature.properties, 'title');
}

/** The legend id a (legacy or enriched) feature is tagged with, or null. */
function legendIdOf(feature: Feature): string | null {
    return stringProperty(feature.properties, LEGEND_ID_PROPERTY);
}

/** The `name` of a plain (stored) legend item, or null when it has none. */
function legacyLegendName(plain: unknown): string | null {
    if (plain == null || typeof plain !== 'object' || Array.isArray(plain)) return null;
    const name = (plain as Record<string, unknown>).name;
    return typeof name === 'string' && name.trim().length > 0 ? name.trim() : null;
}

/** One past the highest "<Prefix> N" name, or past the count when that's higher. */
function nextNumberAfter(names: string[], pattern: RegExp): number {
    const highestNamed = names.reduce((highest, name) => {
        const match = pattern.exec(name);
        return match != null ? Math.max(highest, Number(match[1])) : highest;
    }, 0);
    return Math.max(highestNamed, names.length) + 1;
}

/**
 * A map section of a trip report. Its editable line segments, markers, and polygons are drawn on
 * the map, and recording always appends to the last (active) segment. Imported lines become
 * segments, imported points become markers, and imported polygons become {@link TripReportPolygon}s
 * (outer ring only). Only Point, LineString, and Polygon geometries are supported; anything else
 * is skipped and reported by {@link withMapFileImported}.
 *
 * Everything on the block has a unique id: segment, marker, and polygon ids never repeat, which is
 * how re-importing the same map file is deduplicated.
 *
 * Geometric edits ({@link withNewSegment}, add/remove/move helpers) push differential undo entries
 * capped by {@link maxUndoStackSize}; property updates and recording appends do not.
 * {@link undoChange} pops and applies the latest.
 */
export class TripReportMapBlock extends TripReportBlock {
    readonly blockType = TripReportBlockType.Map;
    /**
     * Max undo entries retained. Set by the app at creation (e.g. Mobile's stack-size constant);
     * geometric {@link withNewSegment | with*} methods use this when pushing.
     */
    readonly maxUndoStackSize: number;
    readonly segments: TripReportLineSegment[];
    /** Number used for the next "Segment N" name. Only ever increases, so names stay unique. */
    readonly nextSegmentNumber: number;
    readonly markers: TripReportMarker[];
    /** Number used for the next "Marker N" name. Only ever increases, so names stay unique. */
    readonly nextMarkerNumber: number;
    readonly polygons: TripReportPolygon[];
    /** Number used for the next "Polygon N" name. Only ever increases, so names stay unique. */
    readonly nextPolygonNumber: number;
    /** Differential undo stack for geometric edits; oldest first. */
    readonly undoStack: readonly MapBlockUndoChange[];

    constructor(
        id: string,
        maxUndoStackSize: number,
        segments: TripReportLineSegment[] = [],
        nextSegmentNumber = 1,
        markers: TripReportMarker[] = [],
        nextMarkerNumber = 1,
        polygons: TripReportPolygon[] = [],
        nextPolygonNumber = 1,
        undoStack: readonly MapBlockUndoChange[] = [],
    ) {
        super(id);
        this.maxUndoStackSize = TripReportMapBlock.assertPositiveInteger(
            maxUndoStackSize,
            'TripReportMapBlock.maxUndoStackSize',
        );
        this.segments = segments;
        this.nextSegmentNumber = nextSegmentNumber;
        this.markers = markers;
        this.nextMarkerNumber = nextMarkerNumber;
        this.polygons = polygons;
        this.nextPolygonNumber = nextPolygonNumber;
        this.undoStack = undoStack;
    }

    static createEmpty(maxUndoStackSize: number): TripReportMapBlock {
        return new TripReportMapBlock(createBlockId(TripReportBlockType.Map), maxUndoStackSize);
    }

    private copy(changes: Partial<MapBlockFields>): TripReportMapBlock {
        return new TripReportMapBlock(
            this.id,
            changes.maxUndoStackSize ?? this.maxUndoStackSize,
            changes.segments ?? this.segments,
            changes.nextSegmentNumber ?? this.nextSegmentNumber,
            changes.markers ?? this.markers,
            changes.nextMarkerNumber ?? this.nextMarkerNumber,
            changes.polygons ?? this.polygons,
            changes.nextPolygonNumber ?? this.nextPolygonNumber,
            changes.undoStack ?? this.undoStack,
        );
    }

    private withUndoPushed(change: MapBlockUndoChange): TripReportMapBlock {
        const next = [...this.undoStack, change];
        const undoStack =
            next.length > this.maxUndoStackSize
                ? next.slice(next.length - this.maxUndoStackSize)
                : next;
        return this.copy({ undoStack });
    }

    get activeSegment(): TripReportLineSegment | null {
        return this.segments.length > 0 ? this.segments[this.segments.length - 1] : null;
    }

    /** Whether a segment, marker, or polygon already uses `id`. */
    hasId(id: string): boolean {
        return (
            this.segments.some((segment) => segment.id === id) ||
            this.markers.some((marker) => marker.id === id) ||
            this.polygons.some((polygon) => polygon.id === id)
        );
    }

    /** Whether a segment, marker, or polygon (the features other blocks can link to) uses `featureId`. */
    hasFeature(featureId: string): boolean {
        return (
            this.segments.some((segment) => segment.id === featureId) ||
            this.markers.some((marker) => marker.id === featureId) ||
            this.polygons.some((polygon) => polygon.id === featureId)
        );
    }

    /** The segment, marker, or polygon with `featureId`, or undefined when there is none. */
    findFeature(featureId: string): TripReportLinkableFeature | undefined {
        const segment = this.segments.find((entry) => entry.id === featureId);
        if (segment != null) return { kind: 'segment', segment, bounds: segment.bounds };
        const marker = this.markers.find((entry) => entry.id === featureId);
        if (marker != null) {
            const [lng, lat] = marker.position;
            return { kind: 'marker', marker, bounds: new Bounds(lat, lat, lng, lng) };
        }
        const polygon = this.polygons.find((entry) => entry.id === featureId);
        if (polygon != null) return { kind: 'polygon', polygon, bounds: polygon.bounds };
        return undefined;
    }

    /** Whether the block has any segment, marker, or polygon to link to. */
    get hasLinkableFeatures(): boolean {
        return this.segments.length > 0 || this.markers.length > 0 || this.polygons.length > 0;
    }

    /**
     * Replaces segments without pushing undo. Used by {@link MapBlockUndoChange.apply}.
     */
    withSegments(segments: readonly TripReportLineSegment[]): TripReportMapBlock {
        return this.copy({ segments: [...segments] });
    }

    /**
     * Replaces markers without pushing undo. Used by {@link MapBlockUndoChange.apply}.
     */
    withMarkers(markers: readonly TripReportMarker[]): TripReportMapBlock {
        return this.copy({ markers: [...markers] });
    }

    /**
     * Replaces polygons without pushing undo. Used by {@link MapBlockUndoChange.apply}.
     */
    withPolygons(polygons: readonly TripReportPolygon[]): TripReportMapBlock {
        return this.copy({ polygons: [...polygons] });
    }

    withNewSegment(color?: TripReportLineColor): TripReportMapBlock {
        const segment = TripReportLineSegment.createEmpty(`Segment ${this.nextSegmentNumber}`, color);
        return this.copy({
            segments: [...this.segments, segment],
            nextSegmentNumber: this.nextSegmentNumber + 1,
        }).withUndoPushed(new AddSegmentUndoChange(segment.id));
    }

    /**
     * Appends to the last segment, creating one first (with `newSegmentColor`) if the block has
     * none. Creating that first segment pushes undo; appending a waypoint does not.
     */
    withWaypointAppendedToActive(
        point: TripReportWaypoint,
        newSegmentColor?: TripReportLineColor,
    ): TripReportMapBlock {
        const block = this.segments.length > 0 ? this : this.withNewSegment(newSegmentColor);
        const active = block.segments[block.segments.length - 1]!;
        return block.withSegmentUpdated(active.id, (segment) => segment.withWaypointAppended(point));
    }

    withSegmentUpdated(
        segmentId: string,
        update: (segment: TripReportLineSegment) => TripReportLineSegment,
    ): TripReportMapBlock {
        return this.copy({
            segments: this.segments.map((segment) => (segment.id === segmentId ? update(segment) : segment)),
        });
    }

    withSegmentRemoved(segmentId: string): TripReportMapBlock {
        const index = this.segments.findIndex((segment) => segment.id === segmentId);
        if (index < 0) return this;
        const segment = this.segments[index]!;
        return this.copy({
            segments: this.segments.filter((entry) => entry.id !== segmentId),
        }).withUndoPushed(new RemoveSegmentUndoChange(segment.toJSON(), index));
    }

    /**
     * Moves a waypoint and pushes undo with its previous position. No-op when the segment or
     * index is missing.
     */
    withSegmentWaypointMoved(
        segmentId: string,
        waypointIndex: number,
        position: TripReportWaypoint,
    ): TripReportMapBlock {
        const segment = this.segments.find((entry) => entry.id === segmentId);
        const previous = segment?.waypoints[waypointIndex];
        if (segment == null || previous == null) return this;
        return this.copy({
            segments: this.segments.map((entry) =>
                entry.id === segmentId ? entry.withWaypointMoved(waypointIndex, position) : entry,
            ),
        }).withUndoPushed(new MoveWaypointUndoChange(segmentId, waypointIndex, previous));
    }

    /**
     * Inserts a waypoint at `index` (append when `index === length`) and pushes undo. No-op when
     * the segment is missing or `index` is outside `[0, length]`.
     */
    withSegmentWaypointInserted(
        segmentId: string,
        index: number,
        position: TripReportWaypoint,
    ): TripReportMapBlock {
        const segment = this.segments.find((entry) => entry.id === segmentId);
        if (segment == null || index < 0 || index > segment.waypoints.length) return this;
        return this.copy({
            segments: this.segments.map((entry) =>
                entry.id === segmentId ? entry.withWaypointInserted(index, position) : entry,
            ),
        }).withUndoPushed(new AddWaypointUndoChange(segmentId, index));
    }

    /**
     * Removes a waypoint and pushes undo with its prior position. No-op when the segment or index
     * is missing.
     */
    withSegmentWaypointRemoved(segmentId: string, waypointIndex: number): TripReportMapBlock {
        const segment = this.segments.find((entry) => entry.id === segmentId);
        const waypoint = segment?.waypoints[waypointIndex];
        if (segment == null || waypoint == null) return this;
        return this.copy({
            segments: this.segments.map((entry) =>
                entry.id === segmentId ? entry.withWaypointRemoved(waypointIndex) : entry,
            ),
        }).withUndoPushed(new RemoveWaypointUndoChange(segmentId, waypointIndex, waypoint));
    }

    /**
     * Splits a segment at `waypointIndex`: the original keeps waypoints before the index; a new
     * segment (inserted immediately after) owns the selected waypoint and everything after it.
     * The new segment also starts with a bridge waypoint 1 m from the split toward the next point
     * (or continuing past the split when it was the last waypoint), so the two segments don't
     * share an endpoint. Throws when `waypointIndex === 0` (would leave the original empty).
     * No-op when the segment is missing or `waypointIndex >= length`.
     */
    withSegmentSplitAt(segmentId: string, waypointIndex: number): TripReportMapBlock {
        const segmentIndex = this.segments.findIndex((entry) => entry.id === segmentId);
        if (segmentIndex < 0) return this;
        const segment = this.segments[segmentIndex]!;
        if (waypointIndex >= segment.waypoints.length) return this;
        if (waypointIndex === 0) {
            throw new Error(
                'TripReportMapBlock.withSegmentSplitAt: cannot split at the first waypoint',
            );
        }
        if (waypointIndex < 0) return this;

        const shared = segment.waypoints.slice(waypointIndex);
        const splitPoint = shared[0]!;
        const nextOnTail = shared[1];
        const previous = segment.waypoints[waypointIndex - 1]!;
        // Prefer the next waypoint on the new segment; if the split was at the end, continue in
        // the travel direction past the split.
        const toward: TripReportWaypoint =
            nextOnTail ??
            ([
                splitPoint[0] + (splitPoint[0] - previous[0]),
                splitPoint[1] + (splitPoint[1] - previous[1]),
            ] as const);
        const bridge = waypointOffsetToward(splitPoint, toward, 1);
        const hasBridgeStart = bridge != null;
        const tailWaypoints = hasBridgeStart ? [bridge, ...shared] : shared;

        const head = segment.withWaypoints(segment.waypoints.slice(0, waypointIndex));
        const tail = segment.createSibling(`Segment ${this.nextSegmentNumber}`, tailWaypoints);
        const segments = [
            ...this.segments.slice(0, segmentIndex),
            head,
            tail,
            ...this.segments.slice(segmentIndex + 1),
        ];
        return this.copy({
            segments,
            nextSegmentNumber: this.nextSegmentNumber + 1,
        }).withUndoPushed(
            new SplitSegmentUndoChange(segmentId, tail.id, waypointIndex, hasBridgeStart),
        );
    }

    /** Adds a "Marker N" at `position`. */
    withNewMarker(
        position: TripReportWaypoint,
        color?: TripReportLineColor,
        style?: TripReportMarkerStyle,
    ): TripReportMapBlock {
        return this.withMarkerAdded(position, color, style).block;
    }

    /** Like {@link withNewMarker}, but also returns the marker so the caller knows its id. */
    withMarkerAdded(
        position: TripReportWaypoint,
        color?: TripReportLineColor,
        style?: TripReportMarkerStyle,
    ): { block: TripReportMapBlock; marker: TripReportMarker } {
        const marker = TripReportMarker.create(`Marker ${this.nextMarkerNumber}`, position, color, style);
        const block = this.copy({
            markers: [...this.markers, marker],
            nextMarkerNumber: this.nextMarkerNumber + 1,
        }).withUndoPushed(new AddMarkerUndoChange(marker.id));
        return { block, marker };
    }

    withMarkerUpdated(
        markerId: string,
        update: (marker: TripReportMarker) => TripReportMarker,
    ): TripReportMapBlock {
        return this.copy({
            markers: this.markers.map((marker) => (marker.id === markerId ? update(marker) : marker)),
        });
    }

    withMarkerRemoved(markerId: string): TripReportMapBlock {
        const index = this.markers.findIndex((marker) => marker.id === markerId);
        if (index < 0) return this;
        const marker = this.markers[index]!;
        return this.copy({
            markers: this.markers.filter((entry) => entry.id !== markerId),
        }).withUndoPushed(new RemoveMarkerUndoChange(marker.toJSON(), index));
    }

    /**
     * Moves a marker and pushes undo with its previous position. No-op when the marker is missing.
     */
    withMarkerMoved(markerId: string, position: TripReportWaypoint): TripReportMapBlock {
        const marker = this.markers.find((entry) => entry.id === markerId);
        if (marker == null) return this;
        return this.copy({
            markers: this.markers.map((entry) =>
                entry.id === markerId ? entry.withPosition(position) : entry,
            ),
        }).withUndoPushed(new MoveMarkerUndoChange(markerId, marker.position));
    }

    /**
     * Adds a "Polygon N" with the given outline. Throws when `waypoints` has fewer than
     * {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} points.
     */
    withNewPolygon(
        waypoints: readonly TripReportWaypoint[],
        color?: TripReportLineColor,
    ): TripReportMapBlock {
        return this.withPolygonAdded(waypoints, color).block;
    }

    /** Like {@link withNewPolygon}, but also returns the polygon so the caller knows its id. */
    withPolygonAdded(
        waypoints: readonly TripReportWaypoint[],
        color?: TripReportLineColor,
    ): { block: TripReportMapBlock; polygon: TripReportPolygon } {
        const polygon = TripReportPolygon.create(`Polygon ${this.nextPolygonNumber}`, waypoints, color);
        const block = this.copy({
            polygons: [...this.polygons, polygon],
            nextPolygonNumber: this.nextPolygonNumber + 1,
        }).withUndoPushed(new AddPolygonUndoChange(polygon.id));
        return { block, polygon };
    }

    /** Applies `update` to the polygon without pushing undo (e.g. name, color, fill). */
    withPolygonUpdated(
        polygonId: string,
        update: (polygon: TripReportPolygon) => TripReportPolygon,
    ): TripReportMapBlock {
        return this.copy({
            polygons: this.polygons.map((polygon) => (polygon.id === polygonId ? update(polygon) : polygon)),
        });
    }

    /** Removes a polygon and pushes undo. No-op when the polygon is missing. */
    withPolygonRemoved(polygonId: string): TripReportMapBlock {
        const index = this.polygons.findIndex((polygon) => polygon.id === polygonId);
        if (index < 0) return this;
        const polygon = this.polygons[index]!;
        return this.copy({
            polygons: this.polygons.filter((entry) => entry.id !== polygonId),
        }).withUndoPushed(new RemovePolygonUndoChange(polygon.toJSON(), index));
    }

    /**
     * Translates every vertex of a polygon and pushes undo with its previous waypoints. No-op when
     * the polygon is missing or the move changes nothing.
     */
    withPolygonMoved(polygonId: string, deltaLng: number, deltaLat: number): TripReportMapBlock {
        const polygon = this.polygons.find((entry) => entry.id === polygonId);
        if (polygon == null) return this;
        const moved = polygon.withMoved(deltaLng, deltaLat);
        if (moved === polygon) return this;
        return this.copy({
            polygons: this.polygons.map((entry) => (entry.id === polygonId ? moved : entry)),
        }).withUndoPushed(new MovePolygonUndoChange(polygonId, polygon.waypoints));
    }

    /**
     * Moves a polygon waypoint and pushes undo with its previous position. No-op when the polygon
     * or index is missing.
     */
    withPolygonWaypointMoved(
        polygonId: string,
        waypointIndex: number,
        position: TripReportWaypoint,
    ): TripReportMapBlock {
        const polygon = this.polygons.find((entry) => entry.id === polygonId);
        const previous = polygon?.waypoints[waypointIndex];
        if (polygon == null || previous == null) return this;
        return this.copy({
            polygons: this.polygons.map((entry) =>
                entry.id === polygonId ? entry.withWaypointMoved(waypointIndex, position) : entry,
            ),
        }).withUndoPushed(new MovePolygonWaypointUndoChange(polygonId, waypointIndex, previous));
    }

    /**
     * Inserts a polygon waypoint at `index` (append when `index === length`) and pushes undo.
     * No-op when the polygon is missing or `index` is outside `[0, length]`.
     */
    withPolygonWaypointInserted(
        polygonId: string,
        index: number,
        position: TripReportWaypoint,
    ): TripReportMapBlock {
        const polygon = this.polygons.find((entry) => entry.id === polygonId);
        if (polygon == null || index < 0 || index > polygon.waypoints.length) return this;
        return this.copy({
            polygons: this.polygons.map((entry) =>
                entry.id === polygonId ? entry.withWaypointInserted(index, position) : entry,
            ),
        }).withUndoPushed(new AddPolygonWaypointUndoChange(polygonId, index));
    }

    /**
     * Removes a polygon waypoint and pushes undo with its prior position. No-op when the polygon
     * or index is missing, or when fewer than {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} would
     * remain.
     */
    withPolygonWaypointRemoved(polygonId: string, waypointIndex: number): TripReportMapBlock {
        const polygon = this.polygons.find((entry) => entry.id === polygonId);
        const waypoint = polygon?.waypoints[waypointIndex];
        if (polygon == null || waypoint == null) return this;
        if (polygon.waypoints.length <= TRIP_REPORT_POLYGON_MIN_WAYPOINTS) return this;
        return this.copy({
            polygons: this.polygons.map((entry) =>
                entry.id === polygonId ? entry.withWaypointRemoved(waypointIndex) : entry,
            ),
        }).withUndoPushed(new RemovePolygonWaypointUndoChange(polygonId, waypointIndex, waypoint));
    }

    /** The entry {@link undoChange} would apply next, or undefined when the stack is empty. */
    get topUndoChange(): MapBlockUndoChange | undefined {
        return this.undoStack[this.undoStack.length - 1];
    }

    /** Replaces the latest undo entry without pushing. No-op when the stack is empty. */
    withTopUndoReplaced(change: MapBlockUndoChange): TripReportMapBlock {
        if (this.undoStack.length === 0) return this;
        return this.copy({ undoStack: [...this.undoStack.slice(0, -1), change] });
    }

    /**
     * Pops the latest undo entry and applies it. Throws when the stack is empty.
     */
    undoChange(): TripReportMapBlock {
        if (this.undoStack.length === 0) {
            throw new Error('TripReportMapBlock.undoChange: undo stack is empty');
        }
        const change = this.undoStack[this.undoStack.length - 1]!;
        const without = this.copy({ undoStack: this.undoStack.slice(0, -1) });
        return change.apply(without);
    }

    /**
     * Merges an enriched map file into this block, skipping anything it already has, and reports
     * what was added and what was skipped:
     * - Each feature's id is its `ropegeo:id` when present (so RopeGeo's own exports keep their
     *   ids), otherwise its legend id. Features whose id is already on the block, or repeated
     *   within the file, are skipped as `duplicateId` (and not recorded for undo).
     * - Lines become segments named after the line (or "Segment N" when unnamed), inserted before
     *   the active segment so a recording in progress keeps its segment.
     * - Points become markers named after the point (or "Marker N" when unnamed).
     * - Polygons become {@link TripReportPolygon}s named after the polygon (or "Polygon N" when
     *   unnamed). Polygons with fewer than three distinct points are skipped as `tooFewPoints`.
     * - Other geometries (or none) are skipped as `unsupportedGeometry`; supported features with
     *   no legend item are skipped as `missingLegend`.
     *
     * When nothing was added, `block` is this block unchanged (no undo entry), even if features
     * were skipped. Multi-polygons are already split into polygons by the enriched file.
     */
    withMapFileImported(
        file: EnrichedGeoJsonMapFile,
        { newSegmentColor }: ImportMapFileOptions = {},
    ): MapFileImportResult {
        const usedIds = new Set<string>([
            ...this.segments.map((segment) => segment.id),
            ...this.markers.map((marker) => marker.id),
            ...this.polygons.map((polygon) => polygon.id),
        ]);
        const importedSegments: TripReportLineSegment[] = [];
        const addedSegmentIds: string[] = [];
        const addedMarkerIds: string[] = [];
        const addedPolygonIds: string[] = [];
        const markers = [...this.markers];
        const polygons = [...this.polygons];
        const skipped: MapFileImportSkippedFeature[] = [];
        let nextSegmentNumber = this.nextSegmentNumber;
        let nextMarkerNumber = this.nextMarkerNumber;
        let nextPolygonNumber = this.nextPolygonNumber;

        for (const feature of file.geoJson.features) {
            const legendId = legendIdOf(feature);
            const legendItem = legendId != null ? file.legend[legendId] : undefined;
            const explicitName = explicitNameOf(feature);
            const featureId = stringProperty(feature.properties, ROPEGEO_PROPERTY.id) ?? legendId;
            const skip = (reason: MapFileImportSkipReason): void => {
                const name = explicitName ?? legendItem?.name;
                skipped.push({
                    ...(featureId != null && { id: featureId }),
                    ...(name != null && { name }),
                    reason,
                });
            };

            const geometry = feature.geometry;
            if (
                geometry == null ||
                (geometry.type !== 'LineString' && geometry.type !== 'Point' && geometry.type !== 'Polygon')
            ) {
                skip('unsupportedGeometry');
                continue;
            }
            if (legendId == null || legendItem == null) {
                skip('missingLegend');
                continue;
            }
            const id = featureId ?? legendId;
            // Already on the block (or earlier in this file): skip — and do not record for undo.
            if (usedIds.has(id)) {
                skip('duplicateId');
                continue;
            }

            if (geometry.type === 'LineString') {
                usedIds.add(id);
                importedSegments.push(
                    TripReportLineSegment.fromMapFileLine(geometry, feature.properties, {
                        id,
                        name: explicitName ?? `Segment ${nextSegmentNumber++}`,
                        defaultColor: newSegmentColor,
                    }),
                );
                addedSegmentIds.push(id);
            } else if (geometry.type === 'Point') {
                usedIds.add(id);
                markers.push(
                    TripReportMarker.fromMapFilePoint(geometry, feature.properties, {
                        id,
                        name: explicitName ?? `Marker ${nextMarkerNumber++}`,
                        defaultColor: newSegmentColor,
                    }),
                );
                addedMarkerIds.push(id);
            } else {
                const polygon = TripReportPolygon.fromMapFilePolygon(geometry, feature.properties, {
                    id,
                    name: explicitName ?? `Polygon ${nextPolygonNumber}`,
                    defaultColor: newSegmentColor,
                });
                if (polygon == null) {
                    skip('tooFewPoints');
                    continue;
                }
                // Only consume a number once the unnamed polygon is actually imported.
                if (explicitName == null) nextPolygonNumber += 1;
                usedIds.add(id);
                polygons.push(polygon);
                addedPolygonIds.push(id);
            }
        }

        const imported = {
            segmentIds: addedSegmentIds,
            markerIds: addedMarkerIds,
            polygonIds: addedPolygonIds,
        };
        if (
            addedSegmentIds.length === 0 &&
            addedMarkerIds.length === 0 &&
            addedPolygonIds.length === 0
        ) {
            return { block: this, imported, skipped };
        }

        const active = this.activeSegment;
        const segments =
            active == null
                ? importedSegments
                : [...this.segments.slice(0, -1), ...importedSegments, active];
        const block = this.copy({
            segments,
            nextSegmentNumber,
            markers,
            nextMarkerNumber,
            polygons,
            nextPolygonNumber,
        }).withUndoPushed(
            new ImportMapFileUndoChange(addedSegmentIds, addedMarkerIds, addedPolygonIds),
        );
        return { block, imported, skipped };
    }

    /**
     * Everything on this block (segments, markers, then polygons) as one enriched map file, ready
     * for {@link exportMapFile}. Every feature carries `ropegeo:id`, so importing the export back
     * into this block adds nothing. Segments without waypoints are left out.
     *
     * Polygons are written as Polygon features. When `options.supportsPolygons` is false, or
     * `options.format` cannot represent polygons (e.g. GPX), each is written as a closed line
     * instead. Polygons are supported when neither option is given.
     */
    toEnrichedGeoJsonMapFile(
        fileName: string,
        options: ToEnrichedGeoJsonMapFileOptions = {},
    ): EnrichedGeoJsonMapFile {
        const { format, supportsPolygons } = options;
        const polygonsAsLines =
            supportsPolygons === false ||
            (format != null && !mapFileExportSupportsPolygons(format));
        const segmentFeatures = this.segments
            .map((segment) => segment.toMapFileFeature())
            .filter((feature): feature is Feature => feature != null);
        const markerFeatures = this.markers.map((marker) => marker.toMapFileFeature());
        const polygonFeatures: Feature[] = polygonsAsLines
            ? this.polygons
                  .map((polygon) => polygon.toLineSegment().toMapFileFeature())
                  .filter((feature): feature is Feature => feature != null)
            : this.polygons.map((polygon) => polygon.toMapFileFeature());
        return new EnrichedGeoJsonMapFile(fileName, {
            type: 'FeatureCollection',
            features: [...segmentFeatures, ...markerFeatures, ...polygonFeatures],
        });
    }

    toJSON(): TripReportMapBlockJson {
        const json: TripReportMapBlockJson = {
            blockType: this.blockType,
            id: this.id,
            segments: this.segments.map((segment) => segment.toJSON()),
            nextSegmentNumber: this.nextSegmentNumber,
            nextMarkerNumber: this.nextMarkerNumber,
            nextPolygonNumber: this.nextPolygonNumber,
            maxUndoStackSize: this.maxUndoStackSize,
        };
        if (this.markers.length > 0) json.markers = this.markers.map((marker) => marker.toJSON());
        if (this.polygons.length > 0) json.polygons = this.polygons.map((polygon) => polygon.toJSON());
        if (this.undoStack.length > 0) {
            json.undoStack = this.undoStack.map((change) => change.toJSON());
        }
        return json;
    }

    /**
     * Validates a stored map block. Without a saved counter, names continue after the highest
     * "Segment N" / "Marker N" / "Polygon N" name (or the count).
     *
     * Blocks saved before polygons were first-class stored them as GeoJSON `features` plus a
     * `legend`; those are migrated when `polygons` is absent: Points become markers, Polygons
     * (and each part of a MultiPolygon) become polygons, and everything else is dropped. Features
     * whose legend item is missing are dropped, as are polygons with fewer than three points.
     */
    static fromResult(result: unknown): TripReportMapBlock {
        const r = TripReportBlock.assertBlockType(result, TripReportBlockType.Map, 'TripReportMapBlock');
        const id = TripReportBlock.assertNonEmptyString(r.id, 'TripReportMapBlock.id');
        const segments = TripReportMapBlock.parseOptionalArray(r.segments, 'TripReportMapBlock.segments').map(
            (segment) => TripReportLineSegment.fromJSON(segment as TripReportLineSegmentJson),
        );
        const nextSegmentNumber =
            r.nextSegmentNumber === undefined
                ? nextNumberAfter(
                      segments.map((segment) => segment.name),
                      SEGMENT_NAME_PATTERN,
                  )
                : TripReportMapBlock.assertPositiveInteger(r.nextSegmentNumber, 'TripReportMapBlock.nextSegmentNumber');
        const markers = TripReportMapBlock.parseOptionalArray(r.markers, 'TripReportMapBlock.markers').map(
            (marker) => TripReportMarker.fromJSON(marker as TripReportMarkerJson),
        );

        let polygons: TripReportPolygon[];
        if (Array.isArray(r.polygons)) {
            polygons = r.polygons.map((polygon) =>
                TripReportPolygon.fromJSON(polygon as TripReportPolygonJson),
            );
        } else {
            polygons = TripReportMapBlock.migrateLegacyFeatures(r.features, r.legend, markers);
        }

        const nextMarkerNumber =
            r.nextMarkerNumber === undefined
                ? nextNumberAfter(
                      markers.map((marker) => marker.name),
                      MARKER_NAME_PATTERN,
                  )
                : TripReportMapBlock.assertPositiveInteger(r.nextMarkerNumber, 'TripReportMapBlock.nextMarkerNumber');
        const nextPolygonNumber =
            r.nextPolygonNumber === undefined
                ? nextNumberAfter(
                      polygons.map((polygon) => polygon.name),
                      POLYGON_NAME_PATTERN,
                  )
                : TripReportMapBlock.assertPositiveInteger(r.nextPolygonNumber, 'TripReportMapBlock.nextPolygonNumber');
        const undoStack = TripReportMapBlock.parseOptionalArray(
            r.undoStack,
            'TripReportMapBlock.undoStack',
        ).map((entry) => MapBlockUndoChange.fromResult(entry));
        // Legacy saves omit the cap; treat as uncapped until the app recreates the block.
        const maxUndoStackSize =
            r.maxUndoStackSize === undefined
                ? Number.MAX_SAFE_INTEGER
                : TripReportMapBlock.assertPositiveInteger(
                      r.maxUndoStackSize,
                      'TripReportMapBlock.maxUndoStackSize',
                  );
        return new TripReportMapBlock(
            id,
            maxUndoStackSize,
            segments,
            nextSegmentNumber,
            markers,
            nextMarkerNumber,
            polygons,
            nextPolygonNumber,
            undoStack,
        );
    }

    /**
     * Migrates legacy stored `features` + `legend` into polygons. Points are appended to `markers`
     * (mutated in place). Features with no legend id, no matching legend item, or any other
     * geometry are dropped.
     */
    private static migrateLegacyFeatures(
        rawFeatures: unknown,
        rawLegend: unknown,
        markers: TripReportMarker[],
    ): TripReportPolygon[] {
        const legend = TripReportMapBlock.parseOptionalRecord(rawLegend, 'TripReportMapBlock.legend');
        const features = TripReportMapBlock.parseOptionalArray(
            rawFeatures,
            'TripReportMapBlock.features',
        ) as Feature[];
        const usedIds = new Set<string>(markers.map((marker) => marker.id));
        const polygons: TripReportPolygon[] = [];
        let nextPolygonNumber = 1;

        for (const feature of features) {
            if (feature == null || typeof feature !== 'object') continue;
            const legendId = legendIdOf(feature);
            if (legendId == null || !(legendId in legend)) continue;
            const name = legacyLegendName(legend[legendId]);
            const geometry = feature.geometry;

            if (geometry?.type === 'Point') {
                if (usedIds.has(legendId)) continue;
                usedIds.add(legendId);
                markers.push(
                    TripReportMarker.fromMapFilePoint(geometry as Point, feature.properties, {
                        id: legendId,
                        name: name ?? explicitNameOf(feature) ?? `Marker ${markers.length + 1}`,
                    }),
                );
            } else if (geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon') {
                const rings: Polygon[] =
                    geometry.type === 'Polygon'
                        ? [geometry]
                        : geometry.coordinates.map((coordinates) => ({
                              type: 'Polygon' as const,
                              coordinates,
                          }));
                rings.forEach((ring, part) => {
                    // The first part keeps the legend id; extra MultiPolygon parts get suffixes.
                    let polygonId = part === 0 ? legendId : `${legendId}-${part + 1}`;
                    for (let n = part + 2; usedIds.has(polygonId); n += 1) {
                        polygonId = `${legendId}-${n}`;
                    }
                    const base = name ?? explicitNameOf(feature);
                    const polygon = TripReportPolygon.fromMapFilePolygon(ring, feature.properties, {
                        id: polygonId,
                        name: base ?? `Polygon ${nextPolygonNumber}`,
                    });
                    if (polygon == null) return;
                    if (base == null) nextPolygonNumber += 1;
                    usedIds.add(polygonId);
                    polygons.push(polygon);
                });
            }
        }
        return polygons;
    }

    private static parseOptionalArray(value: unknown, context: string): unknown[] {
        if (value === undefined || value === null) return [];
        if (!Array.isArray(value)) {
            throw new Error(`${context} must be an array, got: ${typeof value}`);
        }
        return value;
    }

    private static parseOptionalRecord(value: unknown, context: string): Record<string, unknown> {
        if (value === undefined || value === null) return {};
        if (typeof value !== 'object' || Array.isArray(value)) {
            throw new Error(`${context} must be an object, got: ${Array.isArray(value) ? 'array' : typeof value}`);
        }
        return value as Record<string, unknown>;
    }

    private static assertPositiveInteger(value: unknown, context: string): number {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
            throw new Error(`${context} must be a positive integer, got: ${JSON.stringify(value)}`);
        }
        return value;
    }
}

registerTripReportBlockParser(TripReportBlockType.Map, (res) => TripReportMapBlock.fromResult(res));
