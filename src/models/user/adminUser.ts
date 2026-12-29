import { requireObject } from '../auth/fieldValidation';
import { AccountInfo } from './accountInfo';
import { User } from './user';

export type AdminUserJson = {
    user: ReturnType<User['toJSON']>;
    account: ReturnType<AccountInfo['toJSON']>;
    disabled: boolean;
};

export class AdminUser {
    constructor(
        public readonly user: User,
        public readonly account: AccountInfo,
        public readonly disabled: boolean,
    ) {
        if (!(user instanceof User)) {
            throw new Error('AdminUser.user must be a User');
        }
        if (!(account instanceof AccountInfo)) {
            throw new Error('AdminUser.account must be an AccountInfo');
        }
        if (typeof disabled !== 'boolean') {
            throw new Error('AdminUser.disabled must be a boolean');
        }
    }

    toJSON(): AdminUserJson {
        return {
            user: this.user.toJSON(),
            account: this.account.toJSON(),
            disabled: this.disabled,
        };
    }

    static fromJSON(value: unknown): AdminUser {
        const obj = requireObject(value, 'AdminUser');
        return new AdminUser(
            User.fromJSON(obj.user),
            AccountInfo.fromJSON(obj.account),
            obj.disabled as boolean,
        );
    }

    static fromResult(value: unknown): AdminUser {
        return AdminUser.fromJSON(value);
    }
}
