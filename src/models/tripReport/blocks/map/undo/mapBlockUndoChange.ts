import { parseTripReportLinkTarget, type TripReportLinkTarget } from '../features/tripReportFeatureRef';
import type { TripReportMapBlock } from '../tripReportMapBlock';
import type { MapBlockUndoChangeJson } from './mapBlockUndoChangeJson';

export type { MapBlockUndoChangeJson };

/**
 * One reversible geometric edit on a {@link TripReportMapBlock}. Concrete subclasses store only
 * the differential needed to restore the prior state; {@link apply} must not push a new undo
 * entry (use silent segment/marker replacement on the block).
 */
export abstract class MapBlockUndoChange {
    abstract readonly type: MapBlockUndoChangeJson['type'];

    /** Restores the prior geometry on `block` without pushing onto the undo stack. */
    abstract apply(block: TripReportMapBlock): TripReportMapBlock;

    abstract toJSON(): MapBlockUndoChangeJson;

    /**
     * A copy that also remembers which text blocks and media items were linked to the feature
     * this entry restores, so {@link TripReport.withMapBlockUndone} can re-link them. Only the
     * remove-marker and remove-segment entries keep them; every other entry returns itself.
     */
    withLinks(_targets: readonly TripReportLinkTarget[]): MapBlockUndoChange {
        return this;
    }

    /**
     * Parses a stored undo entry. Uses a deferred require so concrete subclasses can extend this
     * class without a circular import.
     */
    static fromResult(result: unknown): MapBlockUndoChange {
        const { parseMapBlockUndoChange } = require('./parseMapBlockUndoChange') as {
            parseMapBlockUndoChange: (value: unknown) => MapBlockUndoChange;
        };
        return parseMapBlockUndoChange(result);
    }

    /**
     * Parses stored link targets leniently: a missing or non-array value is empty, and invalid
     * entries are dropped.
     */
    protected static parseLinkTargets(value: unknown): TripReportLinkTarget[] {
        if (!Array.isArray(value)) return [];
        const targets: TripReportLinkTarget[] = [];
        for (const entry of value) {
            try {
                targets.push(parseTripReportLinkTarget(entry));
            } catch (error) {
                console.warn('[MapBlockUndoChange] dropped invalid link target', error);
            }
        }
        return targets;
    }

    protected static assertNonEmptyString(value: unknown, context: string): string {
        if (typeof value !== 'string' || value.trim().length === 0) {
            throw new Error(`${context} must be a non-empty string`);
        }
        return value;
    }

    protected static assertNonNegativeInteger(value: unknown, context: string): number {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
            throw new Error(`${context} must be a non-negative integer, got: ${JSON.stringify(value)}`);
        }
        return value;
    }
}
