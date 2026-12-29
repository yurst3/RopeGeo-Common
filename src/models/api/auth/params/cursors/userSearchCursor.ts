import { Cursor, CursorType } from '../../../params/cursors/cursor';
import { parseCognitoSub } from '../../../../auth/fieldValidation';

/**
 * Cursor for Auth user search. Encodes the last returned user id.
 */
export class UserSearchCursor extends Cursor {
    readonly cursorType = CursorType.UserSearch;

    constructor(public readonly userId: string) {
        super();
        parseCognitoSub(userId);
    }

    protected toPayload(): Record<string, unknown> {
        return { userId: this.userId };
    }

    static decodeBase64(encoded: string): UserSearchCursor {
        const obj = Cursor.parseBase64Url(encoded, 'user search cursor');
        Cursor.validateCursorType(obj, CursorType.UserSearch, 'User search cursor');
        if (!('userId' in obj)) {
            throw new Error('User search cursor must be an object with userId');
        }
        return new UserSearchCursor(parseCognitoSub(obj.userId));
    }
}
