import { parseEmail, parsePassword } from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class SignUpParams {
    public readonly email: string;
    public readonly password: string;

    constructor(fields: { email: string; password: string }) {
        this.email = parseEmail(fields.email);
        this.password = parsePassword(fields.password);
    }

    toRequestBody(): { email: string; password: string } {
        return { email: this.email, password: this.password };
    }

    static fromRequestBody(body: unknown): SignUpParams {
        const obj = parseRequestBody(body, 'SignUpParams');
        return new SignUpParams({
            email: obj.email as string,
            password: obj.password as string,
        });
    }
}
