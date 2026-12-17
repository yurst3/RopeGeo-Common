import { describe, it, expect } from '@jest/globals';
import type { FeatureCollection } from 'geojson';
import {
    EnrichedGeoJsonMapFile,
    exportMapFile,
    LEGEND_ID_PROPERTY,
    MapFile,
    type MapFileExportFormat,
} from '../../../../../src/models';
import {
    PointLegendItem,
    PolygonLegendItem,
    Bounds,
    TripReportMapBlock,
    TripReportMarker,
    TripReportMarkerStyle,
    TripReportPolygon,
} from '../../../../../src/models';

const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
<Placemark>
  <name>Approach</name>
  <Style><LineStyle><color>ff0000ff</color><width>6</width></LineStyle></Style>
  <ExtendedData><Data name="ropegeo:style"><value>dashed</value></Data></ExtendedData>
  <LineString><coordinates>-109.5,38.5 -109.4,38.6,1500</coordinates></LineString>
</Placemark>
<Placemark>
  <LineString><coordinates>-109.3,38.5 -109.2,38.6</coordinates></LineString>
</Placemark>
<Placemark>
  <name>Rappel 1</name>
  <Point><coordinates>-109.45,38.55</coordinates></Point>
</Placemark>
<Placemark>
  <name>Pool</name>
  <Polygon><outerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1 0,0</coordinates></LinearRing></outerBoundaryIs></Polygon>
</Placemark>
</Document>
</kml>`;

function enrichedKml(fileName = 'canyon.kml'): EnrichedGeoJsonMapFile {
    return MapFile.fromContent(fileName, KML).toGeoJson().enrich();
}

function importKml(fileName = 'canyon.kml'): TripReportMapBlock {
    return TripReportMapBlock.createEmpty(10).withMapFileImported(enrichedKml(fileName)).block;
}

describe('TripReportMapBlock.withMapFileImported', () => {
    it('turns lines into segments, points into markers, and turns polygons into polygons', () => {
        const result = TripReportMapBlock.createEmpty(10).withMapFileImported(enrichedKml());
        const block = result.block;

        expect(block.segments.map((s) => s.name)).toEqual(['Approach', 'Segment 1']);
        const [approach, unnamed] = block.segments;
        expect(approach).toMatchObject({
            color: '#ff0000',
            originalColor: '#ff0000',
            style: 'dashed',
            thickness: 'thick',
        });
        expect(approach!.waypoints).toEqual([
            [-109.5, 38.5],
            [-109.4, 38.6],
        ]);
        expect(unnamed).toMatchObject({ color: 'black', originalColor: null, style: 'solid', thickness: 'medium' });
        expect(block.nextSegmentNumber).toBe(2);

        expect(block.markers).toHaveLength(1);
        expect(block.markers[0]).toBeInstanceOf(TripReportMarker);
        expect(block.markers[0]).toMatchObject({
            name: 'Rappel 1',
            position: [-109.45, 38.55],
            color: 'black',
            originalColor: null,
            style: TripReportMarkerStyle.Marker,
        });
        expect(block.nextMarkerNumber).toBe(1);

        expect(block.polygons).toHaveLength(1);
        expect(block.polygons[0]).toBeInstanceOf(TripReportPolygon);
        expect(block.polygons[0]).toMatchObject({
            name: 'Pool',
            waypoints: [
                [0, 0],
                [1, 0],
                [1, 1],
            ],
            fill: 'translucent',
        });
        expect(block.nextPolygonNumber).toBe(1);

        expect(result.imported).toEqual({
            segmentIds: block.segments.map((s) => s.id),
            markerIds: block.markers.map((m) => m.id),
            polygonIds: block.polygons.map((p) => p.id),
        });
        expect(result.skipped).toEqual([]);
    });

    it('uses the legend id as the marker id and names unnamed points "Marker N"', () => {
        const collection: FeatureCollection = {
            type: 'FeatureCollection',
            features: [
                { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-110, 38] } },
                {
                    type: 'Feature',
                    properties: { 'marker-color': '#2563eb' },
                    geometry: { type: 'Point', coordinates: [-110.1, 38.1] },
                },
            ],
        };
        const file = new EnrichedGeoJsonMapFile('points.geojson', collection);
        const block = TripReportMapBlock.createEmpty(10).withMapFileImported(file, {
            newSegmentColor: 'white',
        }).block;
        expect(block.markers.map((m) => [m.name, m.color, m.originalColor])).toEqual([
            ['Marker 1', 'white', null],
            ['Marker 2', '#2563eb', '#2563eb'],
        ]);
        expect(block.markers.map((m) => m.id)).toEqual(
            file.geoJson.features.map((f) => f.properties![LEGEND_ID_PROPERTY]),
        );
        expect(block.nextMarkerNumber).toBe(3);
        expect(block.markers.every((m) => block.hasId(m.id))).toBe(true);
    });

    it('uses the legend id as the segment id so the file maps back to the block', () => {
        const file = enrichedKml();
        const block = TripReportMapBlock.createEmpty(10).withMapFileImported(file).block;
        const lineIds = file.geoJson.features
            .filter((f) => f.geometry?.type === 'LineString')
            .map((f) => f.properties![LEGEND_ID_PROPERTY]);
        expect(block.segments.map((s) => s.id)).toEqual(lineIds);
        expect(block.segments.every((s) => block.hasId(s.id))).toBe(true);
    });

    it('adds nothing when the same file is imported again, even after edits', () => {
        const once = importKml();
        expect(once.undoStack).toHaveLength(1);
        const edited = once.withSegmentUpdated(once.segments[0]!.id, (s) => s.withName('Renamed').withColor('blue'));
        const result = edited.withMapFileImported(enrichedKml());
        const twice = result.block;
        expect(twice).toBe(edited);
        expect(result.imported).toEqual({ segmentIds: [], markerIds: [], polygonIds: [] });
        expect(result.skipped.map((f) => f.reason)).toEqual([
            'duplicateId',
            'duplicateId',
            'duplicateId',
            'duplicateId',
        ]);
        expect(twice.segments).toEqual(edited.segments);
        expect(twice.markers).toEqual(edited.markers);
        expect(twice.polygons).toEqual(edited.polygons);
        expect(twice.nextSegmentNumber).toBe(edited.nextSegmentNumber);
        expect(twice.undoStack).toHaveLength(1);
    });

    it('treats a differently named copy as new features', () => {
        const block = TripReportMapBlock.createEmpty(10)
            .withMapFileImported(enrichedKml('canyon.kml'))
            .block.withMapFileImported(enrichedKml('canyon (1).kml')).block;
        expect(block.segments).toHaveLength(4);
        expect(block.markers).toHaveLength(2);
        expect(block.polygons).toHaveLength(2);
    });

    it('inserts imported segments before the active segment', () => {
        const recording = TripReportMapBlock.createEmpty(10).withWaypointAppendedToActive([-110, 38]);
        const active = recording.activeSegment!;
        const block = recording.withMapFileImported(enrichedKml()).block;
        expect(block.activeSegment).toBe(active);
        expect(block.segments.map((s) => s.name)).toEqual(['Approach', 'Segment 2', 'Segment 1']);
    });

    it('uses newSegmentColor for lines without a color', () => {
        const block = TripReportMapBlock.createEmpty(10).withMapFileImported(enrichedKml(), {
            newSegmentColor: 'white',
        }).block;
        expect(block.segments.map((s) => s.color)).toEqual(['#ff0000', 'white']);
        expect(block.polygons[0]!.color).toBe('white');
    });

    it('skips features with unsupported geometry', () => {
        const collection: FeatureCollection = {
            type: 'FeatureCollection',
            features: [
                { type: 'Feature', properties: {}, geometry: { type: 'GeometryCollection', geometries: [] } },
            ],
        };
        const empty = TripReportMapBlock.createEmpty(10);
        const result = empty.withMapFileImported(new EnrichedGeoJsonMapFile('empty.geojson', collection));
        expect(result.block).toBe(empty);
        expect(result.block.segments).toEqual([]);
        expect(result.block.polygons).toEqual([]);
        expect(result.imported).toEqual({ segmentIds: [], markerIds: [], polygonIds: [] });
        expect(result.skipped.map((f) => f.reason)).toEqual(['unsupportedGeometry']);
    });

    it('imports valid features and skips polygons with fewer than three points', () => {
        const collection: FeatureCollection = {
            type: 'FeatureCollection',
            features: [
                {
                    type: 'Feature',
                    properties: { name: 'Sliver' },
                    geometry: {
                        type: 'Polygon',
                        coordinates: [
                            [
                                [0, 0],
                                [1, 0],
                                [0, 0],
                            ],
                        ],
                    },
                },
                {
                    type: 'Feature',
                    properties: { name: 'Pond' },
                    geometry: {
                        type: 'Polygon',
                        coordinates: [
                            [
                                [0, 0],
                                [1, 0],
                                [1, 1],
                                [0, 0],
                            ],
                        ],
                    },
                },
                { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [5, 5] } },
            ],
        };
        const result = TripReportMapBlock.createEmpty(10).withMapFileImported(
            new EnrichedGeoJsonMapFile('mixed.geojson', collection),
        );
        expect(result.block.polygons.map((p) => p.name)).toEqual(['Pond']);
        expect(result.block.markers).toHaveLength(1);
        expect(result.imported.polygonIds).toEqual([result.block.polygons[0]!.id]);
        expect(result.imported.markerIds).toEqual([result.block.markers[0]!.id]);
        expect(result.skipped).toHaveLength(1);
        expect(result.skipped[0]).toMatchObject({ name: 'Sliver', reason: 'tooFewPoints' });
        // The skipped polygon is not recorded for undo and does not consume a "Polygon N" number.
        expect(result.block.undoStack[0]!.toJSON()).toMatchObject({
            polygonIds: result.imported.polygonIds,
        });
        expect(result.block.nextPolygonNumber).toBe(1);
    });

    it('returns the same block when only too-few-point polygons are imported', () => {
        const collection: FeatureCollection = {
            type: 'FeatureCollection',
            features: [
                {
                    type: 'Feature',
                    properties: {},
                    geometry: {
                        type: 'Polygon',
                        coordinates: [
                            [
                                [0, 0],
                                [1, 1],
                                [0, 0],
                            ],
                        ],
                    },
                },
            ],
        };
        const empty = TripReportMapBlock.createEmpty(10);
        const result = empty.withMapFileImported(new EnrichedGeoJsonMapFile('bad.geojson', collection));
        expect(result.block).toBe(empty);
        expect(result.skipped.map((f) => f.reason)).toEqual(['tooFewPoints']);
    });

    it('removes an imported polygon', () => {
        const block = importKml();
        const id = block.polygons[0]!.id;
        const removed = block.withPolygonRemoved(id);
        expect(removed.polygons).toHaveLength(0);
        expect(removed.hasId(id)).toBe(false);
    });
});

describe('TripReportMapBlock.toEnrichedGeoJsonMapFile', () => {
    const block = TripReportMapBlock.createEmpty(10)
        .withWaypointAppendedToActive([-110, 38])
        .withWaypointAppendedToActive([-110.1, 38.1])
        .withMapFileImported(enrichedKml()).block;

    function exportAndReimport(format: MapFileExportFormat): EnrichedGeoJsonMapFile {
        const content = exportMapFile(
            block.toEnrichedGeoJsonMapFile(`trip.${format}`, { format }).geoJson,
            format,
        );
        return MapFile.fromContent(`trip.${format}`, content).toGeoJson().enrich();
    }

    function segmentSummary(target: TripReportMapBlock) {
        return target.segments.map((s) => [s.id, s.name, s.color, s.style, s.thickness, s.waypoints]);
    }

    function markerSummary(target: TripReportMapBlock) {
        return target.markers.map((m) => [m.id, m.name, m.position, m.color, m.style]);
    }

    function polygonSummary(target: TripReportMapBlock) {
        return target.polygons.map((p) => [p.id, p.name, p.waypoints, p.color, p.fill, p.borderStyle]);
    }

    it('combines segments and imported features into one enriched file', () => {
        const file = block.toEnrichedGeoJsonMapFile('My Trip.geojson');
        expect(file).toBeInstanceOf(EnrichedGeoJsonMapFile);
        expect(file.fileName).toBe('My Trip.geojson');
        expect(file.geoJson.features.map((f) => f.geometry?.type)).toEqual([
            'LineString',
            'LineString',
            'LineString',
            'Point',
            'Polygon',
        ]);
        expect(Object.keys(file.legend)).toHaveLength(5);
        const polygonProps = file.geoJson.features[4]!.properties!;
        expect(polygonProps).toMatchObject({
            name: 'Pool',
            'ropegeo:id': block.polygons[0]!.id,
            'ropegeo:fill': 'translucent',
        });
        const recorded = file.geoJson.features[2]!.properties!;
        expect(recorded).toMatchObject({
            name: 'Segment 1',
            stroke: '#000000',
            'stroke-width': 4,
            'ropegeo:id': block.activeSegment!.id,
            'ropegeo:style': 'solid',
        });
    });

    it('leaves out segments without waypoints', () => {
        const empty = TripReportMapBlock.createEmpty(10).withNewSegment();
        expect(empty.toEnrichedGeoJsonMapFile('a.geojson').geoJson.features).toEqual([]);
    });

    it.each<MapFileExportFormat>(['gpx', 'kml', 'geojson'])(
        're-importing a %s export into the same block adds nothing',
        (format) => {
            const result = block.withMapFileImported(exportAndReimport(format));
            const same = result.block;
            expect(same).toBe(block);
            expect(result.imported).toEqual({ segmentIds: [], markerIds: [], polygonIds: [] });
            expect(same.segments).toEqual(block.segments);
            expect(same.markers).toEqual(block.markers);
            expect(same.polygons).toEqual(block.polygons);
        },
    );

    it.each<MapFileExportFormat>(['kml', 'geojson'])(
        'a %s export imported into a new block reproduces the block',
        (format) => {
            const copy = TripReportMapBlock.createEmpty(10).withMapFileImported(
                exportAndReimport(format),
            ).block;
            expect(segmentSummary(copy)).toEqual(segmentSummary(block));
            expect(markerSummary(copy)).toEqual(markerSummary(block));
            expect(polygonSummary(copy)).toEqual(polygonSummary(block));
        },
    );

    it('a GPX export imported into a new block turns polygons into segments (GPX has no polygons)', () => {
        const copy = TripReportMapBlock.createEmpty(10).withMapFileImported(
            exportAndReimport('gpx'),
        ).block;
        const pool = block.polygons[0]!;
        expect(segmentSummary(copy).slice(0, block.segments.length)).toEqual(segmentSummary(block));
        const poolSegment = copy.segments.at(-1)!;
        expect(poolSegment).toMatchObject({ id: pool.id, name: 'Pool' });
        // The track is the polygon's ring closed back to its first point.
        expect(poolSegment.waypoints).toEqual([...pool.waypoints, pool.waypoints[0]]);
        expect(markerSummary(copy)).toEqual(markerSummary(block));
        expect(copy.polygons).toEqual([]);
    });

    it('exports polygons as closed LineStrings only when the format (or option) cannot hold polygons', () => {
        const typesOf = (file: EnrichedGeoJsonMapFile) =>
            file.geoJson.features.map((f) => f.geometry?.type);
        expect(typesOf(block.toEnrichedGeoJsonMapFile('a.gpx', { format: 'gpx' })).at(-1)).toBe('LineString');
        expect(typesOf(block.toEnrichedGeoJsonMapFile('a.kml', { format: 'kml' })).at(-1)).toBe('Polygon');
        expect(typesOf(block.toEnrichedGeoJsonMapFile('a.geojson', { format: 'geojson' })).at(-1)).toBe(
            'Polygon',
        );
        expect(
            typesOf(block.toEnrichedGeoJsonMapFile('a.geojson', { supportsPolygons: false })).at(-1),
        ).toBe('LineString');
        expect(typesOf(block.toEnrichedGeoJsonMapFile('a.geojson')).at(-1)).toBe('Polygon');
    });

    it('writes markers with their color and RopeGeo values, and KML keeps the color for other apps', () => {
        const styled = block.withMarkerUpdated(block.markers[0]!.id, (m) =>
            m.withColor('blue').withStyle(TripReportMarkerStyle.Camera),
        );
        const markerFeature = styled
            .toEnrichedGeoJsonMapFile('trip.geojson')
            .geoJson.features.find((f) => f.geometry?.type === 'Point')!;
        expect(markerFeature.properties).toMatchObject({
            name: 'Rappel 1',
            'marker-color': '#3b82f6',
            'ropegeo:color': 'blue',
            'ropegeo:style': 'camera',
        });

        const kml = exportMapFile(styled.toEnrichedGeoJsonMapFile('trip.kml').geoJson, 'kml');
        expect(kml).toContain('<IconStyle><color>fff6823b</color></IconStyle>');
        // Without RopeGeo's own color, the KML icon color comes back as the exact color.
        const plainKml = kml.replace(/<Data name="ropegeo:color">.*?<\/Data>/g, '');
        const reimported = TripReportMapBlock.createEmpty(10).withMapFileImported(
            MapFile.fromContent('trip.kml', plainKml).toGeoJson().enrich(),
        ).block;
        expect(reimported.markers[0]).toMatchObject({
            color: '#3b82f6',
            originalColor: '#3b82f6',
            style: TripReportMarkerStyle.Camera,
        });
    });

    it.each<MapFileExportFormat>(['kml', 'gpx', 'geojson'])(
        'a %s export keeps exact and original colors',
        (format) => {
            const recolored = block
                .withSegmentUpdated(block.segments[0]!.id, (s) => s.withColor('green'))
                .withMarkerUpdated(block.markers[0]!.id, (m) => m.withColor('#123456'));
            const fileName = `trip.${format}`;
            const content = exportMapFile(
                recolored.toEnrichedGeoJsonMapFile(fileName, { format }).geoJson,
                format,
            );
            const copy = TripReportMapBlock.createEmpty(10).withMapFileImported(
                MapFile.fromContent(fileName, content).toGeoJson().enrich(),
            ).block;
            expect(copy.segments[0]).toMatchObject({ color: 'green', originalColor: '#ff0000' });
            expect(copy.segments[1]).toMatchObject({ color: 'black', originalColor: null });
            expect(copy.markers[0]).toMatchObject({ color: '#123456', originalColor: null });
        },
    );

    it('keeps original colors through JSON', () => {
        const restored = TripReportMapBlock.fromResult(JSON.parse(JSON.stringify(block.toJSON())));
        expect(restored.segments.map((s) => s.originalColor)).toEqual(block.segments.map((s) => s.originalColor));
        expect(restored.segments[0]!.originalColor).toBe('#ff0000');
    });
});

describe('TripReportMapBlock JSON with imported features', () => {
    it('round-trips markers and polygons', () => {
        const block = importKml();
        const restored = TripReportMapBlock.fromResult(JSON.parse(JSON.stringify(block.toJSON())));
        expect(restored.markers).toEqual(block.markers);
        expect(restored.nextMarkerNumber).toBe(block.nextMarkerNumber);
        expect(restored.polygons).toEqual(block.polygons);
        expect(restored.nextPolygonNumber).toBe(block.nextPolygonNumber);
        expect(restored.toJSON()).toEqual(block.toJSON());
        const json = block.toJSON();
        expect(json.polygons).toHaveLength(1);
        expect(json).not.toHaveProperty('features');
        expect(json).not.toHaveProperty('legend');
    });

    it('omits polygons, features, and legend when there are none', () => {
        const json = TripReportMapBlock.createEmpty(10).toJSON();
        expect(json.polygons).toBeUndefined();
        expect(json.features).toBeUndefined();
        expect(json.legend).toBeUndefined();
    });

    describe('legacy features + legend migration', () => {
        const ring = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
        ];
        function legacyFeatures() {
            const polyId = 'legacy-poly';
            return {
                polyId,
                features: [
                    {
                        type: 'Feature',
                        properties: { name: 'Pool', [LEGEND_ID_PROPERTY]: polyId },
                        geometry: { type: 'Polygon', coordinates: [ring] },
                    },
                ],
                legend: {
                    [polyId]: new PolygonLegendItem(polyId, 'Pool', new Bounds(1, 0, 1, 0)).toPlain(),
                },
            };
        }

        it('turns saved polygon features into polygons', () => {
            const { polyId, features, legend } = legacyFeatures();
            const restored = TripReportMapBlock.fromResult({
                blockType: 'map',
                id: 'map-1',
                features,
                legend,
            });
            expect(restored.polygons).toHaveLength(1);
            expect(restored.polygons[0]).toMatchObject({
                id: polyId,
                name: 'Pool',
                waypoints: [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                ],
            });
            expect(restored.hasId(polyId)).toBe(true);
            // Re-saving drops the legacy fields.
            const json = restored.toJSON();
            expect(json.polygons).toHaveLength(1);
            expect(json).not.toHaveProperty('features');
            expect(json).not.toHaveProperty('legend');
        });

        it('splits MultiPolygon features into one polygon per part', () => {
            const { polyId, legend } = legacyFeatures();
            const restored = TripReportMapBlock.fromResult({
                blockType: 'map',
                id: 'map-1',
                features: [
                    {
                        type: 'Feature',
                        properties: { [LEGEND_ID_PROPERTY]: polyId },
                        geometry: { type: 'MultiPolygon', coordinates: [[ring], [ring]] },
                    },
                ],
                legend,
            });
            expect(restored.polygons.map((p) => p.id)).toEqual([polyId, `${polyId}-2`]);
        });

        it('drops legacy polygons that have fewer than three points', () => {
            const { polyId, legend } = legacyFeatures();
            const restored = TripReportMapBlock.fromResult({
                blockType: 'map',
                id: 'map-1',
                features: [
                    {
                        type: 'Feature',
                        properties: { [LEGEND_ID_PROPERTY]: polyId },
                        geometry: {
                            type: 'Polygon',
                            coordinates: [
                                [
                                    [0, 0],
                                    [1, 1],
                                    [0, 0],
                                ],
                            ],
                        },
                    },
                ],
                legend,
            });
            expect(restored.polygons).toEqual([]);
            expect(restored.hasId(polyId)).toBe(false);
        });

        it('drops features whose legend item is missing', () => {
            const { polyId, features } = legacyFeatures();
            const restored = TripReportMapBlock.fromResult({
                blockType: 'map',
                id: 'map-1',
                features,
                legend: {},
            });
            expect(restored.polygons).toHaveLength(0);
            expect(restored.hasId(polyId)).toBe(false);
        });

        it('ignores legacy features and legend once polygons is present', () => {
            const { features, legend } = legacyFeatures();
            const restored = TripReportMapBlock.fromResult({
                blockType: 'map',
                id: 'map-1',
                polygons: [],
                features,
                legend,
            });
            expect(restored.polygons).toEqual([]);
        });

        it('turns points saved as features (before markers existed) into markers', () => {
            const { features, legend } = legacyFeatures();
            const pointId = 'legacy-point';
            const legacy = {
                blockType: 'map',
                id: 'map-1',
                segments: [],
                features: [
                    ...features,
                    {
                        type: 'Feature',
                        properties: { name: 'Rappel 1', 'marker-color': '#ef4444', [LEGEND_ID_PROPERTY]: pointId },
                        geometry: { type: 'Point', coordinates: [-109.45, 38.55] },
                    },
                ],
                legend: {
                    ...legend,
                    [pointId]: new PointLegendItem(pointId, 'Rappel 1', { lat: 38.55, lon: -109.45 }).toPlain(),
                },
            };
            const restored = TripReportMapBlock.fromResult(JSON.parse(JSON.stringify(legacy)));
            expect(restored.markers.map((m) => [m.id, m.name, m.position, m.color, m.originalColor])).toEqual([
                [pointId, 'Rappel 1', [-109.45, 38.55], '#ef4444', '#ef4444'],
            ]);
            expect(restored.polygons.map((p) => p.name)).toEqual(['Pool']);
            expect(restored.hasId(pointId)).toBe(true);
            expect(restored.nextMarkerNumber).toBe(2);
        });
    });
});
