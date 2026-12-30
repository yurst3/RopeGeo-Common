import { describe, it, expect } from '@jest/globals';
import { AccountInfo } from '../../../src/models/user/accountInfo';

describe('AccountInfo', () => {
    it('round-trips JSON and copies linked providers', () => {
        const account = AccountInfo.fromJSON({
            email: ' user@example.com ',
            emailVerified: true,
            linkedProviders: ['email', 'apple'],
        });
        expect(account.email).toBe('user@example.com');
        expect(account.toJSON()).toEqual({
            email: 'user@example.com',
            emailVerified: true,
            linkedProviders: ['email', 'apple'],
        });
        expect(AccountInfo.fromResult(account.toJSON()).emailVerified).toBe(true);
        account.toJSON().linkedProviders.push('google');
        expect(account.linkedProviders).toEqual(['email', 'apple']);
    });

    it('rejects invalid email, verification, providers, and duplicates', () => {
        expect(() => AccountInfo.fromJSON(null)).toThrow('AccountInfo must be an object');
        expect(
            () =>
                AccountInfo.fromJSON({
                    email: 'bad',
                    emailVerified: true,
                    linkedProviders: [],
                }),
        ).toThrow('Email must be a valid email address');
        expect(
            () =>
                new AccountInfo('user@example.com', 'yes' as unknown as boolean, ['email']),
        ).toThrow('emailVerified must be a boolean');
        expect(
            () =>
                new AccountInfo(
                    'user@example.com',
                    true,
                    'email' as unknown as ['email'],
                ),
        ).toThrow('linkedProviders must be an array');
        expect(() =>
            AccountInfo.fromJSON({
                email: 'user@example.com',
                emailVerified: true,
                linkedProviders: 'email',
            }),
        ).toThrow('linkedProviders must be an array');
        expect(
            () => new AccountInfo('user@example.com', true, ['email', 'email']),
        ).toThrow('duplicate email');
        expect(
            () => new AccountInfo('user@example.com', true, ['twitter' as 'email']),
        ).toThrow('Login provider');
        expect(
            () => new AccountInfo('user@example.com', true, ['facebook' as 'email']),
        ).toThrow('Login provider');
    });
});
