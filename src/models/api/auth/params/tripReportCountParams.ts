import { parseRequestBody } from './body';

export class TripReportCountParams {
    constructor(public readonly count: number) {
        if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
            throw new Error('count must be a non-negative integer');
        }
    }

    toRequestBody(): { count: number } {
        return { count: this.count };
    }

    static fromRequestBody(body: unknown): TripReportCountParams {
        const obj = parseRequestBody(body, 'TripReportCountParams');
        return new TripReportCountParams(obj.count as number);
    }
}
