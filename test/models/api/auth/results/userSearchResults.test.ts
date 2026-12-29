import { describe, it, expect } from '@jest/globals';
import '../../../../../src/models/api/auth/results/userSearchResults';
import {
    CursorPaginationResults,
    CursorPaginationResultType,
} from '../../../../../src/models/api/results/cursorPaginationResults';
import { UserSearchResults } from '../../../../../src/models/api/auth/results/userSearchResults';
import { UserSearchCursor } from '../../../../../src/models/api/auth/params/cursors/userSearchCursor';
import { UserPreview } from '../../../../../src/models/user/userPreview';
import { OTHER_USER_ID, USER_ID, sampleUser } from '../fixtures';

describe('UserSearchResults', () => {
    it('stores previews and encodes a cursor object as nextCursor', () => {
        const preview = sampleUser().toUserPreview();
        const cursor = new UserSearchCursor(OTHER_USER_ID);
        const page = new UserSearchResults([preview], cursor);
        expect(page.resultType).toBe(CursorPaginationResultType.UserSearch);
        expect(page.results).toEqual([preview]);
        expect(page.nextCursor).toBe(cursor.encodeBase64());
        expect(page.toResponseBody()).toEqual({
            resultType: CursorPaginationResultType.UserSearch,
            results: [preview.toJSON()],
            nextCursor: cursor.encodeBase64(),
        });
    });

    it('accepts a null or string nextCursor', () => {
        expect(new UserSearchResults([], null).nextCursor).toBeNull();
        const encoded = new UserSearchCursor(USER_ID).encodeBase64();
        expect(new UserSearchResults([], encoded).nextCursor).toBe(encoded);
    });

    it('parses a page of preview JSON through fromResponseBody and CursorPaginationResults', () => {
        const preview = sampleUser().toUserPreview();
        const cursor = new UserSearchCursor(OTHER_USER_ID);
        const body = new UserSearchResults([preview], cursor).toResponseBody();
        const parsed = UserSearchResults.fromResponseBody({
            results: body.results,
            nextCursor: body.nextCursor,
        });
        expect(parsed.results[0]).toBeInstanceOf(UserPreview);
        expect(parsed.results[0]!.id).toBe(USER_ID);
        expect(parsed.nextCursor).toBe(cursor.encodeBase64());

        const viaRegistry = CursorPaginationResults.fromResponseBody(body);
        expect(viaRegistry).toBeInstanceOf(UserSearchResults);
        expect(viaRegistry.results).toHaveLength(1);
    });

    it('rejects invalid preview rows and invalid next cursors', () => {
        expect(() =>
            UserSearchResults.fromResponseBody({
                results: [{ id: USER_ID }],
                nextCursor: null,
            }),
        ).toThrow();
        expect(() =>
            UserSearchResults.fromResponseBody({
                results: [sampleUser().toUserPreview().toJSON()],
                nextCursor: 'not-a-cursor',
            }),
        ).toThrow();
    });
});
