export const PRONOUN_OPTIONS = ['He/Him', 'She/Her', 'They/Them'] as const;
export type Pronouns = (typeof PRONOUN_OPTIONS)[number];

export function isPronouns(value: unknown): value is Pronouns {
    return typeof value === 'string' && (PRONOUN_OPTIONS as readonly string[]).includes(value);
}

/** `null` is allowed. Other values must be one of {@link PRONOUN_OPTIONS}. */
export function parsePronouns(value: unknown): Pronouns | null {
    if (value === null) return null;
    if (!isPronouns(value)) {
        throw new Error(
            `Pronouns must be null or one of [${PRONOUN_OPTIONS.join(', ')}], got: ${JSON.stringify(value)}`,
        );
    }
    return value;
}
