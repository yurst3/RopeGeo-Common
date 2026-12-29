import { parseCognitoSub } from '../../../auth/fieldValidation';

export class UserIdPathParams {
    constructor(public readonly userId: string) {
        this.userId = parseCognitoSub(userId);
    }

    static fromPathParams(pathParams: Record<string, string | undefined>): UserIdPathParams {
        return new UserIdPathParams(parseCognitoSub(pathParams.userId));
    }
}
