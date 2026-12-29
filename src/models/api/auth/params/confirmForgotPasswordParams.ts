import {
    parseConfirmationCode,
    parseEmail,
    parsePassword,
} from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class ConfirmForgotPasswordParams {
    constructor(
        public readonly email: string,
        public readonly code: string,
        public readonly newPassword: string,
    ) {
        this.email = parseEmail(email);
        this.code = parseConfirmationCode(code);
        this.newPassword = parsePassword(newPassword);
    }

    toRequestBody(): { email: string; code: string; newPassword: string } {
        return {
            email: this.email,
            code: this.code,
            newPassword: this.newPassword,
        };
    }

    static fromRequestBody(body: unknown): ConfirmForgotPasswordParams {
        const obj = parseRequestBody(body, 'ConfirmForgotPasswordParams');
        return new ConfirmForgotPasswordParams(
            parseEmail(obj.email),
            parseConfirmationCode(obj.code),
            parsePassword(obj.newPassword),
        );
    }
}
