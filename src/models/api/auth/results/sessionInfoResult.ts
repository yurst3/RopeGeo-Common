import { parseCognitoSub, requireObject } from '../../../auth/fieldValidation';
import { registerResultParser, Result, ResultType } from '../../results/result';

export type SessionInfoJson = {
    sub: string;
    expiresAt: string;
};

function parseExpiresAt(value: unknown): string {
    if (typeof value !== 'string' || value.trim() === '') {
        throw new Error('expiresAt must be an ISO-8601 timestamp string');
    }
    const ms = Date.parse(value);
    if (Number.isNaN(ms)) {
        throw new Error(`expiresAt must be an ISO-8601 timestamp, got: ${JSON.stringify(value)}`);
    }
    return new Date(ms).toISOString();
}

export class SessionInfo {
    constructor(
        public readonly sub: string,
        public readonly expiresAt: string,
    ) {
        parseCognitoSub(sub);
        parseExpiresAt(expiresAt);
    }

    toJSON(): SessionInfoJson {
        return { sub: this.sub, expiresAt: this.expiresAt };
    }

    static fromJSON(value: unknown): SessionInfo {
        const obj = requireObject(value, 'SessionInfo');
        return new SessionInfo(parseCognitoSub(obj.sub), parseExpiresAt(obj.expiresAt));
    }
}

export class SessionInfoResult extends Result<SessionInfo> {
    constructor(result: SessionInfo) {
        super(result, ResultType.SessionInfo);
    }

    toResponseBody(): { resultType: ResultType; result: SessionInfoJson } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): SessionInfoResult {
        return new SessionInfoResult(SessionInfo.fromJSON(result));
    }
}

registerResultParser(ResultType.SessionInfo, (v) => SessionInfoResult.fromResult(v));
