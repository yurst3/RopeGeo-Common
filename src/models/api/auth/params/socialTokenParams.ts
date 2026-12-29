import { parseNonEmptyString } from '../../../auth/fieldValidation';
import {
    parseSocialLoginProvider,
    type LoginProvider,
} from '../../../auth/loginProvider';
import { parseRequestBody } from './body';

export class SocialTokenParams {
    constructor(
        public readonly provider: LoginProvider,
        public readonly code: string,
        public readonly codeVerifier: string,
        public readonly redirectUri: string,
    ) {
        parseSocialLoginProvider(provider);
        parseNonEmptyString(code, 'code');
        parseNonEmptyString(codeVerifier, 'codeVerifier');
        parseNonEmptyString(redirectUri, 'redirectUri');
    }

    toRequestBody(): {
        provider: LoginProvider;
        code: string;
        codeVerifier: string;
        redirectUri: string;
    } {
        return {
            provider: this.provider,
            code: this.code,
            codeVerifier: this.codeVerifier,
            redirectUri: this.redirectUri,
        };
    }

    static fromRequestBody(body: unknown): SocialTokenParams {
        const obj = parseRequestBody(body, 'SocialTokenParams');
        return new SocialTokenParams(
            parseSocialLoginProvider(obj.provider),
            parseNonEmptyString(obj.code, 'code'),
            parseNonEmptyString(obj.codeVerifier, 'codeVerifier'),
            parseNonEmptyString(obj.redirectUri, 'redirectUri'),
        );
    }
}
