import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';

export type ImportMapFileUndoChangeJson = {
    type: 'importMapFile';
    /** Segment ids that this import actually added (collisions omitted). */
    segmentIds: string[];
    /** Marker ids that this import actually added (collisions omitted). */
    markerIds: string[];
    /** Polygon ids that this import actually added (collisions omitted). */
    polygonIds: string[];
};

/**
 * Undoes {@link TripReportMapBlock.withMapFileImported} by removing only the segments, markers,
 * and polygons that the import newly added — never ids that were skipped as collisions.
 */
export class ImportMapFileUndoChange extends MapBlockUndoChange {
    readonly type = 'importMapFile' as const;
    readonly segmentIds: readonly string[];
    readonly markerIds: readonly string[];
    readonly polygonIds: readonly string[];

    constructor(
        segmentIds: readonly string[],
        markerIds: readonly string[],
        polygonIds: readonly string[],
    ) {
        super();
        this.segmentIds = segmentIds;
        this.markerIds = markerIds;
        this.polygonIds = polygonIds;
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        const segmentIds = new Set(this.segmentIds);
        const markerIds = new Set(this.markerIds);
        const polygonIds = new Set(this.polygonIds);
        return block
            .withSegments(block.segments.filter((segment) => !segmentIds.has(segment.id)))
            .withMarkers(block.markers.filter((marker) => !markerIds.has(marker.id)))
            .withPolygons(block.polygons.filter((polygon) => !polygonIds.has(polygon.id)));
    }

    toJSON(): ImportMapFileUndoChangeJson {
        return {
            type: this.type,
            segmentIds: [...this.segmentIds],
            markerIds: [...this.markerIds],
            polygonIds: [...this.polygonIds],
        };
    }

    static fromResult(result: unknown): ImportMapFileUndoChange {
        const r = result as Record<string, unknown>;
        // Legacy saves used `featureIds` for imported polygons.
        const polygonIdsRaw = r.polygonIds ?? r.featureIds;
        return new ImportMapFileUndoChange(
            ImportMapFileUndoChange.parseIdArray(r.segmentIds, 'ImportMapFileUndoChange.segmentIds'),
            ImportMapFileUndoChange.parseIdArray(r.markerIds, 'ImportMapFileUndoChange.markerIds'),
            ImportMapFileUndoChange.parseIdArray(
                polygonIdsRaw,
                'ImportMapFileUndoChange.polygonIds',
            ),
        );
    }

    private static parseIdArray(value: unknown, context: string): string[] {
        if (!Array.isArray(value)) {
            throw new Error(`${context} must be an array`);
        }
        return value.map((entry, index) =>
            MapBlockUndoChange.assertNonEmptyString(entry, `${context}[${index}]`),
        );
    }
}
