import { describe, it, expect } from '@jest/globals';
import {
    TripReportLineSegment,
    TripReportPolygon,
    type TripReportWaypoint,
} from '../../../../../../src/models';

const TRIANGLE: TripReportWaypoint[] = [
    [0, 0],
    [1, 0],
    [1, 1],
];
const SQUARE: TripReportWaypoint[] = [
    [0, 0],
    [0.01, 0],
    [0.01, 0.01],
    [0, 0.01],
];
/** Edges (0,0)-(1,1) and (1,0)-(0,1) cross. */
const BOWTIE: TripReportWaypoint[] = [
    [0, 0],
    [1, 1],
    [1, 0],
    [0, 1],
];

describe('TripReportPolygon', () => {
    describe('JSON', () => {
        it('round-trips and omits hiddenToggle, area, and isSelfIntersecting', () => {
            const polygon = new TripReportPolygon('p1', 'Pool', SQUARE)
                .withColor('red')
                .withFill('striped')
                .withBorderStyle('dotted');
            const json = polygon.toJSON();
            expect(json).toEqual({
                id: 'p1',
                name: 'Pool',
                waypoints: SQUARE,
                color: 'red',
                fill: 'striped',
                borderStyle: 'dotted',
            });
            expect(json).not.toHaveProperty('hiddenToggle');
            expect(json).not.toHaveProperty('area');
            expect(json).not.toHaveProperty('isSelfIntersecting');

            const restored = TripReportPolygon.fromJSON(JSON.parse(JSON.stringify(json)));
            expect(restored).toEqual(polygon);
            expect(restored.toJSON()).toEqual(json);
        });

        it('omits default appearance', () => {
            const json = new TripReportPolygon('p1', 'Pool', TRIANGLE).toJSON();
            expect(json).toEqual({ id: 'p1', name: 'Pool', waypoints: TRIANGLE });
        });

        it('resets hiddenToggle to false when loaded', () => {
            const hidden = new TripReportPolygon('p1', 'Pool', TRIANGLE).withHiddenToggle(true);
            expect(hidden.hiddenToggle).toBe(true);
            const restored = TripReportPolygon.fromJSON(JSON.parse(JSON.stringify(hidden.toJSON())));
            expect(restored.hiddenToggle).toBe(false);
        });

        it('recomputes area and self-intersection when loaded', () => {
            const restored = TripReportPolygon.fromJSON(
                JSON.parse(JSON.stringify(new TripReportPolygon('p1', 'Bow', BOWTIE).toJSON())),
            );
            expect(restored.isSelfIntersecting).toBe(true);
            expect(restored.area).toBeNull();
        });

        it('falls back to defaults for unknown appearance values and rejects too few waypoints', () => {
            const polygon = TripReportPolygon.fromJSON({
                id: 'p1',
                name: 'Pool',
                waypoints: TRIANGLE,
                fill: 'sparkly',
                borderStyle: 'wavy',
            } as never);
            expect(polygon).toMatchObject({ fill: 'translucent', borderStyle: 'solid', color: 'black' });
            expect(() =>
                TripReportPolygon.fromJSON({ id: 'p1', name: 'Pool', waypoints: [[0, 0], [1, 1]] }),
            ).toThrow('at least 3 waypoints');
        });
    });

    describe('withWaypointRemoved', () => {
        it('removes a waypoint when more than three remain', () => {
            const polygon = new TripReportPolygon('p1', 'Pool', SQUARE);
            const removed = polygon.withWaypointRemoved(1);
            expect(removed.waypoints).toEqual([SQUARE[0], SQUARE[2], SQUARE[3]]);
        });

        it('no-ops at three waypoints', () => {
            const polygon = new TripReportPolygon('p1', 'Pool', TRIANGLE);
            expect(polygon.withWaypointRemoved(0)).toBe(polygon);
            expect(polygon.withWaypointRemoved(2)).toBe(polygon);
        });

        it('no-ops for an out-of-range index', () => {
            const polygon = new TripReportPolygon('p1', 'Pool', SQUARE);
            expect(polygon.withWaypointRemoved(-1)).toBe(polygon);
            expect(polygon.withWaypointRemoved(4)).toBe(polygon);
        });
    });

    describe('geometry', () => {
        it('flags a self-intersecting bowtie and leaves area null', () => {
            const polygon = new TripReportPolygon('p1', 'Bow', BOWTIE);
            expect(polygon.isSelfIntersecting).toBe(true);
            expect(polygon.area).toBeNull();
        });

        it('gives a simple square near the equator a positive finite area', () => {
            const polygon = new TripReportPolygon('p1', 'Square', SQUARE);
            expect(polygon.isSelfIntersecting).toBe(false);
            expect(polygon.area).not.toBeNull();
            const squareMeters = polygon.area!.value;
            expect(Number.isFinite(squareMeters)).toBe(true);
            expect(squareMeters).toBeGreaterThan(0);
            // 0.01° ≈ 1113 m on each side → roughly 1.24 km².
            expect(squareMeters).toBeCloseTo(1113.2 * 1113.2, -4);
        });

        it('updates the flags when a vertex is moved into a crossing', () => {
            const polygon = new TripReportPolygon('p1', 'Square', SQUARE);
            const crossed = polygon.withWaypointMoved(2, [0, 0.01]).withWaypointMoved(3, [0.01, 0.01]);
            expect(crossed.isSelfIntersecting).toBe(true);
            expect(crossed.area).toBeNull();
        });

        it('computes bounds from the waypoints', () => {
            const polygon = new TripReportPolygon('p1', 'Pool', TRIANGLE);
            expect(polygon.bounds).toMatchObject({ north: 1, south: 0, east: 1, west: 0 });
        });
    });

    describe('fromMapFilePolygon', () => {
        const options = { id: 'p1', name: 'Pool' };

        it('returns null for fewer than three points', () => {
            expect(
                TripReportPolygon.fromMapFilePolygon(
                    { type: 'Polygon', coordinates: [[[0, 0], [1, 1]]] },
                    {},
                    options,
                ),
            ).toBeNull();
            // A closed two-point ring is still only two distinct points.
            expect(
                TripReportPolygon.fromMapFilePolygon(
                    { type: 'Polygon', coordinates: [[[0, 0], [1, 1], [0, 0]]] },
                    {},
                    options,
                ),
            ).toBeNull();
            expect(
                TripReportPolygon.fromMapFilePolygon({ type: 'Polygon', coordinates: [] }, {}, options),
            ).toBeNull();
        });

        it('strips the closing point of a valid ring', () => {
            const polygon = TripReportPolygon.fromMapFilePolygon(
                { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
                {},
                options,
            );
            expect(polygon).not.toBeNull();
            expect(polygon!.waypoints).toEqual(TRIANGLE);
            expect(polygon).toMatchObject({ id: 'p1', name: 'Pool' });
        });
    });

    describe('toLineSegment', () => {
        it('closes the ring and copies name, color, and border style', () => {
            const polygon = new TripReportPolygon('p1', 'Pool', SQUARE)
                .withColor('blue')
                .withBorderStyle('dashed');
            const segment = polygon.toLineSegment();
            expect(segment).toBeInstanceOf(TripReportLineSegment);
            expect(segment).toMatchObject({
                id: 'p1',
                name: 'Pool',
                color: 'blue',
                style: 'dashed',
            });
            expect(segment.waypoints).toEqual([...SQUARE, SQUARE[0]]);
        });
    });

    describe('toMapFileFeature', () => {
        it('writes a closed outer ring', () => {
            const feature = new TripReportPolygon('p1', 'Pool', TRIANGLE).toMapFileFeature();
            expect(feature.geometry).toEqual({
                type: 'Polygon',
                coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]],
            });
            expect(feature.properties).toMatchObject({ name: 'Pool', 'ropegeo:id': 'p1' });
        });
    });
});
