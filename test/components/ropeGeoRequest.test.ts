import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import '../../src/models/api/auth/results/registerAuthResultParsers';
import { ResultType } from '../../src/models/api/results/result';
import { AuthSession } from '../../src/models/auth/authSession';
import { Method, Service } from '../../src/components/request/service';
import { RopeGeoHttpError } from '../../src/components/request/RopeGeoHttpError';
import {
    buildUrl,
    resolvePath,
    ropeGeoRequest,
    type RopeGeoAuthHandlers,
} from '../../src/components/request/ropeGeoRequest';
import { mockJsonResponse } from '../helpers/jestFetch';

function handlers(overrides: Partial<RopeGeoAuthHandlers> = {}): RopeGeoAuthHandlers {
    return {
        getAccessToken: async () => 'token',
        refreshSession: async () => true,
        onSignedOut: () => {},
        identityKey: '550e8400-e29b-41d4-a716-446655440000',
        ...overrides,
    };
}

describe('ropeGeoRequest', () => {
    const fetchMock = jest.fn<typeof fetch>();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as typeof fetch;
    });

    it('builds URLs and rejects unresolved path params', () => {
        expect(
            buildUrl('https://api.auth.ropegeo.com', '/users/:userId', { userId: 'abc' }, {
                displayName: 'User',
                empty: '',
                missing: undefined,
            }),
        ).toBe('https://api.auth.ropegeo.com/users/abc?displayName=User');
        expect(resolvePath('/users/me')).toBe('/users/me');
        expect(() => resolvePath('/users/:userId')).toThrow('Unresolved path params');
        expect(
            buildUrl('https://api.webscraper.ropegeo.com', '/search', undefined, {
                toQueryString: () => 'limit=2&cursor=abc',
            }),
        ).toBe('https://api.webscraper.ropegeo.com/search?limit=2&cursor=abc');
        expect(
            buildUrl('https://api.webscraper.ropegeo.com', '/search', undefined, {
                toQueryString: () => '?limit=2',
            }),
        ).toBe('https://api.webscraper.ropegeo.com/search?limit=2');
    });

    it('parses a Result body and omits a body on GET and DELETE', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(
                true,
                200,
                JSON.stringify({
                    resultType: ResultType.AuthSession,
                    result: {
                        idToken: 'id',
                        accessToken: 'access',
                        refreshToken: 'refresh',
                        expiresAt: '2026-01-01T00:00:00.000Z',
                    },
                }),
            ),
        );
        const result = await ropeGeoRequest<AuthSession>({
            service: Service.AUTH,
            method: Method.DELETE,
            onlinePath: '/users/me',
            body: { ignored: true },
        });
        expect(result.data).toBeInstanceOf(AuthSession);
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect(init.body).toBeUndefined();
        expect(init.method).toBe('DELETE');
    });

    it('sends PUT and PATCH bodies and attaches a bearer token', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 204, ''));
        await ropeGeoRequest({
            service: Service.AUTH,
            method: Method.PUT,
            onlinePath: '/users/me',
            body: { selectedBadgeId: 'none' },
            auth: 'required',
            authHandlers: handlers(),
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect(init.method).toBe('PUT');
        expect(init.body).toBe(JSON.stringify({ selectedBadgeId: 'none' }));
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');
    });

    it('rejects required auth without handlers or a token', async () => {
        await expect(
            ropeGeoRequest({
                service: Service.AUTH,
                method: Method.GET,
                onlinePath: '/users/me',
                auth: 'required',
            }),
        ).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
        await expect(
            ropeGeoRequest({
                service: Service.AUTH,
                method: Method.GET,
                onlinePath: '/users/me',
                auth: 'required',
                authHandlers: handlers({ getAccessToken: async () => '' }),
            }),
        ).rejects.toBeInstanceOf(RopeGeoHttpError);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('retries once after 401 and signs out when refresh fails', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(false, 401, JSON.stringify({ message: 'expired', code: 'unauthorized' })),
        );
        const onSignedOut = jest.fn();
        await expect(
            ropeGeoRequest({
                service: Service.AUTH,
                method: Method.GET,
                onlinePath: '/users/me',
                auth: 'required',
                authHandlers: handlers({ refreshSession: async () => false, onSignedOut }),
            }),
        ).rejects.toMatchObject({ status: 401, message: 'expired' });
        expect(onSignedOut).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        fetchMock.mockReset();
        fetchMock
            .mockResolvedValueOnce(mockJsonResponse(false, 401, 'expired'))
            .mockResolvedValueOnce(mockJsonResponse(true, 200, ''));
        const refreshed = await ropeGeoRequest({
            service: Service.AUTH,
            method: Method.PATCH,
            onlinePath: '/users/me',
            body: { pronouns: null },
            auth: 'required',
            authHandlers: handlers(),
        });
        expect(refreshed.data).toBeNull();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('unwraps data wrappers, reports empty bodies, and rejects bad JSON', async () => {
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            fetchMock.mockResolvedValueOnce(
                mockJsonResponse(true, 200, JSON.stringify({ data: { kept: true } })),
            );
            const unwrapped = await ropeGeoRequest<{ kept: boolean }>({
                service: Service.WEBSCRAPER,
                method: Method.GET,
                onlinePath: '/wrapped',
                unwrapData: true,
                parseBody: (raw) => raw,
            });
            expect(unwrapped.data).toEqual({ kept: true });

            fetchMock.mockResolvedValueOnce(
                mockJsonResponse(true, 200, JSON.stringify({ data: null, kept: true })),
            );
            const keptRaw = await ropeGeoRequest<{ data: null; kept: boolean }>({
                service: Service.WEBSCRAPER,
                method: Method.GET,
                onlinePath: '/wrapped-null',
                unwrapData: true,
                parseBody: (raw) => raw,
            });
            expect(keptRaw.data).toEqual({ data: null, kept: true });

            fetchMock.mockResolvedValueOnce(mockJsonResponse(true, 200, ''));
            await expect(
                ropeGeoRequest({
                    service: Service.WEBSCRAPER,
                    method: Method.GET,
                    onlinePath: '/empty',
                    emptyBodyIsError: true,
                }),
            ).rejects.toThrow('Empty response body');

            fetchMock.mockResolvedValueOnce(mockJsonResponse(true, 200, '{'));
            await expect(
                ropeGeoRequest({
                    service: Service.WEBSCRAPER,
                    method: Method.GET,
                    onlinePath: '/bad',
                }),
            ).rejects.toThrow();

            const parseSpy = jest.spyOn(JSON, 'parse').mockImplementation(() => {
                throw 'not-an-error';
            });
            try {
                fetchMock.mockResolvedValueOnce(mockJsonResponse(true, 200, '{"ok":true}'));
                await expect(
                    ropeGeoRequest({
                        service: Service.WEBSCRAPER,
                        method: Method.GET,
                        onlinePath: '/bad-non-error',
                    }),
                ).rejects.toThrow('Invalid JSON response');
            } finally {
                parseSpy.mockRestore();
            }

            fetchMock.mockResolvedValueOnce(mockJsonResponse(true, 200, JSON.stringify({ nope: true })));
            await expect(
                ropeGeoRequest({
                    service: Service.WEBSCRAPER,
                    method: Method.GET,
                    onlinePath: '/shape',
                    parseBody: () => {
                        throw { reason: 'bad shape' };
                    },
                }),
            ).rejects.toThrow('Invalid JSON response');
        } finally {
            errSpy.mockRestore();
        }
    });

    it('maps a plain HTTP failure to RopeGeoHttpError', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(false, 404, 'missing'));
        await expect(
            ropeGeoRequest({
                service: Service.WEBSCRAPER,
                method: Method.GET,
                onlinePath: '/missing',
            }),
        ).rejects.toMatchObject({ status: 404, code: '404', message: '404 missing' });

        fetchMock.mockResolvedValue({
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
            text: () => Promise.resolve(''),
        } as Response);
        await expect(
            ropeGeoRequest({
                service: Service.WEBSCRAPER,
                method: Method.GET,
                onlinePath: '/status-text',
            }),
        ).rejects.toMatchObject({ status: 500, message: '500 Internal Server Error' });
    });
});
