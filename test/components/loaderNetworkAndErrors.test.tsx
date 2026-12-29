/** @jest-environment jsdom */

import { TextDecoder, TextEncoder } from 'util';
import { describe, it, expect, jest, beforeEach, afterEach, beforeAll } from '@jest/globals';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { ResultType } from '../../src/models/api/results/result';
import '../../src/models/api/webscraper/results/ropewikiPageViewResult';
import '../../src/models/api/webscraper/results/ropewikiRegionPreviewsResult';
import '../../src/models/api/results/registerAllResultParsers';
import { RopewikiPageView } from '../../src/models/api/webscraper/endpoints/ropewikiPageView';
import { RegionPreviewsCursor } from '../../src/models/api/webscraper/params/cursors/regionPreviewsCursor';
import { RopewikiRegionPreviewsParams } from '../../src/models/api/webscraper/params/ropewikiRegionPreviewsParams';
import { RoutesParams } from '../../src/models/api/webscraper/params/routesParams';
import { CursorPaginationResultType } from '../../src/models/api/results/cursorPaginationResults';
import { RouteType } from '../../src/models/routes/routeType';
import {
    Method,
    RopeGeoDataLoader,
    Service,
} from '../../src/components/RopeGeoDataLoader';
import { RopeGeoPagedDataLoader } from '../../src/components/RopeGeoPagedDataLoader';
import { RopeGeoProgressDataLoader } from '../../src/components/RopeGeoProgressDataLoader';
import { RopeGeoHttpError } from '../../src/components/request/RopeGeoHttpError';
import type { RopeGeoAuthHandlers } from '../../src/components/request/ropeGeoRequest';
import {
    NETWORK_REQUEST_TIMED_OUT_MESSAGE,
    NO_NETWORK_MESSAGE,
} from '../../src/helpers/network';
import { mockJsonResponse, requestUrl } from '../helpers/jestFetch';
import {
    Method as IndexMethod,
    RopeGeoDataLoader as IndexDataLoader,
    RopeGeoHttpError as IndexHttpError,
    RopeGeoPagedDataLoader as IndexPagedLoader,
    RopeGeoProgressDataLoader as IndexProgressLoader,
    RopeGeoSubmissionLoader as IndexSubmissionLoader,
    SERVICE_BASE_URL,
    Service as IndexService,
    isRopeGeoHttpError,
    ropeGeoRequest,
} from '../../src/components';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function handlers(): RopeGeoAuthHandlers {
    return {
        getAccessToken: async () => 'token',
        refreshSession: async () => true,
        onSignedOut: () => {},
        identityKey: USER_ID,
    };
}

function pageViewResponseJson(name = 'Test Page'): Record<string, unknown> {
    return {
        resultType: ResultType.RopewikiPageView,
        result: {
            id: '550e8400-e29b-41d4-a716-446655440000',
            routeType: 'Canyon',
            pageViewType: 'ropewiki',
            fetchType: 'online',
            name,
            aka: [],
            url: 'https://ropewiki.com/page',
            quality: 4,
            userVotes: 10,
            regions: [{ id: 'r1', name: 'Region' }],
            difficulty: { technical: null, water: null, time: null, additionalRisk: null },
            permit: null,
            rappelCount: null,
            jumps: null,
            vehicle: null,
            rappelLongest: null,
            shuttleTime: null,
            overallLength: null,
            descentLength: null,
            exitLength: null,
            approachLength: null,
            overallTime: null,
            approachTime: null,
            descentTime: null,
            exitTime: null,
            approachElevGain: null,
            descentElevGain: null,
            exitElevGain: null,
            months: [],
            latestRevisionDate: '2024-01-01T00:00:00.000Z',
            bannerImage: null,
            betaSections: [],
            miniMap: null,
            coordinates: null,
        },
    };
}

function regionPreviewItem(id: string, name: string): Record<string, unknown> {
    return {
        previewType: 'region',
        id,
        name,
        parents: [],
        pageCount: 0,
        regionCount: 0,
        imageUrl: null,
        source: 'ropewiki',
    };
}

function previewsPage(
    items: Record<string, unknown>[],
    nextCursor: string | null,
): Record<string, unknown> {
    return {
        resultType: CursorPaginationResultType.RopewikiRegionPreviews,
        results: items,
        nextCursor,
    };
}

function routesPageJson(page: number, total: number, count: number): Record<string, unknown> {
    const results: Record<string, unknown>[] = [];
    for (let i = 0; i < count; i++) {
        const n = page * 10 + i;
        results.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [n, -n] },
            properties: {
                id: `00000000-0000-4000-8000-${String(1_000_000 + n).slice(1)}`,
                name: `p${page}-i${i}`,
                type: RouteType.Canyon,
            },
        });
    }
    return { resultType: 'route', page, total, results };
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

describe('component public exports', () => {
    it('re-exports loaders, request helpers, and service constants', () => {
        expect(IndexDataLoader).toBe(RopeGeoDataLoader);
        expect(IndexPagedLoader).toBe(RopeGeoPagedDataLoader);
        expect(IndexProgressLoader).toBe(RopeGeoProgressDataLoader);
        expect(IndexSubmissionLoader).toBeDefined();
        expect(IndexHttpError).toBe(RopeGeoHttpError);
        expect(IndexMethod.PATCH).toBe(Method.PATCH);
        expect(IndexService.AUTH).toBe(Service.AUTH);
        expect(SERVICE_BASE_URL.AUTH).toBe('https://api.auth.ropegeo.com');
        expect(typeof ropeGeoRequest).toBe('function');
        expect(isRopeGeoHttpError(new RopeGeoHttpError(401, 'unauthorized', 'Sign in required'))).toBe(
            true,
        );
    });
});

describe('RopeGeoDataLoader network and error branches', () => {
    const fetchMock = jest.fn<typeof fetch>();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as typeof fetch;
    });

    afterEach(() => {
        cleanup();
        jest.useRealTimers();
    });

    it('does not fetch while offline and skips reload until reconnect', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(pageViewResponseJson())));
        let latest: { data: RopewikiPageView | null; errors: Error | null; reload: () => void } | undefined;
        const view = (isOnline: boolean) => (
            <RopeGeoDataLoader<RopewikiPageView>
                service={Service.WEBSCRAPER}
                method={Method.GET}
                onlinePath="/ropewiki/page/:id"
                onlinePathParams={{ id: 'offline-id' }}
                isOnline={isOnline}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>
        );

        const rendered = render(view(false));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        expect(fetchMock).not.toHaveBeenCalled();
        act(() => {
            latest?.reload();
        });
        expect(fetchMock).not.toHaveBeenCalled();

        rendered.rerender(view(true));
        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(RopewikiPageView);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('keeps committed data on a clean reconnect and refetches after an offline query change', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(pageViewResponseJson())));
        let latest: { data: RopewikiPageView | null; errors: Error | null } | undefined;
        const view = (isOnline: boolean, query: string) => (
            <RopeGeoDataLoader<RopewikiPageView>
                service={Service.WEBSCRAPER}
                method={Method.GET}
                onlinePath="/ropewiki/page/:id"
                onlinePathParams={{ id: 'reconnect-id' }}
                queryParams={{ q: query }}
                isOnline={isOnline}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>
        );

        const rendered = render(view(true, 'one'));
        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(RopewikiPageView);
        });

        rendered.rerender(view(false, 'one'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        expect(latest?.data).toBeInstanceOf(RopewikiPageView);

        rendered.rerender(view(true, 'one'));
        await waitFor(() => {
            expect(latest?.errors).toBeNull();
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(latest?.data).toBeInstanceOf(RopewikiPageView);

        rendered.rerender(view(false, 'one'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(false, 'two'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(true, 'two'));
        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });
        expect(requestUrl(fetchMock.mock.calls[1]![0])).toContain('q=two');
    });

    it('clears data when the request key changes while offline', async () => {
        let latest: { data: RopewikiPageView | null; errors: Error | null } | undefined;
        const view = (id: string) => (
            <RopeGeoDataLoader<RopewikiPageView>
                service={Service.WEBSCRAPER}
                method={Method.GET}
                onlinePath="/ropewiki/page/:id"
                onlinePathParams={{ id }}
                isOnline={false}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>
        );
        const rendered = render(view('a'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view('b'));
        await waitFor(() => {
            expect(latest?.data).toBeNull();
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns 401 when auth is required without handlers, and sends PUT bodies', async () => {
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
        });
        expect(fetchMock).not.toHaveBeenCalled();

        cleanup();
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(pageViewResponseJson())));
        let putLatest: { data: RopewikiPageView | null } | undefined;
        render(
            <RopeGeoDataLoader<RopewikiPageView>
                service={Service.WEBSCRAPER}
                method={Method.PUT}
                onlinePath="/x"
                body={{ selected: true }}
            >
                {(args) => {
                    putLatest = args;
                    return null;
                }}
            </RopeGeoDataLoader>,
        );
        await waitFor(() => {
            expect(putLatest?.data).toBeInstanceOf(RopewikiPageView);
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect(init.method).toBe('PUT');
        expect(init.body).toBe(JSON.stringify({ selected: true }));
    });

    it('formats TypeError failures and keeps non-TypeError request errors', async () => {
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
            let latest: { errors: Error | null } | undefined;
            render(
                <RopeGeoDataLoader
                    service={Service.WEBSCRAPER}
                    method={Method.GET}
                    onlinePath="/x"
                >
                    {(args) => {
                        latest = args;
                        return null;
                    }}
                </RopeGeoDataLoader>,
            );
            await waitFor(() => {
                expect(latest?.errors).not.toBeNull();
            });

            cleanup();
            fetchMock.mockRejectedValueOnce(new Error('Unresolved path params in "/x/:id": id'));
            render(
                <RopeGeoDataLoader
                    service={Service.WEBSCRAPER}
                    method={Method.GET}
                    onlinePath="/x/:id"
                >
                    {(args) => {
                        latest = args;
                        return null;
                    }}
                </RopeGeoDataLoader>,
            );
            await waitFor(() => {
                expect(latest?.errors?.message).toContain('Unresolved path params');
            });
        } finally {
            errSpy.mockRestore();
        }
    });

    it('ignores abort on unmount and stringifies a non-object body in the reconnect key', async () => {
        fetchMock.mockImplementation(hangingFetch);
        const rendered = render(
            <RopeGeoDataLoader
                service={Service.WEBSCRAPER}
                method={Method.POST}
                onlinePath="/x"
                body={'raw' as unknown as object}
            >
                {() => null}
            </RopeGeoDataLoader>,
        );
        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(1);
        });
        rendered.unmount();
        await act(async () => {
            await Promise.resolve();
        });
    });

    it('refetches after reconnect when the previous online request failed', async () => {
        fetchMock
            .mockResolvedValueOnce(mockJsonResponse(false, 500, 'down'))
            .mockResolvedValueOnce(mockJsonResponse(true, 200, JSON.stringify(pageViewResponseJson())));
        let latest: { data: RopewikiPageView | null; errors: Error | null } | undefined;
        const view = (isOnline: boolean) => (
            <RopeGeoDataLoader<RopewikiPageView>
                service={Service.WEBSCRAPER}
                method={Method.GET}
                onlinePath="/x"
                isOnline={isOnline}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoDataLoader>
        );
        const rendered = render(view(true));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe('500 down');
        });
        rendered.rerender(view(false));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(true));
        await waitFor(() => {
            expect(latest?.data).toBeInstanceOf(RopewikiPageView);
        });
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
});

describe('RopeGeoPagedDataLoader network and error branches', () => {
    const fetchMock = jest.fn<typeof fetch>();

    beforeAll(() => {
        if (globalThis.TextEncoder === undefined) {
            Object.assign(globalThis, { TextEncoder, TextDecoder });
        }
    });

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as typeof fetch;
    });

    afterEach(() => {
        cleanup();
        jest.useRealTimers();
    });

    function renderPaged(props: {
        queryParams?: RopewikiRegionPreviewsParams;
        isOnline?: boolean;
        auth?: 'none' | 'required';
        timeoutAfterSeconds?: number;
        onRender: (args: {
            loadingNextPage: boolean;
            data: unknown[] | null;
            errors: Error | null;
            loadNextPage: () => void;
            morePages: boolean;
            timeoutCountdown: number | null;
            reload: () => void;
        }) => void;
    }) {
        return render(
            <RopeGeoPagedDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/ropewiki/region/:id/previews"
                onlinePathParams={{ id: 'region-uuid-0001' }}
                queryParams={props.queryParams ?? new RopewikiRegionPreviewsParams(10)}
                isOnline={props.isOnline}
                auth={props.auth}
                timeoutAfterSeconds={props.timeoutAfterSeconds}
            >
                {(args) => {
                    props.onRender(args);
                    return null;
                }}
            </RopeGeoPagedDataLoader>,
        );
    }

    it('does not fetch while offline, skips reload, and reconnects', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(true, 200, JSON.stringify(previewsPage([regionPreviewItem('r1', 'One')], null))),
        );
        let latest: { data: unknown[] | null; errors: Error | null; reload: () => void } | undefined;
        const rendered = renderPaged({
            isOnline: false,
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        act(() => {
            latest?.reload();
        });
        expect(fetchMock).not.toHaveBeenCalled();

        rendered.rerender(
            <RopeGeoPagedDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/ropewiki/region/:id/previews"
                onlinePathParams={{ id: 'region-uuid-0001' }}
                queryParams={new RopewikiRegionPreviewsParams(10)}
                isOnline={true}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoPagedDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.data).toHaveLength(1);
        });
    });

    it('keeps committed pages on a clean reconnect and refetches after an offline path change', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(true, 200, JSON.stringify(previewsPage([regionPreviewItem('r1', 'One')], null))),
        );
        let latest: { data: unknown[] | null; errors: Error | null } | undefined;
        const view = (isOnline: boolean, regionId: string) => (
            <RopeGeoPagedDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/ropewiki/region/:id/previews"
                onlinePathParams={{ id: regionId }}
                queryParams={new RopewikiRegionPreviewsParams(10)}
                isOnline={isOnline}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoPagedDataLoader>
        );
        const rendered = render(view(true, 'region-uuid-0001'));
        await waitFor(() => {
            expect(latest?.data).toHaveLength(1);
        });
        rendered.rerender(view(false, 'region-uuid-0001'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(true, 'region-uuid-0001'));
        await waitFor(() => {
            expect(latest?.errors).toBeNull();
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);

        rendered.rerender(view(false, 'region-uuid-0001'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(false, 'region-uuid-0002'));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(true, 'region-uuid-0002'));
        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });
        expect(requestUrl(fetchMock.mock.calls[1]![0])).toContain('/ropewiki/region/region-uuid-0002/previews');
    });

    it('returns 401 without handlers, treats an empty body as no rows, and ignores loadNextPage without a cursor', async () => {
        let latest:
            | {
                  data: unknown[] | null;
                  errors: Error | null;
                  loadNextPage: () => void;
                  morePages: boolean;
              }
            | undefined;
        renderPaged({
            auth: 'required',
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.errors).toBeInstanceOf(RopeGeoHttpError);
        });
        expect(fetchMock).not.toHaveBeenCalled();

        cleanup();
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, ''));
        renderPaged({
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.data).toEqual([]);
        });
        expect(latest?.morePages).toBe(false);
        act(() => {
            latest?.loadNextPage();
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('appends an empty next page, ignores a second in-flight load, and reports next-page failures', async () => {
        const cursor = new RegionPreviewsCursor(0.5, 'page', 'next-chunk');
        const nextEncoded = cursor.encodeBase64();
        fetchMock.mockImplementation((input) => {
            const url = requestUrl(input);
            if (!url.includes('cursor=')) {
                return Promise.resolve(
                    mockJsonResponse(
                        true,
                        200,
                        JSON.stringify(previewsPage([regionPreviewItem('a', 'First')], nextEncoded)),
                    ),
                );
            }
            return Promise.resolve(mockJsonResponse(true, 200, ''));
        });

        let latest:
            | {
                  loadingNextPage: boolean;
                  data: unknown[] | null;
                  errors: Error | null;
                  loadNextPage: () => void;
                  morePages: boolean;
              }
            | undefined;
        renderPaged({
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.morePages).toBe(true);
        });
        await act(async () => {
            latest?.loadNextPage();
            latest?.loadNextPage();
        });
        await waitFor(() => {
            expect(latest?.loadingNextPage).toBe(false);
        });
        expect(latest?.data).toHaveLength(1);
        expect(latest?.morePages).toBe(false);

        cleanup();
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            fetchMock.mockImplementation((input) => {
                const url = requestUrl(input);
                if (!url.includes('cursor=')) {
                    return Promise.resolve(
                        mockJsonResponse(
                            true,
                            200,
                            JSON.stringify(previewsPage([regionPreviewItem('keep', 'Kept')], nextEncoded)),
                        ),
                    );
                }
                return Promise.resolve(mockJsonResponse(true, 200, '{'));
            });
            renderPaged({
                onRender: (args) => {
                    latest = args;
                },
            });
            await waitFor(() => {
                expect(latest?.data).toHaveLength(1);
            });
            await act(async () => {
                latest?.loadNextPage();
            });
            await waitFor(() => {
                expect(latest?.errors?.message).toBe('Invalid JSON response');
            });
            expect(latest?.data).toHaveLength(1);

            cleanup();
            fetchMock.mockImplementation((input) => {
                const url = requestUrl(input);
                if (!url.includes('cursor=')) {
                    return Promise.resolve(
                        mockJsonResponse(
                            true,
                            200,
                            JSON.stringify(previewsPage([regionPreviewItem('keep', 'Kept')], nextEncoded)),
                        ),
                    );
                }
                return Promise.reject(new TypeError('Failed to fetch'));
            });
            renderPaged({
                onRender: (args) => {
                    latest = args;
                },
            });
            await waitFor(() => {
                expect(latest?.data).toHaveLength(1);
            });
            await act(async () => {
                latest?.loadNextPage();
            });
            await waitFor(() => {
                expect(latest?.errors).not.toBeNull();
            });
            expect(latest?.data).toHaveLength(1);
        } finally {
            errSpy.mockRestore();
        }
    });

    it('times out the first page and a later page', async () => {
        jest.useFakeTimers();
        fetchMock.mockImplementation(hangingFetch);
        let latest: { errors: Error | null; timeoutCountdown: number | null } | undefined;
        renderPaged({
            timeoutAfterSeconds: 2,
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.timeoutCountdown).toBe(2);
        });
        await act(async () => {
            await jest.advanceTimersByTimeAsync(2_000);
        });
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
        });

        cleanup();
        jest.useRealTimers();
        const cursor = new RegionPreviewsCursor(0.5, 'page', 'next-chunk');
        fetchMock.mockImplementation((input, init) => {
            const url = requestUrl(input);
            if (!url.includes('cursor=')) {
                return Promise.resolve(
                    mockJsonResponse(
                        true,
                        200,
                        JSON.stringify(
                            previewsPage([regionPreviewItem('a', 'First')], cursor.encodeBase64()),
                        ),
                    ),
                );
            }
            return hangingFetch(input, init);
        });
        let next:
            | {
                  data: unknown[] | null;
                  errors: Error | null;
                  loadNextPage: () => void;
                  morePages: boolean;
                  loadingNextPage: boolean;
              }
            | undefined;
        renderPaged({
            timeoutAfterSeconds: 2,
            onRender: (args) => {
                next = args;
            },
        });
        await waitFor(() => {
            expect(next?.morePages).toBe(true);
        });
        jest.useFakeTimers();
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            await act(async () => {
                next?.loadNextPage();
            });
            await act(async () => {
                await jest.advanceTimersByTimeAsync(2_000);
            });
            await waitFor(() => {
                expect(next?.errors?.message).toBe(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
            });
            expect(next?.data).toHaveLength(1);
        } finally {
            errSpy.mockRestore();
        }
    });

    it('skips loadNextPage while offline and formats a first-page TypeError', async () => {
        const cursor = new RegionPreviewsCursor(0.5, 'page', 'next-chunk');
        fetchMock.mockResolvedValue(
            mockJsonResponse(
                true,
                200,
                JSON.stringify(previewsPage([regionPreviewItem('a', 'First')], cursor.encodeBase64())),
            ),
        );
        let latest:
            | {
                  data: unknown[] | null;
                  errors: Error | null;
                  loadNextPage: () => void;
                  morePages: boolean;
              }
            | undefined;
        const view = (isOnline: boolean) => (
            <RopeGeoPagedDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/ropewiki/region/:id/previews"
                onlinePathParams={{ id: 'region-uuid-0001' }}
                queryParams={new RopewikiRegionPreviewsParams(10)}
                isOnline={isOnline}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoPagedDataLoader>
        );
        const rendered = render(view(true));
        await waitFor(() => {
            expect(latest?.morePages).toBe(true);
        });
        rendered.rerender(view(false));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        act(() => {
            latest?.loadNextPage();
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);

        cleanup();
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
            renderPaged({
                onRender: (args) => {
                    latest = args;
                },
            });
            await waitFor(() => {
                expect(latest?.errors).not.toBeNull();
            });
            expect(latest?.data).toBeNull();
        } finally {
            errSpy.mockRestore();
        }
    });

    it('sends Authorization when auth is required', async () => {
        fetchMock.mockResolvedValue(
            mockJsonResponse(true, 200, JSON.stringify(previewsPage([regionPreviewItem('r1', 'One')], null))),
        );
        let latest: { data: unknown[] | null } | undefined;
        render(
            <RopeGeoPagedDataLoader
                service={Service.AUTH}
                onlinePath="/users/search"
                queryParams={new RopewikiRegionPreviewsParams(10)}
                auth="required"
                authHandlers={handlers()}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoPagedDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.data).toHaveLength(1);
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');
    });

    it('clears paging state when the request key changes while offline', async () => {
        let latest: { data: unknown[] | null; errors: Error | null } | undefined;
        const view = (limit: number) => (
            <RopeGeoPagedDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/ropewiki/region/:id/previews"
                onlinePathParams={{ id: 'region-uuid-0001' }}
                queryParams={new RopewikiRegionPreviewsParams(limit)}
                isOnline={false}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoPagedDataLoader>
        );
        const rendered = render(view(10));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(5));
        await waitFor(() => {
            expect(latest?.data).toBeNull();
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
    });
});

describe('RopeGeoProgressDataLoader network and error branches', () => {
    const fetchMock = jest.fn<typeof fetch>();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as typeof fetch;
    });

    afterEach(() => {
        cleanup();
        jest.useRealTimers();
    });

    function renderProgress(props: {
        queryParams?: RoutesParams;
        isOnline?: boolean;
        auth?: 'none' | 'required';
        timeoutAfterSeconds?: number;
        onRender: (args: {
            received: number;
            total: number | null;
            data: unknown[] | null;
            errors: Error | null;
            timeoutCountdown: number | null;
            reload: () => void;
        }) => void;
    }) {
        return render(
            <RopeGeoProgressDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/routes"
                queryParams={props.queryParams ?? new RoutesParams({ region: null, limit: 10, page: 1 })}
                isOnline={props.isOnline}
                auth={props.auth}
                timeoutAfterSeconds={props.timeoutAfterSeconds}
            >
                {(args) => {
                    props.onRender(args);
                    return null;
                }}
            </RopeGeoProgressDataLoader>,
        );
    }

    it('does not fetch while offline, skips reload, and reconnects', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(routesPageJson(1, 2, 2))));
        let latest: { data: unknown[] | null; errors: Error | null; reload: () => void } | undefined;
        const rendered = renderProgress({
            isOnline: false,
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        act(() => {
            latest?.reload();
        });
        expect(fetchMock).not.toHaveBeenCalled();

        rendered.rerender(
            <RopeGeoProgressDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/routes"
                queryParams={new RoutesParams({ region: null, limit: 10, page: 1 })}
                isOnline={true}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoProgressDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.data).toHaveLength(2);
        });
    });

    it('keeps committed pages on a clean reconnect and refetches after an offline filter change', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(routesPageJson(1, 2, 2))));
        let latest: { data: unknown[] | null; errors: Error | null } | undefined;
        const view = (isOnline: boolean, canyonOnly: boolean) => (
            <RopeGeoProgressDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/routes"
                queryParams={
                    new RoutesParams({
                        region: null,
                        limit: 10,
                        page: 1,
                        routeTypes: canyonOnly ? [RouteType.Canyon] : null,
                    })
                }
                isOnline={isOnline}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoProgressDataLoader>
        );
        const rendered = render(view(true, false));
        await waitFor(() => {
            expect(latest?.data).toHaveLength(2);
        });
        rendered.rerender(view(false, false));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(true, false));
        await waitFor(() => {
            expect(latest?.errors).toBeNull();
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);

        rendered.rerender(view(false, false));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(false, true));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(true, true));
        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });
        expect(requestUrl(fetchMock.mock.calls[1]![0])).toContain('route-types=');
    });

    it('returns 401 without handlers and unwraps a data wrapper', async () => {
        let latest: { data: unknown[] | null; errors: Error | null } | undefined;
        renderProgress({
            auth: 'required',
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.errors).toBeInstanceOf(RopeGeoHttpError);
        });
        expect(fetchMock).not.toHaveBeenCalled();

        cleanup();
        fetchMock.mockResolvedValue(
            mockJsonResponse(true, 200, JSON.stringify({ data: routesPageJson(1, 1, 1) })),
        );
        renderProgress({
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.data).toHaveLength(1);
        });
    });

    it('sets errors for an empty body, invalid JSON, and a first-page HTTP failure', async () => {
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            fetchMock.mockResolvedValue(mockJsonResponse(true, 200, ''));
            let latest: { data: unknown[] | null; errors: Error | null } | undefined;
            renderProgress({
                onRender: (args) => {
                    latest = args;
                },
            });
            await waitFor(() => {
                expect(latest?.errors?.message).toBe('Empty response body');
            });
            expect(latest?.data).toBeNull();

            cleanup();
            fetchMock.mockResolvedValue(mockJsonResponse(true, 200, '{'));
            renderProgress({
                onRender: (args) => {
                    latest = args;
                },
            });
            await waitFor(() => {
                expect(latest?.errors).not.toBeNull();
            });

            cleanup();
            fetchMock.mockResolvedValue(mockJsonResponse(false, 503, 'down'));
            renderProgress({
                timeoutAfterSeconds: 5,
                onRender: (args) => {
                    latest = args;
                },
            });
            await waitFor(() => {
                expect(latest?.errors?.message).toBe('503 down');
            });
        } finally {
            errSpy.mockRestore();
        }
    });

    it('stops when the first page already satisfies total', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(routesPageJson(1, 2, 2))));
        let latest: { data: unknown[] | null; received: number; total: number | null } | undefined;
        renderProgress({
            queryParams: new RoutesParams({ region: null, limit: 2, page: 1 }),
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.data).toHaveLength(2);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(latest?.received).toBe(2);
        expect(latest?.total).toBe(2);
    });

    it('times out the first page and a later page', async () => {
        jest.useFakeTimers();
        fetchMock.mockImplementation(hangingFetch);
        let latest: { errors: Error | null; timeoutCountdown: number | null } | undefined;
        renderProgress({
            timeoutAfterSeconds: 2,
            onRender: (args) => {
                latest = args;
            },
        });
        await waitFor(() => {
            expect(latest?.timeoutCountdown).toBe(2);
        });
        await act(async () => {
            await jest.advanceTimersByTimeAsync(2_000);
        });
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
        });

        cleanup();
        fetchMock.mockReset();
        jest.useFakeTimers();
        fetchMock.mockImplementation((input, init) => {
            const url = new URL(requestUrl(input));
            const page = Number(url.searchParams.get('page') ?? '1');
            if (page === 1) {
                return Promise.resolve(mockJsonResponse(true, 200, JSON.stringify(routesPageJson(1, 4, 2))));
            }
            return hangingFetch(input, init);
        });
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            let later: { errors: Error | null; data: unknown[] | null } | undefined;
            renderProgress({
                queryParams: new RoutesParams({ region: null, limit: 2, page: 1 }),
                timeoutAfterSeconds: 2,
                onRender: (args) => {
                    later = args;
                },
            });
            await waitFor(() => {
                expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
            });
            await act(async () => {
                await jest.advanceTimersByTimeAsync(2_000);
            });
            await waitFor(() => {
                expect(later?.errors?.message).toBe(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
            });
            expect(later?.data).toBeNull();
        } finally {
            errSpy.mockRestore();
        }
    });

    it('clears progress when the request key changes while offline', async () => {
        let latest: { data: unknown[] | null; errors: Error | null; received: number } | undefined;
        const view = (limit: number) => (
            <RopeGeoProgressDataLoader
                service={Service.WEBSCRAPER}
                onlinePath="/routes"
                queryParams={new RoutesParams({ region: null, limit, page: 1 })}
                isOnline={false}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoProgressDataLoader>
        );
        const rendered = render(view(10));
        await waitFor(() => {
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
        rendered.rerender(view(5));
        await waitFor(() => {
            expect(latest?.data).toBeNull();
            expect(latest?.received).toBe(0);
            expect(latest?.errors?.message).toBe(NO_NETWORK_MESSAGE);
        });
    });

    it('sends Authorization when auth is required', async () => {
        fetchMock.mockResolvedValue(mockJsonResponse(true, 200, JSON.stringify(routesPageJson(1, 1, 1))));
        let latest: { data: unknown[] | null } | undefined;
        render(
            <RopeGeoProgressDataLoader
                service={Service.AUTH}
                onlinePath="/routes"
                queryParams={new RoutesParams({ region: null, limit: 10, page: 1 })}
                auth="required"
                authHandlers={handlers()}
            >
                {(args) => {
                    latest = args;
                    return null;
                }}
            </RopeGeoProgressDataLoader>,
        );
        await waitFor(() => {
            expect(latest?.data).toHaveLength(1);
        });
        const init = fetchMock.mock.calls[0]![1] as RequestInit;
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');
    });
});
