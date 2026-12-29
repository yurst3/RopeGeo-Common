import { CursorPaginationParams } from '../../params/cursorPaginationParams';
import { parseNonEmptyString } from '../../../auth/fieldValidation';
import { UserSearchCursor } from './cursors/userSearchCursor';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

export class SearchUsersParams extends CursorPaginationParams<UserSearchCursor> {
    public readonly displayName: string;

    constructor(
        displayName: string,
        limit: number = DEFAULT_LIMIT,
        cursorEncoded?: string,
    ) {
        const name = parseNonEmptyString(displayName, 'displayName');
        const limitNum = Number(limit);
        if (!Number.isInteger(limitNum) || limitNum < 1) {
            throw new Error('Query parameter "limit" must be a whole number greater than 0');
        }
        if (limitNum > MAX_LIMIT) {
            throw new Error(`Query parameter "limit" must not exceed ${MAX_LIMIT}`);
        }
        const cursorNorm =
            cursorEncoded === undefined || cursorEncoded === null || cursorEncoded === ''
                ? null
                : cursorEncoded;
        const cursor = cursorNorm === null ? null : UserSearchCursor.decodeBase64(cursorNorm);
        super(limitNum, cursor);
        this.displayName = name;
    }

    toQueryString(): string {
        const params: Record<string, string> = {
            displayName: this.displayName,
            limit: String(this.limit),
        };
        if (this.cursor !== null) {
            params.cursor = this.cursor.encodeBase64();
        }
        return new URLSearchParams(params).toString();
    }

    withCursor(cursorEncoded: string | null): SearchUsersParams {
        return new SearchUsersParams(
            this.displayName,
            this.limit,
            cursorEncoded === null || cursorEncoded === '' ? undefined : cursorEncoded,
        );
    }

    static fromQueryStringParams(
        q: Record<string, string | undefined>,
    ): SearchUsersParams {
        const displayName = q.displayName ?? q.DisplayName ?? '';
        const limitParam = q.limit ?? q.Limit ?? '';
        const limit = limitParam === '' ? DEFAULT_LIMIT : Number(limitParam);
        const cursorRaw = (q.cursor ?? q.Cursor ?? '').trim();
        return new SearchUsersParams(
            displayName,
            limit,
            cursorRaw === '' ? undefined : cursorRaw,
        );
    }
}
