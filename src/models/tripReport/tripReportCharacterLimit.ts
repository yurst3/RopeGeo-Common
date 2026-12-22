export function assertTripReportCharacterLimit(value: unknown, context: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new Error(`${context} must be a positive integer, got: ${JSON.stringify(value)}`);
    }
    return value;
}
