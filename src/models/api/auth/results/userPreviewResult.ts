import { UserPreview } from '../../../user/userPreview';
import { registerResultParser, Result, ResultType } from '../../results/result';

export class UserPreviewResult extends Result<UserPreview> {
    constructor(result: UserPreview) {
        super(result, ResultType.UserPreview);
    }

    toResponseBody(): { resultType: ResultType; result: ReturnType<UserPreview['toJSON']> } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): UserPreviewResult {
        return new UserPreviewResult(UserPreview.fromResult(result));
    }
}

registerResultParser(ResultType.UserPreview, (v) => UserPreviewResult.fromResult(v));
