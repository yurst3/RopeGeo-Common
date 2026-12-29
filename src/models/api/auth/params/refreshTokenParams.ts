import { parseNonEmptyString } from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class RefreshTokenParams {
    constructor(public readonly refreshToken: string) {
        this.refreshToken = parseNonEmptyString(refreshToken, 'refreshToken');
    }

    toRequestBody(): { refreshToken: string } {
        return { refreshToken: this.refreshToken };
    }

    static fromRequestBody(body: unknown): RefreshTokenParams {
        const obj = parseRequestBody(body, 'RefreshTokenParams');
        return new RefreshTokenParams(parseNonEmptyString(obj.refreshToken, 'refreshToken'));
    }
}
