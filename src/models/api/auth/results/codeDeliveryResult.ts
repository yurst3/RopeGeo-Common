import { parseNonEmptyString, requireObject } from '../../../auth/fieldValidation';
import { registerResultParser, Result, ResultType } from '../../results/result';

export const CodeDeliveryMedium = {
    Email: 'EMAIL',
    Sms: 'SMS',
} as const;
export type CodeDeliveryMedium = (typeof CodeDeliveryMedium)[keyof typeof CodeDeliveryMedium];

export type CodeDeliveryJson = {
    deliveryMedium: CodeDeliveryMedium;
    destination: string;
};

export class CodeDelivery {
    constructor(
        public readonly deliveryMedium: CodeDeliveryMedium,
        public readonly destination: string,
    ) {
        if (deliveryMedium !== 'EMAIL' && deliveryMedium !== 'SMS') {
            throw new Error(
                `deliveryMedium must be "EMAIL" or "SMS", got: ${JSON.stringify(deliveryMedium)}`,
            );
        }
        parseNonEmptyString(destination, 'destination');
    }

    toJSON(): CodeDeliveryJson {
        return {
            deliveryMedium: this.deliveryMedium,
            destination: this.destination,
        };
    }

    static fromJSON(value: unknown): CodeDelivery {
        const obj = requireObject(value, 'CodeDelivery');
        return new CodeDelivery(
            obj.deliveryMedium as CodeDeliveryMedium,
            parseNonEmptyString(obj.destination, 'destination'),
        );
    }
}

export class CodeDeliveryResult extends Result<CodeDelivery> {
    constructor(result: CodeDelivery) {
        super(result, ResultType.CodeDelivery);
    }

    toResponseBody(): { resultType: ResultType; result: CodeDeliveryJson } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): CodeDeliveryResult {
        return new CodeDeliveryResult(CodeDelivery.fromJSON(result));
    }
}

registerResultParser(ResultType.CodeDelivery, (v) => CodeDeliveryResult.fromResult(v));
