/** @jest-environment jsdom */

import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import '../../src/models/api/auth/results/registerAuthResultParsers';
import { ResultType } from '../../src/models/api/results/result';
import { Method, Service } from '../../src/components/RopeGeoDataLoader';
import { RopeGeoSubmissionLoader } from '../../src/components/RopeGeoSubmissionLoader';
import { RopeGeoHttpError } from '../../src/components/request/RopeGeoHttpError';
import type { RopeGeoAuthHandlers } from '../../src/components/request/ropeGeoRequest';
import { LoginParams } from '../../src/models/api/auth/params/loginParams';
import { AuthSession } from '../../src/models/auth/authSession';
import { NETWORK_REQUEST_TIMED_OUT_MESSAGE, NO_NETWORK_MESSAGE } from '../../src/helpers/network';
import { mockJsonResponse, requestUrl } from '../helpers/jestFetch';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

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

function handlers(): RopeGeoAuthHandlers {
    return {
        getAccessToken: async () => 'token',
        refreshSession: async () => false,
        onSignedOut: () => {},
        identityKey: USER_ID,
    };
}

function loginParams(): LoginParams {
    return new LoginParams({ email: 'a@b.co', password: 'Abcdef1!' });
}

function hangingFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
        );
    });
}

type Submit = (
    buildParams: () => LoginParams,
    pathParams?: Record<string, string>,
) => void;

type Args = {
    submit: Submit;
    pending: boolean;
    data: AuthSession | null;
    errors: Error | null;
    succeeded: boolean;
    timeoutCountdown: number | null;
    reset: () => void;
};

describe('RopeGeoSubmissionLoader', () => {
    const fetchMock = jest.fn<typeof fetch>();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as typeof fetch;
    });

    afterEach(() => {
        cleanup();
        jest.useRealTimers();
    });

    function renderLoader(props: {
        onlinePath?: string;
        isOnline?: boolean;
        concurrency?: 'ignore' | 'replace';
        timeoutAfterSeconds?: number;
        auth?: 'none' | 'required';
        onSuccess?: (result: AuthSession | null, params: LoginParams) => void;
        onError?: (error: Error, params: LoginParams | null) => void;
    }) {
        let latest: Args | undefined;
        render(
            <RopeGeoSubmissionLoader<LoginParams, AuthSession>
                service={Service.AUTH}
                method={Method.POST}
                onlinePath={props.onlinePath ?? '/auth/login'}
                auth={props.auth}
                authHandlers={props.auth === 'required' ? handlers() : undefined}
                isOnline={props.isOnline}
                concurrency={props.concurrency}
                timeoutAfterSeconds={props.timeoutAfterSeconds}
                onSuccess={props.onSuccess}
                onError={props.onError}
            >
                {(args) => {
                    latest = args as Args;
                    return null;
                }}
            </RopeGeoSubmissionLoader>,
        );
        return () => latest!;
    }

    it('sends nothing until submit, then reports success and reset', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        const onSuccess = jest.fn();
        const current = renderLoader({ onlinePath: '/auth/login/:step', onSuccess });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(current().pending).toBe(false);
        expect(current().succeeded).toBe(false);

        act(() => {
            current().submit(loginParams, { step: 'email' });
        });
        expect(current().pending).toBe(true);

        await waitFor(() => {
            expect(current().succeeded).toBe(true);
        });
        expect(current().data).toBeInstanceOf(AuthSession);
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(requestUrl(fetchMock.mock.calls[0]![0])).toContain('/auth/login/email');

        act(() => {
            current().reset();
        });
        expect(current().succeeded).toBe(false);
        expect(current().data).toBeNull();
        expect(current().errors).toBeNull();
    });

    it('reports validation errors without fetching', () => {
        const onError = jest.fn();
        const current = renderLoader({ onError });
        act(() => {
            current().submit(() => new LoginParams({ email: 'bad', password: 'weak' }));
        });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0]![1]).toBeNull();
        expect(current().errors).toBeInstanceOf(Error);
    });

    it('reports a non-Error throw from buildParams', () => {
        const onError = jest.fn();
        const current = renderLoader({ onError });
        act(() => {
            current().submit(() => {
                throw 'bad params';
            });
        });
        expect(fetchMock).not.toHaveBeenCalled();
        expect((onError.mock.calls[0]![0] as Error).message).toBe('bad params');
    });

    it('fails immediately when offline', () => {
        const onError = jest.fn();
        const current = renderLoader({ isOnline: false, onError });
        act(() => {
            current().submit(loginParams);
        });
        expect(fetchMock).not.toHaveBeenCalled();
        expect((onError.mock.calls[0]![0] as Error).message).toBe(NO_NETWORK_MESSAGE);
    });

    it('ignores a second tap and replaces an in-flight request when asked', async () => {
        let resolveFirst: ((value: Response) => void) | undefined;
        fetchMock
            .mockImplementationOnce(
                () =>
                    new Promise<Response>((resolve) => {
                        resolveFirst = resolve;
                    }),
            )
            .mockResolvedValueOnce(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        const onSuccess = jest.fn();
        const ignored = renderLoader({ onSuccess });
        act(() => {
            ignored().submit(loginParams);
            ignored().submit(loginParams);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await act(async () => {
            resolveFirst?.(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
            await Promise.resolve();
        });
        await waitFor(() => {
            expect(onSuccess).toHaveBeenCalledTimes(1);
        });

        cleanup();
        fetchMock.mockReset();
        fetchMock
            .mockImplementationOnce(
                (_input, init?: RequestInit) =>
                    new Promise<Response>((_resolve, reject) => {
                        init?.signal?.addEventListener(
                            'abort',
                            () => reject(new DOMException('Aborted', 'AbortError')),
                            { once: true },
                        );
                    }),
            )
            .mockResolvedValueOnce(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        const replaced = renderLoader({ concurrency: 'replace', onSuccess });
        act(() => {
            replaced().submit(loginParams);
            replaced().submit(loginParams);
        });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        await waitFor(() => {
            expect(replaced().succeeded).toBe(true);
        });
    });

    it('surfaces HTTP errors, network failures, and timeouts', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(false, 400, JSON.stringify({ message: 'bad', code: 'badRequest' })),
        );
        const onError = jest.fn();
        const current = renderLoader({ onError });
        act(() => {
            current().submit(loginParams);
        });
        await waitFor(() => {
            expect(onError).toHaveBeenCalledTimes(1);
        });
        expect(onError.mock.calls[0]![0]).toBeInstanceOf(RopeGeoHttpError);

        cleanup();
        onError.mockClear();
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
        const network = renderLoader({ onError });
        act(() => {
            network().submit(loginParams);
        });
        await waitFor(() => {
            expect(onError).toHaveBeenCalledTimes(1);
        });
        expect(onError.mock.calls[0]![0]).toBeInstanceOf(Error);

        cleanup();
        onError.mockClear();
        jest.useFakeTimers();
        fetchMock.mockImplementation((_input, init?: RequestInit) => {
            return new Promise<Response>((_resolve, reject) => {
                init?.signal?.addEventListener(
                    'abort',
                    () => reject(new DOMException('Aborted', 'AbortError')),
                    { once: true },
                );
            });
        });
        const timed = renderLoader({ timeoutAfterSeconds: 2, onError });
        act(() => {
            timed().submit(loginParams);
        });
        await waitFor(() => {
            expect(timed().timeoutCountdown).toBe(2);
        });
        await act(async () => {
            await jest.advanceTimersByTimeAsync(2_000);
        });
        await waitFor(() => {
            expect(timed().errors?.message).toBe(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
        });
    });

    it('sends Authorization when auth is required', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        const current = renderLoader({ auth: 'required' });
        act(() => {
            current().submit(loginParams);
        });
        await waitFor(() => {
            expect(current().succeeded).toBe(true);
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');
    });

    it('ignores abort after reset and formats a non-Error rejection', async () => {
        fetchMock.mockImplementation(hangingFetch);
        const current = renderLoader({});
        act(() => {
            current().submit(loginParams);
        });
        expect(current().pending).toBe(true);
        act(() => {
            current().reset();
        });
        expect(current().pending).toBe(false);
        await act(async () => {
            await Promise.resolve();
        });
        expect(current().errors).toBeNull();

        cleanup();
        const onError = jest.fn();
        fetchMock.mockRejectedValue('nope');
        const failed = renderLoader({ onError });
        act(() => {
            failed().submit(loginParams);
        });
        await waitFor(() => {
            expect(onError).toHaveBeenCalledTimes(1);
        });
        expect((onError.mock.calls[0]![0] as Error).message).toBe('nope');
    });

    it('does not call callbacks after unmount', async () => {
        let resolveFetch: ((value: Response) => void) | undefined;
        fetchMock.mockImplementation(
            () =>
                new Promise<Response>((resolve) => {
                    resolveFetch = resolve;
                }),
        );
        const onSuccess = jest.fn();
        const current = renderLoader({ onSuccess });
        act(() => {
            current().submit(loginParams);
        });
        cleanup();
        resolveFetch?.(mockJsonResponse(true, 200, JSON.stringify(sessionBody())));
        await act(async () => {
            await Promise.resolve();
        });
        expect(onSuccess).not.toHaveBeenCalled();
    });
});
