import { parseEmail } from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class EmailParams {
    constructor(public readonly email: string) {
        this.email = parseEmail(email);
    }

    toRequestBody(): { email: string } {
        return { email: this.email };
    }

    static fromRequestBody(body: unknown): EmailParams {
        const obj = parseRequestBody(body, 'EmailParams');
        return new EmailParams(parseEmail(obj.email));
    }
}
