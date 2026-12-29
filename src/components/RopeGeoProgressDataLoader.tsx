import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatNetworkRequestErrorMessage,
  installNetworkRequestPolicyTimers,
  isAbortError,
  mergeParentSignalWithDeadline,
  NETWORK_REQUEST_TIMED_OUT_MESSAGE,
  NO_NETWORK_MESSAGE,
  resolveRequestTimeoutMs,
} from "../helpers/network";
import {
  type PaginationParams,
  PaginationResults,
} from "../models";
import { Method, Service } from "./RopeGeoDataLoader";
import { RopeGeoHttpError } from "./request/RopeGeoHttpError";
import { ropeGeoRequest, type RopeGeoAuthHandlers } from "./request/ropeGeoRequest";
import type { RopeGeoAuthMode } from "./request/service";

function sumReceived(pagesByNum: Map<number, PaginationResults>): number {
  let sum = 0;
  for (const p of pagesByNum.values()) {
    sum += p.results.length;
  }
  return sum;
}

function concatPaginationResultItemsSorted<T>(
  pagesByNum: Map<number, PaginationResults>
): T[] {
  const keys = [...pagesByNum.keys()].sort((a, b) => a - b);
  const out: T[] = [];
  for (const k of keys) {
    const p = pagesByNum.get(k);
    if (p != null) out.push(...(p.results as T[]));
  }
  return out;
}

export type RopeGeoProgressDataLoaderProps<T = unknown> = {
  service: Service;
  method?: (typeof Method)[keyof typeof Method];
  onlinePath: string;
  onlinePathParams?: Record<string, string>;
  queryParams: PaginationParams;
  auth?: RopeGeoAuthMode;
  authHandlers?: RopeGeoAuthHandlers;
  batchSize?: number;
  timeoutAfterSeconds?: number;
  isOnline?: boolean;
  children: (args: {
    received: number;
    total: number | null;
    data: T[] | null;
    errors: RopeGeoHttpError | Error | null;
    timeoutCountdown: number | null;
    reload: () => void;
  }) => ReactNode;
};

export function RopeGeoProgressDataLoader<T = unknown>({
  service,
  method = Method.GET,
  onlinePath,
  onlinePathParams,
  queryParams,
  auth = "none",
  authHandlers,
  batchSize = 10,
  timeoutAfterSeconds,
  isOnline,
  children,
}: RopeGeoProgressDataLoaderProps<T>) {
  const identityKey = auth === "required" ? (authHandlers?.identityKey ?? "") : "";
  const [received, setReceived] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [data, setData] = useState<T[] | null>(null);
  const [errors, setErrors] = useState<RopeGeoHttpError | Error | null>(null);
  const [timeoutCountdown, setTimeoutCountdown] = useState<number | null>(null);
  const [hasCommittedOnce, setHasCommittedOnce] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const pendingReloadRef = useRef(false);

  const errorsRef = useRef(errors);
  const hasCommittedRef = useRef(hasCommittedOnce);
  errorsRef.current = errors;
  hasCommittedRef.current = hasCommittedOnce;

  const dirtyWhileOfflineRef = useRef(false);
  const semanticSnapshotRef = useRef<string | null>(null);
  const prevIsOnlineRef = useRef<boolean | undefined>(undefined);

  const pathParamsKey = JSON.stringify(onlinePathParams ?? null);
  const queryParamsKey = queryParams.toQueryString();
  const effectiveBatch = Math.max(1, Math.floor(batchSize));

  const requestKey = useMemo(
    () =>
      `${service}|${method}|${onlinePath}|${pathParamsKey}|${queryParamsKey}|${effectiveBatch}|${timeoutAfterSeconds ?? ""}|${auth}|${identityKey}`,
    [
      service,
      method,
      onlinePath,
      pathParamsKey,
      queryParamsKey,
      effectiveBatch,
      timeoutAfterSeconds,
      auth,
      identityKey,
    ]
  );

  const reconnectSemanticKey = useMemo(
    () =>
      `${service}|${method}|${onlinePath}|${pathParamsKey}|${queryParams.reconnectIdentityQueryString()}|${effectiveBatch}|${timeoutAfterSeconds ?? ""}`,
    [
      service,
      method,
      onlinePath,
      pathParamsKey,
      queryParams,
      effectiveBatch,
      timeoutAfterSeconds,
    ]
  );

  const lastRequestKeyRef = useRef<string>("");

  const reload = useCallback(() => {
    if (isOnline === false) return;
    pendingReloadRef.current = true;
    setReloadTick((n) => n + 1);
  }, [isOnline]);

  useEffect(() => {
    const online = isOnline !== false;
    const prevOnline = prevIsOnlineRef.current;
    const enteringOffline = prevOnline === true && !online;
    const reconnecting = prevOnline === false && online;

    if (enteringOffline) {
      dirtyWhileOfflineRef.current = false;
      semanticSnapshotRef.current = reconnectSemanticKey;
    }

    if (!online && prevOnline !== undefined) {
      if (
        semanticSnapshotRef.current != null &&
        reconnectSemanticKey !== semanticSnapshotRef.current
      ) {
        dirtyWhileOfflineRef.current = true;
      }
    }

    const keyChanged = lastRequestKeyRef.current !== requestKey;
    const isManualReload = pendingReloadRef.current;
    if (isManualReload) {
      pendingReloadRef.current = false;
    }

    if (!online) {
      pendingReloadRef.current = false;
      if (keyChanged) {
        lastRequestKeyRef.current = requestKey;
        setHasCommittedOnce(false);
        setReceived(0);
        setTotal(null);
        setData(null);
        setErrors(null);
      }
      prevIsOnlineRef.current = false;
      setErrors(new Error(NO_NETWORK_MESSAGE));
      setTimeoutCountdown(null);
      return;
    }

    if (auth === "required" && (authHandlers == null || authHandlers.identityKey == null)) {
      lastRequestKeyRef.current = requestKey;
      setHasCommittedOnce(false);
      setReceived(0);
      setTotal(null);
      setData(null);
      setErrors(new RopeGeoHttpError(401, "unauthorized", "Sign in required"));
      setTimeoutCountdown(null);
      prevIsOnlineRef.current = true;
      return;
    }

    if (keyChanged) {
      lastRequestKeyRef.current = requestKey;
      setHasCommittedOnce(false);
      setReceived(0);
      setTotal(null);
      setData(null);
      setErrors(null);
    } else if (isManualReload) {
      setHasCommittedOnce(false);
      setReceived(0);
      setTotal(null);
      setData(null);
      setErrors(null);
    }

    if (!keyChanged && reconnecting) {
      const onlyNoNetwork = errorsRef.current?.message === NO_NETWORK_MESSAGE;
      const shouldRefetchAfterReconnect =
        dirtyWhileOfflineRef.current ||
        !hasCommittedRef.current ||
        !onlyNoNetwork;
      if (!isManualReload && !shouldRefetchAfterReconnect) {
        setErrors(null);
        prevIsOnlineRef.current = true;
        dirtyWhileOfflineRef.current = false;
        semanticSnapshotRef.current = null;
        return;
      }
    }

    prevIsOnlineRef.current = true;

    let cancelled = false;
    const abortController = new AbortController();
    const { signal } = abortController;
    const timeoutMs = resolveRequestTimeoutMs(timeoutAfterSeconds);

    setErrors(null);
    setTimeoutCountdown(null);
    /** Same idea as former `refreshOnReconnect`: keep merged pages visible while refetching after offline semantic drift. */
    const keepStaleDuringReconnectRefetch =
      reconnecting &&
      hasCommittedRef.current &&
      errorsRef.current?.message === NO_NETWORK_MESSAGE &&
      dirtyWhileOfflineRef.current;
    if (!keyChanged && !keepStaleDuringReconnectRefetch && !isManualReload) {
      setReceived(0);
      setTotal(null);
      setData(null);
      setHasCommittedOnce(false);
    }

    (async () => {
      const pagesByNum = new Map<number, PaginationResults>();
      const limit = queryParams.limit;
      let activePolicyDispose: (() => void) | null = null;

      const clearActivePolicy = () => {
        activePolicyDispose?.();
        activePolicyDispose = null;
      };

      const runWithPhaseCountdown = async <R,>(
        runner: () => Promise<R>
      ): Promise<R> => {
        if (timeoutMs == null) {
          if (!cancelled) setTimeoutCountdown(null);
          return runner();
        }
        let phaseTimedOut = false;
        clearActivePolicy();
        activePolicyDispose = installNetworkRequestPolicyTimers(
          Date.now(),
          timeoutMs,
          {
            isActive: () => !cancelled,
            onTimeoutCountdown: (seconds) => {
              if (!cancelled) setTimeoutCountdown(seconds);
            },
            onClearTimeoutCountdown: () => {
              if (!cancelled) setTimeoutCountdown(null);
            },
            onHardTimeout: () => {
              phaseTimedOut = true;
              abortController.abort();
            },
          }
        );
        try {
          return await runner();
        } catch (err) {
          if (phaseTimedOut) {
            throw new Error(NETWORK_REQUEST_TIMED_OUT_MESSAGE);
          }
          throw err;
        } finally {
          clearActivePolicy();
        }
      };

      const fetchPage = async (pageNum: number): Promise<PaginationResults> => {
        const params = queryParams.withPage(pageNum);

        let merged: ReturnType<typeof mergeParentSignalWithDeadline> | null = null;
        let signalForFetch: AbortSignal;
        if (pageNum === 1) {
          signalForFetch = signal;
        } else if (timeoutMs == null) {
          signalForFetch = signal;
        } else {
          merged = mergeParentSignalWithDeadline(signal, timeoutMs);
          signalForFetch = merged.signal;
        }

        try {
          const response = await ropeGeoRequest<PaginationResults>({
            service,
            method,
            onlinePath,
            pathParams: onlinePathParams,
            queryParams: params,
            auth,
            authHandlers,
            signal: signalForFetch,
            unwrapData: true,
            emptyBodyIsError: true,
            parseBody: (raw) => PaginationResults.fromResponseBody(raw),
          });
          if (response.data == null) {
            abortController.abort();
            throw new Error("Empty response body");
          }
          return response.data;
        } catch (err) {
          abortController.abort();
          if (pageNum !== 1 && merged != null && merged.consumeDidTimeout()) {
            throw new Error(
              formatNetworkRequestErrorMessage(
                new Error(NETWORK_REQUEST_TIMED_OUT_MESSAGE)
              )
            );
          }
          throw err;
        } finally {
          merged?.dispose();
        }
      };

      try {
        const first = await runWithPhaseCountdown(() => fetchPage(1));
        if (cancelled) return;

        pagesByNum.set(1, first);
        const totalCount = first.total;
        let receivedCount = first.results.length;
        setReceived(receivedCount);
        setTotal(totalCount);

        const doneByTotal =
          totalCount !== null && receivedCount >= totalCount;
        const doneByShortPage = first.results.length < limit;

        if (doneByTotal || doneByShortPage) {
          if (cancelled) return;
          setData(concatPaginationResultItemsSorted<T>(pagesByNum));
          setErrors(null);
          setHasCommittedOnce(true);
          dirtyWhileOfflineRef.current = false;
          semanticSnapshotRef.current = null;
          return;
        }

        const lastPage = Math.max(1, Math.ceil(totalCount / limit));
        const toFetch: number[] = [];
        for (let p = 2; p <= lastPage; p++) {
          toFetch.push(p);
        }

        for (let i = 0; i < toFetch.length; i += effectiveBatch) {
          if (cancelled) return;
          if (sumReceived(pagesByNum) >= totalCount) break;

          const chunk = toFetch.slice(i, i + effectiveBatch);
          await runWithPhaseCountdown(() =>
            Promise.all(
              chunk.map(async (pageNum) => {
                const parsed = await fetchPage(pageNum);
                if (cancelled) return;
                pagesByNum.set(pageNum, parsed);
                setReceived(sumReceived(pagesByNum));
                setTotal(totalCount);
              })
            )
          );

          if (cancelled) return;

          if (sumReceived(pagesByNum) >= totalCount) break;
        }

        if (cancelled) return;
        setData(concatPaginationResultItemsSorted<T>(pagesByNum));
        setErrors(null);
        setHasCommittedOnce(true);
        dirtyWhileOfflineRef.current = false;
        semanticSnapshotRef.current = null;
      } catch (err) {
        if (cancelled || isAbortError(err)) return;
        console.error("[RopeGeoProgressDataLoader] Request failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        setErrors(
          err instanceof RopeGeoHttpError
            ? err
            : new Error(formatNetworkRequestErrorMessage(err)),
        );
        setData(null);
        setHasCommittedOnce(false);
      } finally {
        clearActivePolicy();
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [
    service,
    method,
    onlinePath,
    pathParamsKey,
    queryParamsKey,
    queryParams,
    effectiveBatch,
    timeoutAfterSeconds,
    isOnline,
    requestKey,
    reloadTick,
    reconnectSemanticKey,
    auth,
    authHandlers,
    identityKey,
    onlinePathParams,
  ]);

  return (
    <>
      {children({
        received,
        total,
        data,
        errors,
        timeoutCountdown,
        reload,
      })}
    </>
  );
}
