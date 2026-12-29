import { describe, it, expect } from '@jest/globals';
import { SearchUsersParams } from '../../../../../src/models/api/auth/params/searchUsersParams';
import { UserSearchCursor } from '../../../../../src/models/api/auth/params/cursors/userSearchCursor';
import { USER_ID } from '../fixtures';

describe('SearchUsersParams', () => {
    describe('constructor', () => {
        it('trims displayName and defaults limit to 20', () => {
            const params = new SearchUsersParams(' User ');
            expect(params.displayName).toBe('User');
            expect(params.limit).toBe(20);
            expect(params.cursor).toBeNull();
        });

        it('decodes a cursor when one is provided', () => {
            const cursor = new UserSearchCursor(USER_ID);
            const params = new SearchUsersParams('User', 10, cursor.encodeBase64());
            expect(params.limit).toBe(10);
            expect(params.cursor?.userId).toBe(USER_ID);
        });

        it('treats empty cursor strings as no cursor', () => {
            expect(new SearchUsersParams('User', 10, '').cursor).toBeNull();
        });
    });

    describe('toQueryString and withCursor', () => {
        it('includes displayName and limit, and cursor when present', () => {
            const params = new SearchUsersParams('User 1', 10);
            expect(params.toQueryString()).toBe('displayName=User+1&limit=10');
            const cursor = new UserSearchCursor(USER_ID);
            const next = params.withCursor(cursor.encodeBase64());
            expect(next.toQueryString()).toContain(`cursor=${cursor.encodeBase64()}`);
            expect(next.withCursor(null).cursor).toBeNull();
            expect(next.withCursor('').cursor).toBeNull();
        });
    });

    describe('fromQueryStringParams', () => {
        it('reads displayName, limit, and cursor, including capitalized aliases', () => {
            const cursor = new UserSearchCursor(USER_ID);
            const params = SearchUsersParams.fromQueryStringParams({
                DisplayName: ' User ',
                Limit: '10',
                Cursor: cursor.encodeBase64(),
            });
            expect(params.displayName).toBe('User');
            expect(params.limit).toBe(10);
            expect(params.cursor?.userId).toBe(USER_ID);
        });

        it('defaults limit when it is omitted', () => {
            expect(SearchUsersParams.fromQueryStringParams({ displayName: 'User' }).limit).toBe(20);
        });

        it('reads DisplayName when displayName is omitted', () => {
            expect(
                SearchUsersParams.fromQueryStringParams({ DisplayName: 'User' }).displayName,
            ).toBe('User');
        });

        it('rejects a missing display name', () => {
            expect(() => SearchUsersParams.fromQueryStringParams({})).toThrow('displayName');
        });
    });

    describe('validation', () => {
        it('rejects empty names, invalid limits, and invalid cursors', () => {
            expect(() => new SearchUsersParams('  ')).toThrow('displayName');
            expect(() => new SearchUsersParams('User', 0)).toThrow('whole number greater than 0');
            expect(() => new SearchUsersParams('User', 1.5)).toThrow('whole number greater than 0');
            expect(() => new SearchUsersParams('User', 51)).toThrow('must not exceed 50');
            expect(() => SearchUsersParams.fromQueryStringParams({ displayName: 'User', limit: '51' })).toThrow(
                'must not exceed 50',
            );
            expect(() => new SearchUsersParams('User', 10, 'not-a-cursor')).toThrow();
        });
    });
});
