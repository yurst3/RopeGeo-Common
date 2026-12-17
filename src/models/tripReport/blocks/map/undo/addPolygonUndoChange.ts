import type { TripReportMapBlock } from '../tripReportMapBlock';
import { MapBlockUndoChange } from './mapBlockUndoChange';

export type AddPolygonUndoChangeJson = {
    type: 'addPolygon';
    polygonId: string;
};

/** Undoes {@link TripReportMapBlock.withNewPolygon} by removing the added polygon. */
export class AddPolygonUndoChange extends MapBlockUndoChange {
    readonly type = 'addPolygon' as const;
    readonly polygonId: string;

    constructor(polygonId: string) {
        super();
        this.polygonId = polygonId;
    }

    apply(block: TripReportMapBlock): TripReportMapBlock {
        return block.withPolygons(block.polygons.filter((polygon) => polygon.id !== this.polygonId));
    }

    toJSON(): AddPolygonUndoChangeJson {
        return { type: this.type, polygonId: this.polygonId };
    }

    static fromResult(result: unknown): AddPolygonUndoChange {
        const r = result as Record<string, unknown>;
        return new AddPolygonUndoChange(
            MapBlockUndoChange.assertNonEmptyString(r.polygonId, 'AddPolygonUndoChange.polygonId'),
        );
    }
}
