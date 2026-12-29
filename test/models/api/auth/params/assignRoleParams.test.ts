import { describe, it, expect } from '@jest/globals';
import { AssignRoleParams } from '../../../../../src/models/api/auth/params/assignRoleParams';

describe('AssignRoleParams', () => {
    it('accepts catalog roles and round-trips the request body', () => {
        expect(new AssignRoleParams('admin').toRequestBody()).toEqual({ role: 'admin' });
        expect(AssignRoleParams.fromRequestBody({ role: 'user' }).role).toBe('user');
    });

    it('parses a JSON string body', () => {
        expect(AssignRoleParams.fromRequestBody('{"role":"admin"}').role).toBe('admin');
    });

    it('rejects unknown roles and non-object bodies', () => {
        expect(() => new AssignRoleParams('owner' as 'admin')).toThrow();
        expect(() => AssignRoleParams.fromRequestBody({ role: 'owner' })).toThrow();
        expect(() => AssignRoleParams.fromRequestBody(null)).toThrow(
            'AssignRoleParams must be an object',
        );
    });
});
