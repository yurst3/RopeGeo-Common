export const Role = {
    User: 'user',
    Admin: 'admin',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const ROLES: readonly Role[] = [Role.User, Role.Admin];

export const Scope = {
    UsersReadSelf: 'users.read.self',
    UsersWriteSelf: 'users.write.self',
    UsersDeleteSelf: 'users.delete.self',
    TripReportsWriteOwn: 'tripReports.write.own',
    TripReportsDeleteOwn: 'tripReports.delete.own',
    UsersReadAny: 'users.read.any',
    UsersWriteAny: 'users.write.any',
    UsersDeleteAny: 'users.delete.any',
    TripReportsWriteAny: 'tripReports.write.any',
    TripReportsDeleteAny: 'tripReports.delete.any',
    RolesAssign: 'roles.assign',
} as const;
export type Scope = (typeof Scope)[keyof typeof Scope];

export const SCOPES: readonly Scope[] = Object.values(Scope);

/** ID token claim that carries the RopeGeo role. */
export const ROLE_CLAIM = 'role';

const USER_SCOPES: readonly Scope[] = [
    Scope.UsersReadSelf,
    Scope.UsersWriteSelf,
    Scope.UsersDeleteSelf,
    Scope.TripReportsWriteOwn,
    Scope.TripReportsDeleteOwn,
];

const ADMIN_SCOPES: readonly Scope[] = [
    ...USER_SCOPES,
    Scope.UsersReadAny,
    Scope.UsersWriteAny,
    Scope.UsersDeleteAny,
    Scope.TripReportsWriteAny,
    Scope.TripReportsDeleteAny,
    Scope.RolesAssign,
];

export type CatalogUiStrings = {
    label: string;
    description: string;
};

export const ROLE_UI: Record<Role, CatalogUiStrings> = {
    user: {
        label: 'User',
        description: 'Can manage their own profile and trip reports.',
    },
    admin: {
        label: 'Admin',
        description: 'Can manage any user or trip report and assign roles.',
    },
};

export const SCOPE_UI: Record<Scope, CatalogUiStrings> = {
    'users.read.self': {
        label: 'Read own profile',
        description: 'View the signed-in user profile and account.',
    },
    'users.write.self': {
        label: 'Edit own profile',
        description: 'Change the signed-in user profile.',
    },
    'users.delete.self': {
        label: 'Delete own account',
        description: 'Delete the signed-in user account.',
    },
    'tripReports.write.own': {
        label: 'Edit own trip reports',
        description: 'Create and edit trip reports owned by the signed-in user.',
    },
    'tripReports.delete.own': {
        label: 'Delete own trip reports',
        description: 'Delete trip reports owned by the signed-in user.',
    },
    'users.read.any': {
        label: 'Read any user',
        description: 'View any user profile and private account fields.',
    },
    'users.write.any': {
        label: 'Edit any user',
        description: 'Change any user profile.',
    },
    'users.delete.any': {
        label: 'Delete any user',
        description: 'Delete any user account.',
    },
    'tripReports.write.any': {
        label: 'Edit any trip report',
        description: 'Create and edit any trip report.',
    },
    'tripReports.delete.any': {
        label: 'Delete any trip report',
        description: 'Delete any trip report.',
    },
    'roles.assign': {
        label: 'Assign roles',
        description: 'Change another user\'s role.',
    },
};

export function isRole(value: unknown): value is Role {
    return value === Role.User || value === Role.Admin;
}

export function parseRole(value: unknown): Role {
    if (!isRole(value)) {
        throw new Error(`Role must be "user" or "admin", got: ${JSON.stringify(value)}`);
    }
    return value;
}

export function isScope(value: unknown): value is Scope {
    return typeof value === 'string' && (SCOPES as readonly string[]).includes(value);
}

export function parseScope(value: unknown): Scope {
    if (!isScope(value)) {
        throw new Error(`Unknown scope: ${JSON.stringify(value)}`);
    }
    return value;
}

export function scopesForRole(role: Role): readonly Scope[] {
    parseRole(role);
    return role === Role.Admin ? ADMIN_SCOPES : USER_SCOPES;
}

export function roleHasScope(role: Role, scope: Scope): boolean {
    return scopesForRole(role).includes(parseScope(scope));
}
