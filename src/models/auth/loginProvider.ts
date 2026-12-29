export const LoginProvider = {
    Apple: 'apple',
    Google: 'google',
    Facebook: 'facebook',
    Email: 'email',
} as const;
export type LoginProvider = (typeof LoginProvider)[keyof typeof LoginProvider];

export const LOGIN_PROVIDERS: readonly LoginProvider[] = [
    LoginProvider.Apple,
    LoginProvider.Google,
    LoginProvider.Facebook,
    LoginProvider.Email,
];

export const SOCIAL_LOGIN_PROVIDERS: readonly LoginProvider[] = [
    LoginProvider.Apple,
    LoginProvider.Google,
    LoginProvider.Facebook,
];

export function isLoginProvider(value: unknown): value is LoginProvider {
    return typeof value === 'string' && (LOGIN_PROVIDERS as readonly string[]).includes(value);
}

export function parseLoginProvider(value: unknown): LoginProvider {
    if (!isLoginProvider(value)) {
        throw new Error(
            `Login provider must be one of [${LOGIN_PROVIDERS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value;
}

export function isSocialLoginProvider(value: unknown): value is LoginProvider {
    return typeof value === 'string' && (SOCIAL_LOGIN_PROVIDERS as readonly string[]).includes(value);
}

export function parseSocialLoginProvider(value: unknown): LoginProvider {
    if (!isSocialLoginProvider(value)) {
        throw new Error(
            `Social login provider must be one of [${SOCIAL_LOGIN_PROVIDERS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value;
}
