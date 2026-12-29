import { AdminUser } from '../../../user/adminUser';
import { registerResultParser, Result, ResultType } from '../../results/result';

export class AdminUserResult extends Result<AdminUser> {
    constructor(result: AdminUser) {
        super(result, ResultType.AdminUser);
    }

    toResponseBody(): { resultType: ResultType; result: ReturnType<AdminUser['toJSON']> } {
        return { resultType: this.resultType, result: this.result.toJSON() };
    }

    static fromResult(result: unknown): AdminUserResult {
        return new AdminUserResult(AdminUser.fromResult(result));
    }
}

registerResultParser(ResultType.AdminUser, (v) => AdminUserResult.fromResult(v));
