import { describe, it, expect } from '@jest/globals';
import { CursorType } from '../../../../../../src/models/api/params/cursors/cursor';
import { UserSearchCursor } from '../../../../../../src/models/api/auth/params/cursors/userSearchCursor';
import { USER_ID } from '../../fixtures';

function encode(obj: Record<string, unknown>): string {
    return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

describe('UserSearchCursor', () => {
    it('stores the user id and reports the user_search cursor type', () => {
        const cursor = new UserSearchCursor(USER_ID);
        expect(cursor.userId).toBe(USER_ID);
        expect(cursor.cursorType).toBe(CursorType.UserSearch);
    });

    it('encodes base64url without + or / and round-trips', () => {
        const cursor = new UserSearchCursor(USER_ID);
        const encoded = cursor.encodeBase64();
        expect(encoded).not.toMatch(/[+/]/);
        expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(UserSearchCursor.decodeBase64(encoded).userId).toBe(USER_ID);
    });

    it('decodes a valid payload', () => {
        const encoded = encode({ cursorType: CursorType.UserSearch, userId: USER_ID });
        expect(UserSearchCursor.decodeBase64(encoded)).toBeInstanceOf(UserSearchCursor);
    });

    it('rejects invalid ids, missing fields, wrong types, and bad encodings', () => {
        expect(() => new UserSearchCursor('not-a-uuid')).toThrow('Cognito sub UUID');
        expect(() => UserSearchCursor.decodeBase64('')).toThrow('non-empty string');
        expect(() => UserSearchCursor.decodeBase64('%%%')).toThrow('Invalid user search cursor encoding');
        expect(() =>
            UserSearchCursor.decodeBase64(encode({ userId: USER_ID })),
        ).toThrow('must have a cursorType property');
        expect(() =>
            UserSearchCursor.decodeBase64(
                encode({ cursorType: CursorType.Search, userId: USER_ID }),
            ),
        ).toThrow('cursorType must be "user_search"');
        expect(() =>
            UserSearchCursor.decodeBase64(encode({ cursorType: CursorType.UserSearch })),
        ).toThrow('must be an object with userId');
        expect(() =>
            UserSearchCursor.decodeBase64(
                encode({ cursorType: CursorType.UserSearch, userId: 'bad' }),
            ),
        ).toThrow('Cognito sub UUID');
    });
});
