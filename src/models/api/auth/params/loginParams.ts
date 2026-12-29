import { parseEmail, parsePassword } from '../../../auth/fieldValidation';
import { parseRequestBody } from './body';

export class LoginParams {
    public readonly email: string;
    public readonly password: string;

    constructor(fields: { email: string; password: string }) {
        this.email = parseEmail(fields.email);
        this.password = parsePassword(fields.password);
    }

    toRequestBody(): { email: string; password: string } {
        return { email: this.email, password: this.password };
    }

    static fromRequestBody(body: unknown): LoginParams {
        const obj = parseRequestBody(body, 'LoginParams');
        return new LoginParams({
            email: obj.email as string,
            password: obj.password as string,
        });
    }
}
