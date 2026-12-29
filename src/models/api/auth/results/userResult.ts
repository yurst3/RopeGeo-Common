import { User } from '../../../user/user';
import { registerResultParser, Result, ResultType } from '../../results/result';

export class UserResult extends Result<User> {
    constructor(result: User) {
        super(result, ResultType.User);
    }

    toResponseBody(): { resultType: ResultType; result: ReturnType<User['toJSON']> } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): UserResult {
        return new UserResult(User.fromResult(result));
    }
}

registerResultParser(ResultType.User, (v) => UserResult.fromResult(v));
