import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/registerAuthResultParsers';
import { Result, ResultType } from '../../../../../src/models/api/results/result';
import { UserPreviewResult } from '../../../../../src/models/api/auth/results/userPreviewResult';
import { UserPreview } from '../../../../../src/models/user/userPreview';
import { sampleUser } from '../fixtures';

describe('UserPreviewResult', () => {
    it('round-trips a UserPreview through the response body', () => {
        const preview = sampleUser().toUserPreview();
        const result = new UserPreviewResult(preview);
        expect(result.resultType).toBe(ResultType.UserPreview);
        expect(result.toResponseBody()).toEqual({
            resultType: ResultType.UserPreview,
            result: preview.toJSON(),
        });
        const parsed = UserPreviewResult.fromResult(preview.toJSON());
        expect(parsed.result).toBeInstanceOf(UserPreview);
        expect(parsed.result.toJSON()).toEqual(preview.toJSON());
    });

    it('parses through Result.fromResponseBody after parser registration', () => {
        const parsed = Result.fromResponseBody(
            new UserPreviewResult(sampleUser().toUserPreview()).toResponseBody(),
        );
        expect(parsed).toBeInstanceOf(UserPreviewResult);
        expect(parsed.resultType).toBe(ResultType.UserPreview);
    });

    it('rejects incomplete preview payloads', () => {
        expect(() => UserPreviewResult.fromResult(null)).toThrow('UserPreview must be an object');
        expect(() => UserPreviewResult.fromResult({ id: sampleUser().id })).toThrow();
    });
});
