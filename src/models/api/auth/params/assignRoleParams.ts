import { parseRole, type Role } from '../../../auth/roles';
import { parseRequestBody } from './body';

export class AssignRoleParams {
    constructor(public readonly role: Role) {
        parseRole(role);
    }

    toRequestBody(): { role: Role } {
        return { role: this.role };
    }

    static fromRequestBody(body: unknown): AssignRoleParams {
        const obj = parseRequestBody(body, 'AssignRoleParams');
        return new AssignRoleParams(parseRole(obj.role));
    }
}
