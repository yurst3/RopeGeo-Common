import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import {
    CodeDelivery,
    CodeDeliveryMedium,
    CodeDeliveryResult,
} from '../../../../../src/models/api/auth/results/codeDeliveryResult';

describe('CodeDelivery', () => {
    it('accepts EMAIL and SMS destinations', () => {
        expect(new CodeDelivery(CodeDeliveryMedium.Email, 'a***@b.co').toJSON()).toEqual({
            deliveryMedium: 'EMAIL',
            destination: 'a***@b.co',
        });
        expect(CodeDelivery.fromJSON({ deliveryMedium: 'SMS', destination: '+1***' }).deliveryMedium).toBe(
            'SMS',
        );
    });

    it('rejects unknown mediums, empty destinations, and non-objects', () => {
        expect(() => new CodeDelivery('PUSH' as 'EMAIL', 'a***@b.co')).toThrow('deliveryMedium');
        expect(() => new CodeDelivery('EMAIL', '  ')).toThrow('destination');
        expect(() => CodeDelivery.fromJSON(null)).toThrow('CodeDelivery must be an object');
        expect(() => CodeDelivery.fromJSON({ deliveryMedium: 'EMAIL', destination: 1 })).toThrow(
            'destination must be a string',
        );
    });
});

describe('CodeDeliveryResult', () => {
    it('round-trips the response body and Result parser', () => {
        const delivery = new CodeDelivery('EMAIL', 'a***@b.co');
        const result = new CodeDeliveryResult(delivery);
        expect(result.resultType).toBe(ResultType.CodeDelivery);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.CodeDelivery,
            result: delivery.toJSON(),
        });
        expect(CodeDeliveryResult.fromResult(delivery.toJSON()).result.destination).toBe('a***@b.co');
        expect(Result.fromResponseBody(result.toResponseBody())).toBeInstanceOf(CodeDeliveryResult);
    });

    it('rejects invalid result payloads', () => {
        expect(() => CodeDeliveryResult.fromResult({ deliveryMedium: 'EMAIL' })).toThrow('destination');
    });
});
