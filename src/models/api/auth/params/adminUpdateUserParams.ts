import { parseSelectedBadgeId, type SelectedBadgeId } from '../../../badges/badges';
import { parsePronouns, type Pronouns } from '../../../user/pronouns';
import { optionalField, parseRequestBody } from './body';

export class AdminUpdateUserParams {
    constructor(
        public readonly pronouns: Pronouns | null | undefined,
        public readonly selectedBadgeId: SelectedBadgeId | undefined,
        public readonly disabled: boolean | undefined,
    ) {
        if (pronouns !== undefined) parsePronouns(pronouns);
        if (selectedBadgeId !== undefined) parseSelectedBadgeId(selectedBadgeId);
        if (disabled !== undefined && typeof disabled !== 'boolean') {
            throw new Error('disabled must be a boolean');
        }
        if (
            pronouns === undefined &&
            selectedBadgeId === undefined &&
            disabled === undefined
        ) {
            throw new Error(
                'AdminUpdateUserParams requires pronouns, selectedBadgeId, and/or disabled',
            );
        }
    }

    toRequestBody(): {
        pronouns?: Pronouns | null;
        selectedBadgeId?: SelectedBadgeId;
        disabled?: boolean;
    } {
        const body: {
            pronouns?: Pronouns | null;
            selectedBadgeId?: SelectedBadgeId;
            disabled?: boolean;
        } = {};
        if (this.pronouns !== undefined) body.pronouns = this.pronouns;
        if (this.selectedBadgeId !== undefined) body.selectedBadgeId = this.selectedBadgeId;
        if (this.disabled !== undefined) body.disabled = this.disabled;
        return body;
    }

    static fromRequestBody(body: unknown): AdminUpdateUserParams {
        const obj = parseRequestBody(body, 'AdminUpdateUserParams');
        const pronounsRaw = optionalField(obj, 'pronouns');
        const badgeRaw = optionalField(obj, 'selectedBadgeId');
        const disabledRaw = optionalField(obj, 'disabled');
        if (disabledRaw !== undefined && typeof disabledRaw !== 'boolean') {
            throw new Error('disabled must be a boolean');
        }
        return new AdminUpdateUserParams(
            pronounsRaw === undefined ? undefined : parsePronouns(pronounsRaw),
            badgeRaw === undefined ? undefined : parseSelectedBadgeId(badgeRaw),
            disabledRaw as boolean | undefined,
        );
    }
}
