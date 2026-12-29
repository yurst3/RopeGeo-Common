import { AuthSession } from '../../../auth/authSession';
import { registerResultParser, Result, ResultType } from '../../results/result';

export class AuthSessionResult extends Result<AuthSession> {
    constructor(result: AuthSession) {
        super(result, ResultType.AuthSession);
    }

    toResponseBody(): { resultType: ResultType; result: ReturnType<AuthSession['toJSON']> } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): AuthSessionResult {
        return new AuthSessionResult(AuthSession.fromResult(result));
    }
}

registerResultParser(ResultType.AuthSession, (v) => AuthSessionResult.fromResult(v));
