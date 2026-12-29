import { parseEmail, requireObject } from '../auth/fieldValidation';
import { parseLoginProvider, type LoginProvider } from '../auth/loginProvider';

export type AccountInfoJson = {
    email: string;
    emailVerified: boolean;
    linkedProviders: LoginProvider[];
};

export class AccountInfo {
    constructor(
        public readonly email: string,
        public readonly emailVerified: boolean,
        public readonly linkedProviders: readonly LoginProvider[],
    ) {
        parseEmail(email);
        if (typeof emailVerified !== 'boolean') {
            throw new Error('emailVerified must be a boolean');
        }
        if (!Array.isArray(linkedProviders)) {
            throw new Error('linkedProviders must be an array');
        }
        const seen = new Set<string>();
        for (const provider of linkedProviders) {
            parseLoginProvider(provider);
            if (seen.has(provider)) {
                throw new Error(`linkedProviders contains duplicate ${provider}`);
            }
            seen.add(provider);
        }
    }

    toJSON(): AccountInfoJson {
        return {
            email: this.email,
            emailVerified: this.emailVerified,
            linkedProviders: [...this.linkedProviders],
        };
    }

    static fromJSON(value: unknown): AccountInfo {
        const obj = requireObject(value, 'AccountInfo');
        if (!Array.isArray(obj.linkedProviders)) {
            throw new Error('AccountInfo.linkedProviders must be an array');
        }
        return new AccountInfo(
            parseEmail(obj.email),
            obj.emailVerified as boolean,
            obj.linkedProviders.map((provider) => parseLoginProvider(provider)),
        );
    }

    static fromResult(value: unknown): AccountInfo {
        return AccountInfo.fromJSON(value);
    }
}
