import type { Feature, GeoJsonProperties, Polygon, Position } from 'geojson';
import { AreaMeasurement, SQUARE_METERS } from '../../../../measurements/areaMeasurement';
import { ROPEGEO_PROPERTY, STYLE_PROPERTY } from '../../../../mapFile/util/properties';
import { Bounds } from '../../../../minimap/bounds';
import {
    importedTripReportColors,
    parseTripReportColor,
    toTripReportHexColor,
    tripReportColorHex,
    type TripReportColor,
    type TripReportHexColor,
} from './lineSegmentAppearance';
import {
    DEFAULT_TRIP_REPORT_LINE_COLOR,
    DEFAULT_TRIP_REPORT_LINE_STYLE,
    DEFAULT_TRIP_REPORT_LINE_THICKNESS,
    TRIP_REPORT_LINE_STYLES,
    TripReportLineSegment,
    roundWaypoint,
    type TripReportLineColor,
    type TripReportLineStyle,
    type TripReportWaypoint,
} from './tripReportLineSegment';

export const TRIP_REPORT_POLYGON_FILLS = ['none', 'translucent', 'solid', 'striped'] as const;
export type TripReportPolygonFill = (typeof TRIP_REPORT_POLYGON_FILLS)[number];
export const DEFAULT_TRIP_REPORT_POLYGON_FILL: TripReportPolygonFill = 'translucent';

export const DEFAULT_TRIP_REPORT_POLYGON_BORDER_STYLE: TripReportLineStyle =
    DEFAULT_TRIP_REPORT_LINE_STYLE;

/** Transient UI visibility; never persisted. */
export const DEFAULT_TRIP_REPORT_POLYGON_HIDDEN_TOGGLE = false;

/** Minimum vertices for a valid polygon ring. */
export const TRIP_REPORT_POLYGON_MIN_WAYPOINTS = 3;

/** Meters per degree of latitude (WGS84 approximation). */
const METERS_PER_DEG_LAT = 111_320;

let nextPolygonId = 0;

function createPolygonId(): string {
    nextPolygonId += 1;
    return `polygon-${Date.now()}-${nextPolygonId}`;
}

function parseOption<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
    return options.includes(value as T) ? (value as T) : fallback;
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

/** Smallest box containing every waypoint, or null when there are none. */
function boundsOfWaypoints(waypoints: readonly TripReportWaypoint[]): Bounds | null {
    if (waypoints.length === 0) return null;
    const [firstLng, firstLat] = waypoints[0]!;
    const bounds = new Bounds(firstLat, firstLat, firstLng, firstLng);
    for (const [lng, lat] of waypoints) bounds.update(lng, lat);
    return bounds;
}

/**
 * Drops a trailing point that duplicates the first (GeoJSON closed rings) and rounds each vertex.
 * Returns null when fewer than {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} remain.
 */
export function normalizePolygonWaypoints(
    positions: readonly Position[],
): TripReportWaypoint[] | null {
    const finite = positions.filter(
        (position) => Number.isFinite(position[0]) && Number.isFinite(position[1]),
    );
    if (finite.length === 0) return null;
    let waypoints = finite.map((position) => roundWaypoint([position[0]!, position[1]!]));
    if (waypoints.length >= 2) {
        const first = waypoints[0]!;
        const last = waypoints[waypoints.length - 1]!;
        if (first[0] === last[0] && first[1] === last[1]) {
            waypoints = waypoints.slice(0, -1);
        }
    }
    // Deduplicate consecutive identical points after rounding.
    const deduped: TripReportWaypoint[] = [];
    for (const point of waypoints) {
        const prev = deduped[deduped.length - 1];
        if (prev != null && prev[0] === point[0] && prev[1] === point[1]) continue;
        deduped.push(point);
    }
    if (deduped.length >= 2) {
        const first = deduped[0]!;
        const last = deduped[deduped.length - 1]!;
        if (first[0] === last[0] && first[1] === last[1]) {
            deduped.pop();
        }
    }
    return deduped.length >= TRIP_REPORT_POLYGON_MIN_WAYPOINTS ? deduped : null;
}

type Point2 = readonly [x: number, y: number];

/** True when segments AB and CD properly intersect (shared endpoints do not count). */
function segmentsIntersect(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
    const orient = (p: Point2, q: Point2, r: Point2): number =>
        (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);
    if (o1 === 0 || o2 === 0 || o3 === 0 || o4 === 0) {
        // Collinear touches / overlaps: treat as intersecting only when interiors overlap.
        return false;
    }
    return o1 > 0 !== o2 > 0 && o3 > 0 !== o4 > 0;
}

/**
 * True when any non-adjacent edges of the closed ring cross. Adjacent edges and the first/last
 * pair that share a vertex are ignored.
 */
export function polygonIsSelfIntersecting(waypoints: readonly TripReportWaypoint[]): boolean {
    const n = waypoints.length;
    if (n < TRIP_REPORT_POLYGON_MIN_WAYPOINTS) return false;
    const edge = (i: number): readonly [Point2, Point2] => {
        const a = waypoints[i]! as Point2;
        const b = waypoints[(i + 1) % n]! as Point2;
        return [a, b];
    };
    for (let i = 0; i < n; i += 1) {
        const [a, b] = edge(i);
        for (let j = i + 1; j < n; j += 1) {
            // Skip adjacent edges (consecutive, and first/last which share a vertex).
            if (j === i + 1) continue;
            if (i === 0 && j === n - 1) continue;
            const [c, d] = edge(j);
            if (segmentsIntersect(a, b, c, d)) return true;
        }
    }
    return false;
}

/**
 * Projected shoelace area in square meters on a local equirectangular plane centered at the ring
 * centroid. Returns null when self-intersecting or when there are fewer than 3 points.
 */
export function polygonAreaSquareMeters(
    waypoints: readonly TripReportWaypoint[],
    isSelfIntersecting: boolean,
): number | null {
    if (isSelfIntersecting || waypoints.length < TRIP_REPORT_POLYGON_MIN_WAYPOINTS) return null;
    let sumLng = 0;
    let sumLat = 0;
    for (const [lng, lat] of waypoints) {
        sumLng += lng;
        sumLat += lat;
    }
    const originLng = sumLng / waypoints.length;
    const originLat = sumLat / waypoints.length;
    const metersPerDegLng = METERS_PER_DEG_LAT * Math.cos((originLat * Math.PI) / 180);
    const projected: Point2[] = waypoints.map(([lng, lat]) => [
        (lng - originLng) * metersPerDegLng,
        (lat - originLat) * METERS_PER_DEG_LAT,
    ]);
    let sum = 0;
    for (let i = 0; i < projected.length; i += 1) {
        const [x1, y1] = projected[i]!;
        const [x2, y2] = projected[(i + 1) % projected.length]!;
        sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) / 2;
}

export type FromMapFilePolygonOptions = {
    id: string;
    name: string;
    /** Color when the polygon has no RopeGeo color and no hex stroke/fill. */
    defaultColor?: TripReportLineColor;
};

export type TripReportPolygonJson = {
    id: string;
    name: string;
    waypoints: [number, number][];
    color?: TripReportColor;
    originalColor?: TripReportHexColor;
    fill?: TripReportPolygonFill;
    borderStyle?: TripReportLineStyle;
};

/**
 * A closed ring of waypoints drawn as a filled polygon. Waypoints are stored without duplicating
 * the first point as the last. A polygon always has at least three waypoints.
 */
export class TripReportPolygon {
    readonly id: string;
    readonly name: string;
    readonly waypoints: TripReportWaypoint[];
    /** The color drawn on the map (border and fill base). */
    readonly color: TripReportColor;
    /** The color the polygon had in the map file it was imported from, or null if it had none. */
    readonly originalColor: TripReportHexColor | null;
    readonly fill: TripReportPolygonFill;
    readonly borderStyle: TripReportLineStyle;
    /**
     * When true, the polygon is hidden on the map (invisible when not selected). Runtime-only —
     * not part of the JSON.
     */
    readonly hiddenToggle: boolean;
    /**
     * Smallest box containing every waypoint. Computed from {@link waypoints}; not part of the JSON.
     */
    readonly bounds: Bounds | null;
    /** True when non-adjacent edges cross. Computed; not part of the JSON. */
    readonly isSelfIntersecting: boolean;
    /**
     * Projected planar area in square meters, or null when self-intersecting. Computed; not part of
     * the JSON.
     */
    readonly area: AreaMeasurement | null;

    constructor(
        id: string,
        name: string,
        waypoints: TripReportWaypoint[],
        color: TripReportColor = DEFAULT_TRIP_REPORT_LINE_COLOR,
        fill: TripReportPolygonFill = DEFAULT_TRIP_REPORT_POLYGON_FILL,
        borderStyle: TripReportLineStyle = DEFAULT_TRIP_REPORT_POLYGON_BORDER_STYLE,
        originalColor: TripReportHexColor | null = null,
        hiddenToggle: boolean = DEFAULT_TRIP_REPORT_POLYGON_HIDDEN_TOGGLE,
    ) {
        this.id = id;
        this.name = name;
        this.waypoints = waypoints;
        this.color = color;
        this.originalColor = originalColor;
        this.fill = fill;
        this.borderStyle = borderStyle;
        this.hiddenToggle = hiddenToggle;
        this.bounds = boundsOfWaypoints(waypoints);
        this.isSelfIntersecting = polygonIsSelfIntersecting(waypoints);
        const squareMeters = polygonAreaSquareMeters(waypoints, this.isSelfIntersecting);
        this.area =
            squareMeters == null ? null : new AreaMeasurement(squareMeters, SQUARE_METERS);
    }

    /**
     * Creates a polygon with at least three waypoints. Throws when `waypoints` has fewer than
     * {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} after rounding.
     */
    static create(
        name: string,
        waypoints: readonly TripReportWaypoint[],
        color: TripReportLineColor = DEFAULT_TRIP_REPORT_LINE_COLOR,
    ): TripReportPolygon {
        const rounded = waypoints.map(roundWaypoint);
        if (rounded.length < TRIP_REPORT_POLYGON_MIN_WAYPOINTS) {
            throw new Error(
                `TripReportPolygon requires at least ${TRIP_REPORT_POLYGON_MIN_WAYPOINTS} waypoints`,
            );
        }
        return new TripReportPolygon(createPolygonId(), name, rounded, color);
    }

    private copy(
        changes: Partial<
            Pick<
                TripReportPolygon,
                'name' | 'waypoints' | 'color' | 'fill' | 'borderStyle' | 'hiddenToggle'
            >
        >,
    ): TripReportPolygon {
        return new TripReportPolygon(
            this.id,
            changes.name ?? this.name,
            changes.waypoints ?? this.waypoints,
            changes.color ?? this.color,
            changes.fill ?? this.fill,
            changes.borderStyle ?? this.borderStyle,
            this.originalColor,
            changes.hiddenToggle ?? this.hiddenToggle,
        );
    }

    /** Inserts so the new point gets number `index + 1`; out-of-range indexes are clamped. */
    withWaypointInserted(index: number, point: TripReportWaypoint): TripReportPolygon {
        const at = Math.max(0, Math.min(index, this.waypoints.length));
        const waypoints = [...this.waypoints];
        waypoints.splice(at, 0, roundWaypoint(point));
        return this.copy({ waypoints });
    }

    withWaypointMoved(index: number, point: TripReportWaypoint): TripReportPolygon {
        if (index < 0 || index >= this.waypoints.length) return this;
        const waypoints = [...this.waypoints];
        waypoints[index] = roundWaypoint(point);
        return this.copy({ waypoints });
    }

    /**
     * Removes the waypoint at `index`. No-ops when out of range or when removal would leave fewer
     * than {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} waypoints.
     */
    withWaypointRemoved(index: number): TripReportPolygon {
        if (index < 0 || index >= this.waypoints.length) return this;
        if (this.waypoints.length <= TRIP_REPORT_POLYGON_MIN_WAYPOINTS) return this;
        return this.copy({ waypoints: this.waypoints.filter((_, i) => i !== index) });
    }

    /**
     * Replaces the waypoint list (each rounded). No-ops when the list would have fewer than
     * {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} waypoints.
     */
    withWaypoints(waypoints: readonly TripReportWaypoint[]): TripReportPolygon {
        if (waypoints.length < TRIP_REPORT_POLYGON_MIN_WAYPOINTS) return this;
        return this.copy({ waypoints: waypoints.map(roundWaypoint) });
    }

    /** Translates every vertex by the same Δlng/Δlat (degrees). */
    withMoved(deltaLng: number, deltaLat: number): TripReportPolygon {
        if (!(Number.isFinite(deltaLng) && Number.isFinite(deltaLat))) return this;
        if (deltaLng === 0 && deltaLat === 0) return this;
        return this.copy({
            waypoints: this.waypoints.map(([lng, lat]) =>
                roundWaypoint([lng + deltaLng, lat + deltaLat]),
            ),
        });
    }

    /** Blank or whitespace-only names are ignored. */
    withName(name: string): TripReportPolygon {
        const trimmed = name.trim();
        return trimmed.length === 0 ? this : this.copy({ name: trimmed });
    }

    withColor(color: TripReportColor): TripReportPolygon {
        return this.copy({ color });
    }

    withFill(fill: TripReportPolygonFill): TripReportPolygon {
        return this.copy({ fill });
    }

    withBorderStyle(borderStyle: TripReportLineStyle): TripReportPolygon {
        return this.copy({ borderStyle });
    }

    withHiddenToggle(hiddenToggle: boolean): TripReportPolygon {
        return this.copy({ hiddenToggle });
    }

    /**
     * This polygon as a map-file Polygon feature. The outer ring is closed (first point repeated
     * as last). Holes are not supported.
     */
    toMapFileFeature(): Feature<Polygon> {
        const ring = this.waypoints.map(([lng, lat]) => [lng, lat]);
        const first = ring[0]!;
        ring.push([first[0], first[1]]);
        const hex = tripReportColorHex(this.color);
        return {
            type: 'Feature',
            properties: {
                [STYLE_PROPERTY.name]: this.name,
                [STYLE_PROPERTY.stroke]: hex,
                [STYLE_PROPERTY.fill]: hex,
                [ROPEGEO_PROPERTY.id]: this.id,
                [ROPEGEO_PROPERTY.color]: this.color,
                ...(this.originalColor != null && {
                    [ROPEGEO_PROPERTY.originalColor]: this.originalColor,
                }),
                [ROPEGEO_PROPERTY.fill]: this.fill,
                [ROPEGEO_PROPERTY.borderStyle]: this.borderStyle,
            },
            geometry: {
                type: 'Polygon',
                coordinates: [ring],
            },
        };
    }

    /**
     * A line segment with this polygon's waypoints, name, color, originalColor, and borderStyle as
     * the line style. Used when exporting to formats that do not support polygons (e.g. GPX).
     */
    toLineSegment(): TripReportLineSegment {
        // Close the ring so the exported track returns to the start.
        const closed =
            this.waypoints.length > 0
                ? [...this.waypoints, this.waypoints[0]!]
                : this.waypoints;
        return new TripReportLineSegment(
            this.id,
            this.name,
            closed.map(roundWaypoint),
            this.color,
            this.borderStyle,
            DEFAULT_TRIP_REPORT_LINE_THICKNESS,
            this.originalColor,
        );
    }

    /**
     * A polygon from an imported Polygon geometry (outer ring only). Returns null when the outer
     * ring has fewer than {@link TRIP_REPORT_POLYGON_MIN_WAYPOINTS} vertices after normalization.
     */
    static fromMapFilePolygon(
        polygon: Polygon,
        properties: GeoJsonProperties,
        { id, name, defaultColor = DEFAULT_TRIP_REPORT_LINE_COLOR }: FromMapFilePolygonOptions,
    ): TripReportPolygon | null {
        const outer = polygon.coordinates[0];
        if (outer == null) return null;
        const waypoints = normalizePolygonWaypoints(outer);
        if (waypoints == null) return null;
        const props = properties ?? {};
        const { color, originalColor } = importedTripReportColors(
            props,
            [STYLE_PROPERTY.stroke, STYLE_PROPERTY.fill],
            defaultColor,
        );
        return new TripReportPolygon(
            id,
            name,
            waypoints,
            color,
            parseOption(TRIP_REPORT_POLYGON_FILLS, props[ROPEGEO_PROPERTY.fill], DEFAULT_TRIP_REPORT_POLYGON_FILL),
            parseOption(
                TRIP_REPORT_LINE_STYLES,
                props[ROPEGEO_PROPERTY.borderStyle] ?? props[ROPEGEO_PROPERTY.style],
                DEFAULT_TRIP_REPORT_POLYGON_BORDER_STYLE,
            ),
            originalColor,
        );
    }

    /** Appearance values are written only when they differ from the defaults. `hiddenToggle` is never written. */
    toJSON(): TripReportPolygonJson {
        const json: TripReportPolygonJson = {
            id: this.id,
            name: this.name,
            waypoints: this.waypoints.map(([lng, lat]) => [lng, lat]),
        };
        if (this.color !== DEFAULT_TRIP_REPORT_LINE_COLOR) json.color = this.color;
        if (this.originalColor != null) json.originalColor = this.originalColor;
        if (this.fill !== DEFAULT_TRIP_REPORT_POLYGON_FILL) json.fill = this.fill;
        if (this.borderStyle !== DEFAULT_TRIP_REPORT_POLYGON_BORDER_STYLE) {
            json.borderStyle = this.borderStyle;
        }
        return json;
    }

    /**
     * Missing or unknown appearance values fall back to the defaults. `hiddenToggle` is always
     * restored as false (not persisted).
     */
    static fromJSON(json: TripReportPolygonJson): TripReportPolygon {
        const waypoints = (json.waypoints ?? []).map(([lng, lat]) => roundWaypoint([lng, lat]));
        if (waypoints.length < TRIP_REPORT_POLYGON_MIN_WAYPOINTS) {
            throw new Error(
                `TripReportPolygon JSON requires at least ${TRIP_REPORT_POLYGON_MIN_WAYPOINTS} waypoints`,
            );
        }
        return new TripReportPolygon(
            json.id,
            json.name,
            waypoints,
            parseTripReportColor(json.color) ?? DEFAULT_TRIP_REPORT_LINE_COLOR,
            parseOption(TRIP_REPORT_POLYGON_FILLS, json.fill, DEFAULT_TRIP_REPORT_POLYGON_FILL),
            parseOption(
                TRIP_REPORT_LINE_STYLES,
                json.borderStyle,
                DEFAULT_TRIP_REPORT_POLYGON_BORDER_STYLE,
            ),
            toTripReportHexColor(json.originalColor),
            DEFAULT_TRIP_REPORT_POLYGON_HIDDEN_TOGGLE,
        );
    }
}
