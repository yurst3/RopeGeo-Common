import { TripReportFeatureRef, type TripReportFeatureRefJson } from '../map/features/tripReportFeatureRef';
import { createBlockId } from '../createBlockId';
import {
    registerTripReportBlockParser,
    TripReportBlock,
    type TripReportBlockCharacterLimits,
} from '../tripReportBlock';
import { TripReportBlockType } from '../tripReportBlockType';
import { assertTripReportCharacterLimit } from '../../tripReportCharacterLimit';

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
    /** Soft cap for {@link header}. Not written to JSON. */
    readonly headerCharacterLimit: number;
    /** Soft cap for {@link body}. Not written to JSON. */
    readonly bodyCharacterLimit: number;

    constructor(
        id: string,
        header: string,
        body: string,
        headerCharacterLimit: number,
        bodyCharacterLimit: number,
        linkedFeature?: TripReportFeatureRef,
    ) {
        super(id);
        this.header = header;
        this.body = body;
        this.linkedFeature = linkedFeature;
        this.headerCharacterLimit = assertTripReportCharacterLimit(
            headerCharacterLimit,
            'TripReportTextBlock.headerCharacterLimit',
        );
        this.bodyCharacterLimit = assertTripReportCharacterLimit(
            bodyCharacterLimit,
            'TripReportTextBlock.bodyCharacterLimit',
        );
    }

    static createEmpty(headerCharacterLimit: number, bodyCharacterLimit: number): TripReportTextBlock {
        return new TripReportTextBlock(
            createBlockId(TripReportBlockType.Text),
            '',
            '',
            headerCharacterLimit,
            bodyCharacterLimit,
        );
    }

    /** Characters in {@link header} as typed, including spaces. */
    get headerCharacterCount(): number {
        return this.header.length;
    }

    /** Characters in {@link body} as typed, including spaces. */
    get bodyCharacterCount(): number {
        return this.body.length;
    }

    /** Whether {@link header} is longer than {@link headerCharacterLimit}. Does not block saving. */
    isHeaderOverCharacterLimit(): boolean {
        return this.headerCharacterCount > this.headerCharacterLimit;
    }

    /** Whether {@link body} is longer than {@link bodyCharacterLimit}. Does not block saving. */
    isBodyOverCharacterLimit(): boolean {
        return this.bodyCharacterCount > this.bodyCharacterLimit;
    }

    withHeader(header: string): TripReportTextBlock {
        return new TripReportTextBlock(
            this.id,
            header,
            this.body,
            this.headerCharacterLimit,
            this.bodyCharacterLimit,
            this.linkedFeature,
        );
    }

    withBody(body: string): TripReportTextBlock {
        return new TripReportTextBlock(
            this.id,
            this.header,
            body,
            this.headerCharacterLimit,
            this.bodyCharacterLimit,
            this.linkedFeature,
        );
    }

    /** Links this text to `ref`, replacing any existing link. `undefined` removes the link. */
    withLinkedFeature(ref: TripReportFeatureRef | undefined): TripReportTextBlock {
        if (ref === undefined && this.linkedFeature === undefined) return this;
        if (ref != null && ref.equals(this.linkedFeature)) return this;
        return new TripReportTextBlock(
            this.id,
            this.header,
            this.body,
            this.headerCharacterLimit,
            this.bodyCharacterLimit,
            ref,
        );
    }

    /** Applies the app's soft caps. Same limits return this block. */
    withCharacterLimits(headerCharacterLimit: number, bodyCharacterLimit: number): TripReportTextBlock {
        if (
            headerCharacterLimit === this.headerCharacterLimit &&
            bodyCharacterLimit === this.bodyCharacterLimit
        ) {
            return this;
        }
        return new TripReportTextBlock(
            this.id,
            this.header,
            this.body,
            headerCharacterLimit,
            bodyCharacterLimit,
            this.linkedFeature,
        );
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
    static fromResult(result: unknown, limits: TripReportBlockCharacterLimits): TripReportTextBlock {
        const r = TripReportBlock.assertBlockType(result, TripReportBlockType.Text, 'TripReportTextBlock');
        return new TripReportTextBlock(
            TripReportBlock.assertNonEmptyString(r.id, 'TripReportTextBlock.id'),
            TripReportBlock.parseOptionalString(r.header, 'TripReportTextBlock.header'),
            TripReportBlock.parseOptionalString(r.body, 'TripReportTextBlock.body'),
            limits.textHeaderCharacterLimit,
            limits.textBodyCharacterLimit,
            TripReportFeatureRef.parseOptional(r.linkedFeature),
        );
    }
}

registerTripReportBlockParser(TripReportBlockType.Text, (res, limits) =>
    TripReportTextBlock.fromResult(res, limits),
);
