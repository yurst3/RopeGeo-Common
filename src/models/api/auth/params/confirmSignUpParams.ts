import { parseConfirmationCode, parseEmail } from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class ConfirmSignUpParams {
    constructor(
        public readonly email: string,
        public readonly code: string,
    ) {
        this.email = parseEmail(email);
        this.code = parseConfirmationCode(code);
    }

    toRequestBody(): { email: string; code: string } {
        return { email: this.email, code: this.code };
    }

    static fromRequestBody(body: unknown): ConfirmSignUpParams {
        const obj = parseRequestBody(body, 'ConfirmSignUpParams');
        return new ConfirmSignUpParams(
            parseEmail(obj.email),
            parseConfirmationCode(obj.code),
        );
    }
}
