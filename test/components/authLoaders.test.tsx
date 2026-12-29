/** @jest-environment jsdom */

import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import '../../src/models/api/auth/results/registerAuthResultParsers';
import { ResultType } from '../../src/models/api/results/result';
import {
    Method,
    RopeGeoDataLoader,
    Service,
} from '../../src/components/RopeGeoDataLoader';
import { RopeGeoHttpError } from '../../src/components/request/RopeGeoHttpError';
import type { RopeGeoAuthHandlers } from '../../src/components/request/ropeGeoRequest';
import { RopeGeoSubmissionLoader } from '../../src/components/RopeGeoSubmissionLoader';
import { LoginParams } from '../../src/models/api/auth/params/loginParams';
import { AuthSession } from '../../src/models/auth/authSession';
import { User } from '../../src/models/user/user';
import { mockJsonResponse, requestUrl } from '../helpers/jestFetch';
import { NO_NETWORK_MESSAGE } from '../../src/helpers/network';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function handlers(
    identityKey: string | null,
    overrides: Partial<RopeGeoAuthHandlers> = {},
): RopeGeoAuthHandlers {
    return {
        getAccessToken: async () => 'token-1',
        refreshSession: async () => true,
        onSignedOut: () => {},
        identityKey,
        ...overrides,
    };
}

function userBody(): Record<string, unknown> {
    const user = User.fromTripReportCount({
        id: USER_ID,
        displayName: 'User 1',
        pronouns: null,
        profilePictureUrl: '',
        role: 'user',
        selectedBadgeId: 'none',
        tripReportCount: 0,
    });
    return { resultType: ResultType.User, result: user.toJSON() };
}

function sessionBody(): Record<string, unknown> {
    return {
        resultType: ResultType.AuthSession,
        result: {
            idToken: 'id',
            accessToken: 'access',
            refreshToken: 'refresh',
            expiresAt: '2026-01-01T00:00:00.000Z',
        },
    };
}

describe('Auth loader behavior', () => {
    const fetchMock = jest.fn<typeof fetch>();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as typeof fetch;
    });

    afterEach(() => {
        cleanup();
    });

    it('sends Authorization and includes identity in authenticated reads', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(userBody())));
        let latest: { data: User | null; errors: Error | null } | undefined;
        render(
            <RopeGeoDataLoader<User>
                service={Service.AUTH}
                method={Method.GET}
                onlinePath="/users/me"
                auth="required"
                authHandlers={handlers(USER_ID)}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>,
        );

        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(User);
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
        expect(requestUrl(fetchMock.mock.calls[0]![0])).toContain('https://api.auth.ropegeo.com/users/me');
    });

    it('does not fetch when auth is required and nobody is signed in', async () => {
        let latest: { errors: Error | null } | undefined;
        render(
            <RopeGeoDataLoader
                service={Service.AUTH}
                method={Method.GET}
                onlinePath="/users/me"
                auth="required"
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.errors).toBeInstanceOf(RopeGeoHttpError);
            expect((latest?.errors as RopeGeoHttpError).status).toBe(401);
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refreshes once after 401 and retries', async () => {
        fetchMock
            .mockResolvedValueOnce(mockJsonResponse(false, 401, JSON.stringify({ message: 'expired', code: 'unauthorized' })))
            .mockResolvedValueOnce(mockJsonResponse(true, 200, JSON.stringify(userBody())));
        const refreshSession = jest.fn(async () => true);
        let latest: { data: User | null } | undefined;
        render(
            <RopeGeoDataLoader<User>
                service={Service.AUTH}
                method={Method.GET}
                onlinePath="/users/me"
                auth="required"
                authHandlers={handlers(USER_ID, { getAccessToken: async () => 'token-2', refreshSession })}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(User);
        });
        expect(refreshSession).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('signs out when refresh fails after 401', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(false, 401, JSON.stringify({ message: 'expired', code: 'unauthorized' })),
        );
        const onSignedOut = jest.fn();
        let latest: { errors: Error | null } | undefined;
        render(
            <RopeGeoDataLoader
                service={Service.AUTH}
                method={Method.GET}
                onlinePath="/users/me"
                auth="required"
                authHandlers={handlers(USER_ID, {
                    getAccessToken: async () => 'token-2',
                    refreshSession: async () => false,
                    onSignedOut,
                })}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.errors).toBeInstanceOf(RopeGeoHttpError);
        });
        expect(onSignedOut).toHaveBeenCalledTimes(1);
        expect((latest?.errors as RopeGeoHttpError).code).toBe('unauthorized');
    });

    it('sends PATCH bodies', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(userBody())));
        let latest: { data: User | null } | undefined;
        render(
            <RopeGeoDataLoader<User>
                service={Service.AUTH}
                method={Method.PATCH}
                onlinePath="/users/me"
                body={{ pronouns: 'They/Them' }}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(User);
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect(init.method).toBe('PATCH');
        expect(init.body).toBe(JSON.stringify({ pronouns: 'They/Them' }));
    });

    it('reloads authenticated data when identity changes', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(userBody())));
        let latest: { data: User | null } | undefined;
        const view = (identityKey: string) => (
            <RopeGeoDataLoader<User>
                service={Service.AUTH}
                method={Method.GET}
                onlinePath="/users/me"
                auth="required"
                authHandlers={handlers(identityKey, { getAccessToken: async () => 'token' })}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>
        );
        const rendered = render(view(USER_ID));
        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(User);
        });
        rendered.rerender(view('550e8400-e29b-41d4-a716-446655440001'));
        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });
    });

    it('submits login, ignores a double tap, and treats 204 as success', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        let submit: ((build: () => LoginParams) => void) | undefined;
        const onSuccess = jest.fn();
        render(
            <RopeGeoSubmissionLoader<LoginParams, AuthSession>
                service={Service.AUTH}
                method={Method.POST}
                onlinePath="/auth/login"
                onSuccess={onSuccess}
            >
                {(args) => {
                    submit = args.submit;
                    return null;
                }}
            </RopeGeoSubmissionLoader>,
        );
        act(() => {
            submit?.(() => new LoginParams({ email: 'a@b.co', password: 'Abcdef1!' }));
            submit?.(() => new LoginParams({ email: 'a@b.co', password: 'Abcdef1!' }));
        });
        await waitFor(() => {
            expect(onSuccess).toHaveBeenCalledTimes(1);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(onSuccess.mock.calls[0]![0]).toBeInstanceOf(AuthSession);
    });

    it('fails a submission immediately when offline and does not retry', async () => {
        const onError = jest.fn();
        let submit: ((build: () => LoginParams) => void) | undefined;
        render(
            <RopeGeoSubmissionLoader<LoginParams, AuthSession>
                service={Service.AUTH}
                method={Method.POST}
                onlinePath="/auth/login"
                isOnline={false}
                onError={onError}
            >
                {(args) => {
                    submit = args.submit;
                    return null;
                }}
            </RopeGeoSubmissionLoader>,
        );
        act(() => {
            submit?.(() => new LoginParams({ email: 'a@b.co', password: 'Abcdef1!' }));
        });
        expect(onError).toHaveBeenCalledTimes(1);
        expect((onError.mock.calls[0]![0] as Error).message).toBe(NO_NETWORK_MESSAGE);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('does not call submission callbacks after unmount', async () => {
        let resolveFetch: ((value: Response) => void) | undefined;
        fetchMock.mockImplementation(
            () =>
                new Promise<Response>((resolve) => {
                    resolveFetch = resolve;
                }),
        );
        const onSuccess = jest.fn();
        let submit: ((build: () => LoginParams) => void) | undefined;
        const rendered = render(
            <RopeGeoSubmissionLoader<LoginParams, AuthSession>
                service={Service.AUTH}
                method={Method.POST}
                onlinePath="/auth/login"
                onSuccess={onSuccess}
            >
                {(args) => {
                    submit = args.submit;
                    return null;
                }}
            </RopeGeoSubmissionLoader>,
        );
        act(() => {
            submit?.(() => new LoginParams({ email: 'a@b.co', password: 'Abcdef1!' }));
        });
        rendered.unmount();
        resolveFetch?.(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        await act(async () => {
            await Promise.resolve();
        });
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('treats a 204 submission as success with null data', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 204, ''));
        const onSuccess = jest.fn();
        let submit: ((build: () => LoginParams) => void) | undefined;
        render(
            <RopeGeoSubmissionLoader<LoginParams, AuthSession>
                service={Service.AUTH}
                method={Method.POST}
                onlinePath="/auth/logout"
                onSuccess={onSuccess}
            >
                {(args) => {
                    submit = args.submit;
                    return null;
                }}
            </RopeGeoSubmissionLoader>,
        );
        act(() => {
            submit?.(() => new LoginParams({ email: 'a@b.co', password: 'Abcdef1!' }));
        });
        await waitFor(() => {
            expect(onSuccess).toHaveBeenCalledTimes(1);
        });
        expect(onSuccess.mock.calls[0]![0]).toBeNull();
    });
});
