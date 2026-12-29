import { parseNonEmptyString } from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class UpdateDisplayNameParams {
    constructor(public readonly displayName: string) {
        this.displayName = parseNonEmptyString(displayName, 'displayName');
    }

    toRequestBody(): { displayName: string } {
        return { displayName: this.displayName };
    }

    static fromRequestBody(body: unknown): UpdateDisplayNameParams {
        const obj = parseRequestBody(body, 'UpdateDisplayNameParams');
        return new UpdateDisplayNameParams(parseNonEmptyString(obj.displayName, 'displayName'));
    }
}
