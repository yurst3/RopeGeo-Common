import { UserPreview } from '../../../user/userPreview';
import { UserSearchCursor } from '../params/cursors/userSearchCursor';
import {
    CursorPaginationResults,
    type ValidatedCursorPaginationResponse,
    CursorPaginationResultType,
    registerCursorPaginationParser,
} from '../../results/cursorPaginationResults';

export class UserSearchResults extends CursorPaginationResults<UserPreview> {
    constructor(results: UserPreview[], nextCursor: UserSearchCursor | string | null) {
        const nextCursorStr =
            nextCursor === null || typeof nextCursor === 'string'
                ? nextCursor
                : nextCursor.encodeBase64();
        super(results, nextCursorStr, CursorPaginationResultType.UserSearch);
    }

    toResponseBody(): {
        resultType: CursorPaginationResultType;
        results: ReturnType<UserPreview['toJSON']>[];
        nextCursor: string | null;
    } {
        return {
            resultType: this.resultType,
            results: this.results.map((user) => user.toJSON()),
            nextCursor: this.nextCursor,
        };
    }

    static fromResponseBody(body: ValidatedCursorPaginationResponse): UserSearchResults {
        const { results: resultsRaw, nextCursor } = body;
        if (nextCursor != null) {
            UserSearchCursor.decodeBase64(nextCursor);
        }
        const results = resultsRaw.map((r) => UserPreview.fromResult(r));
        return new UserSearchResults(results, nextCursor);
    }
}

registerCursorPaginationParser(CursorPaginationResultType.UserSearch, (validated) =>
    UserSearchResults.fromResponseBody(validated),
);
