import { TripReportFeatureRef, type TripReportFeatureRefJson } from '../map/features/tripReportFeatureRef';
import { createBlockId } from '../createBlockId';
import { registerTripReportBlockParser, TripReportBlock } from '../tripReportBlock';
import { TripReportBlockType } from '../tripReportBlockType';

export type TripReportTextBlockJson = {
    blockType: TripReportBlockType.Text;
    id: string;
    header: string;
    body: string;
    /** The map feature this text refers to. Absent when unlinked. */
    linkedFeature?: TripReportFeatureRefJson;
};

/**
 * A text section of a trip report: an optional one-line header and a free-form body. It can link
 * to one map feature (a marker or line segment).
 */
export class TripReportTextBlock extends TripReportBlock {
    readonly blockType = TripReportBlockType.Text;
    readonly header: string;
    readonly body: string;
    readonly linkedFeature?: TripReportFeatureRef;

    constructor(id: string, header: string, body: string, linkedFeature?: TripReportFeatureRef) {
        super(id);
        this.header = header;
        this.body = body;
        this.linkedFeature = linkedFeature;
    }

    static createEmpty(): TripReportTextBlock {
        return new TripReportTextBlock(createBlockId(TripReportBlockType.Text), '', '');
    }

    withHeader(header: string): TripReportTextBlock {
        return new TripReportTextBlock(this.id, header, this.body, this.linkedFeature);
    }

    withBody(body: string): TripReportTextBlock {
        return new TripReportTextBlock(this.id, this.header, body, this.linkedFeature);
    }

    /** Links this text to `ref`, replacing any existing link. `undefined` removes the link. */
    withLinkedFeature(ref: TripReportFeatureRef | undefined): TripReportTextBlock {
        if (ref === undefined && this.linkedFeature === undefined) return this;
        if (ref != null && ref.equals(this.linkedFeature)) return this;
        return new TripReportTextBlock(this.id, this.header, this.body, ref);
    }

    toJSON(): TripReportTextBlockJson {
        const json: TripReportTextBlockJson = {
            blockType: this.blockType,
            id: this.id,
            header: this.header,
            body: this.body,
        };
        if (this.linkedFeature != null) json.linkedFeature = this.linkedFeature.toJSON();
        return json;
    }

    /**
     * Missing `header` or `body` read as empty text; any other non-string value throws. A
     * malformed `linkedFeature` reads as unlinked.
     */
    static fromResult(result: unknown): TripReportTextBlock {
        const r = TripReportBlock.assertBlockType(result, TripReportBlockType.Text, 'TripReportTextBlock');
        return new TripReportTextBlock(
            TripReportBlock.assertNonEmptyString(r.id, 'TripReportTextBlock.id'),
            TripReportBlock.parseOptionalString(r.header, 'TripReportTextBlock.header'),
            TripReportBlock.parseOptionalString(r.body, 'TripReportTextBlock.body'),
            TripReportFeatureRef.parseOptional(r.linkedFeature),
        );
    }
}

registerTripReportBlockParser(TripReportBlockType.Text, (res) => TripReportTextBlock.fromResult(res));
