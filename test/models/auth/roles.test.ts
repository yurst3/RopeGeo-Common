import { describe, it, expect } from '@jest/globals';
import {
    isRole,
    isScope,
    parseRole,
    parseScope,
    ROLE_UI,
    roleHasScope,
    Role,
    ROLES,
    Scope,
    SCOPE_UI,
    SCOPES,
    scopesForRole,
} from '../../../src/models/auth/roles';

describe('roles and scopes', () => {
    it('recognizes user and admin', () => {
        expect(isRole('user')).toBe(true);
        expect(isRole('admin')).toBe(true);
        expect(isRole('owner')).toBe(false);
        expect(parseRole('admin')).toBe(Role.Admin);
        expect(() => parseRole('owner')).toThrow('Role must be "user" or "admin"');
    });

    it('gives admin every user scope plus override scopes', () => {
        const userScopes = scopesForRole(Role.User);
        const adminScopes = scopesForRole(Role.Admin);
        for (const scope of userScopes) {
            expect(adminScopes).toContain(scope);
        }
        expect(adminScopes).toContain(Scope.RolesAssign);
        expect(userScopes).not.toContain(Scope.RolesAssign);
        expect(roleHasScope(Role.User, Scope.UsersReadSelf)).toBe(true);
        expect(roleHasScope(Role.User, Scope.UsersReadAny)).toBe(false);
        expect(roleHasScope(Role.Admin, Scope.UsersReadAny)).toBe(true);
    });

    it('parses scopes and exposes UI strings for every role and scope', () => {
        expect(isScope(Scope.RolesAssign)).toBe(true);
        expect(isScope('nope')).toBe(false);
        expect(parseScope(Scope.UsersReadSelf)).toBe(Scope.UsersReadSelf);
        expect(() => parseScope('nope')).toThrow('Unknown scope');
        expect(() => roleHasScope(Role.User, 'nope' as Scope)).toThrow('Unknown scope');
        for (const role of ROLES) {
            expect(ROLE_UI[role].label.length).toBeGreaterThan(0);
            expect(ROLE_UI[role].description.length).toBeGreaterThan(0);
        }
        for (const scope of SCOPES) {
            expect(SCOPE_UI[scope].label.length).toBeGreaterThan(0);
            expect(SCOPE_UI[scope].description.length).toBeGreaterThan(0);
        }
    });
});

