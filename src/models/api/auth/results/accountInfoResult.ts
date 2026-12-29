import { AccountInfo } from '../../../user/accountInfo';
import { registerResultParser, Result, ResultType } from '../../results/result';

export class AccountInfoResult extends Result<AccountInfo> {
    constructor(result: AccountInfo) {
        super(result, ResultType.AccountInfo);
    }

    toResponseBody(): { resultType: ResultType; result: ReturnType<AccountInfo['toJSON']> } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): AccountInfoResult {
        return new AccountInfoResult(AccountInfo.fromResult(result));
    }
}

registerResultParser(ResultType.AccountInfo, (v) => AccountInfoResult.fromResult(v));
