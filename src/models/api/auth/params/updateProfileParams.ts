import { parseSelectedBadgeId, type SelectedBadgeId } from '../../../badges/badges';
import { parsePronouns, type Pronouns } from '../../../user/pronouns';
import { optionalField, parseRequestBody } from './body';

export class UpdateProfileParams {
    constructor(
        public readonly pronouns: Pronouns | null | undefined,
        public readonly selectedBadgeId: SelectedBadgeId | undefined,
    ) {
        if (pronouns !== undefined) parsePronouns(pronouns);
        if (selectedBadgeId !== undefined) parseSelectedBadgeId(selectedBadgeId);
        if (pronouns === undefined && selectedBadgeId === undefined) {
            throw new Error('UpdateProfileParams requires pronouns and/or selectedBadgeId');
        }
    }

    toRequestBody(): { pronouns?: Pronouns | null; selectedBadgeId?: SelectedBadgeId } {
        const body: { pronouns?: Pronouns | null; selectedBadgeId?: SelectedBadgeId } = {};
        if (this.pronouns !== undefined) body.pronouns = this.pronouns;
        if (this.selectedBadgeId !== undefined) body.selectedBadgeId = this.selectedBadgeId;
        return body;
    }

    static fromRequestBody(body: unknown): UpdateProfileParams {
        const obj = parseRequestBody(body, 'UpdateProfileParams');
        const pronounsRaw = optionalField(obj, 'pronouns');
        const badgeRaw = optionalField(obj, 'selectedBadgeId');
        return new UpdateProfileParams(
            pronounsRaw === undefined ? undefined : parsePronouns(pronounsRaw),
            badgeRaw === undefined ? undefined : parseSelectedBadgeId(badgeRaw),
        );
    }
}
