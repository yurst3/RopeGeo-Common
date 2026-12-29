import { parseSelectedBadgeId, type SelectedBadgeId } from '../../../badges/badges';
import { parseRequestBody } from './body';

export class SelectBadgeParams {
    constructor(public readonly badgeId: SelectedBadgeId) {
        parseSelectedBadgeId(badgeId);
    }

    toRequestBody(): { badgeId: SelectedBadgeId } {
        return { badgeId: this.badgeId };
    }

    static fromRequestBody(body: unknown): SelectBadgeParams {
        const obj = parseRequestBody(body, 'SelectBadgeParams');
        return new SelectBadgeParams(parseSelectedBadgeId(obj.badgeId));
    }
}
