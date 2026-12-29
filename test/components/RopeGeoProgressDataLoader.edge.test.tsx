/** @jest-environment jsdom */

import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { cleanup, render, waitFor } from '@testing-library/react';
import '../../src/models/api/results/registerAllResultParsers';
import { RoutesParams } from '../../src/models/api/webscraper/params/routesParams';
import { RopeGeoProgressDataLoader } from '../../src/components/RopeGeoProgressDataLoader';
import { Service } from '../../src/components/RopeGeoDataLoader';
import { ropeGeoRequest } from '../../src/components/request/ropeGeoRequest';
import { mergeParentSignalWithDeadline } from '../../src/helpers/network';
import { NETWORK_REQUEST_TIMED_OUT_MESSAGE } from '../../src/helpers/network';

jest.mock('../../src/components/request/ropeGeoRequest', () => {
    const actual = jest.requireActual('../../src/components/request/ropeGeoRequest') as typeof import('../../src/components/request/ropeGeoRequest');
    return {
        ...actual,
        ropeGeoRequest: jest.fn(),
    };
});

jest.mock('../../src/helpers/network', () => {
    const actual = jest.requireActual('../../src/helpers/network') as typeof import('../../src/helpers/network');
    return {
        ...actual,
        mergeParentSignalWithDeadline: jest.fn(actual.mergeParentSignalWithDeadline),
    };
});

const requestMock = ropeGeoRequest as jest.MockedFunction<typeof ropeGeoRequest>;
const mergeMock = mergeParentSignalWithDeadline as jest.MockedFunction<typeof mergeParentSignalWithDeadline>;

function page(pageNum: number, total: number, count: number) {
    return {
        results: Array.from({ length: count }, (_, i) => ({ id: `${pageNum}-${i}` })),
        total,
        page: pageNum,
    };
}

describe('RopeGeoProgressDataLoader defensive branches', () => {
    beforeEach(() => {
        requestMock.mockReset();
        mergeMock.mockClear();
    });

    afterEach(() => {
        cleanup();
    });

    it('treats a null later page as an empty body', async () => {
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            requestMock
                .mockResolvedValueOnce({ data: page(1, 4, 2) as never, status: 200 })
                .mockResolvedValueOnce({ data: null, status: 200 });

            let latest: { errors: Error | null; data: unknown[] | null } | undefined;
            render(
                <RopeGeoProgressDataLoader
                    service={Service.WEBSCRAPER}
                    onlinePath="/routes"
                    queryParams={new RoutesParams({ region: null, limit: 2, page: 1 })}
                >
                    {(args) => {
                        latest = args;
                        return null;
                    }}
                </RopeGeoProgressDataLoader>,
            );

            await waitFor(() => {
                expect(latest?.errors?.message).toBe('Empty response body');
            });
            expect(latest?.data).toBeNull();
        } finally {
            errSpy.mockRestore();
        }
    });

    it('maps a later-page deadline abort to the timeout message', async () => {
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        const actual = jest.requireActual('../../src/helpers/network') as typeof import('../../src/helpers/network');
        mergeMock.mockImplementation((parent, ms) => {
            const handles = actual.mergeParentSignalWithDeadline(parent, ms);
            return {
                ...handles,
                consumeDidTimeout: () => true,
            };
        });
        try {
            requestMock
                .mockResolvedValueOnce({ data: page(1, 4, 2) as never, status: 200 })
                .mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));

            let latest: { errors: Error | null; data: unknown[] | null } | undefined;
            render(
                <RopeGeoProgressDataLoader
                    service={Service.WEBSCRAPER}
                    onlinePath="/routes"
                    queryParams={new RoutesParams({ region: null, limit: 2, page: 1 })}
                    timeoutAfterSeconds={5}
                >
                    {(args) => {
                        latest = args;
                        return null;
                    }}
                </RopeGeoProgressDataLoader>,
            );

            await waitFor(() => {
                expect(latest?.errors?.message).toBe(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
            });
            expect(latest?.data).toBeNull();
        } finally {
            errSpy.mockRestore();
            mergeMock.mockImplementation(actual.mergeParentSignalWithDeadline);
        }
    });
});
