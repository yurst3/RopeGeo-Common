import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatNetworkRequestErrorMessage,
  installNetworkRequestPolicyTimers,
  isAbortError,
  NETWORK_REQUEST_TIMED_OUT_MESSAGE,
  NO_NETWORK_MESSAGE,
  resolveRequestTimeoutMs,
} from "../helpers/network";
import {
  type CursorPaginationParams,
  CursorPaginationResults,
} from "../models";
import { Method, Service } from "./RopeGeoDataLoader";
import { RopeGeoHttpError } from "./request/RopeGeoHttpError";
import { ropeGeoRequest, type RopeGeoAuthHandlers } from "./request/ropeGeoRequest";
import type { RopeGeoAuthMode } from "./request/service";

export type RopeGeoPagedDataLoaderProps<T = unknown> = {
  service: Service;
  method?: (typeof Method)[keyof typeof Method];
  onlinePath: string;
  onlinePathParams?: Record<string, string>;
  queryParams: CursorPaginationParams;
  auth?: RopeGeoAuthMode;
  authHandlers?: RopeGeoAuthHandlers;
  timeoutAfterSeconds?: number;
  isOnline?: boolean;
  children: (args: {
    loadingNextPage: boolean;
    data: T[] | null;
    errors: RopeGeoHttpError | Error | null;
    loadNextPage: () => void;
    morePages: boolean;
    timeoutCountdown: number | null;
    reload: () => void;
  }) => ReactNode;
};

export function RopeGeoPagedDataLoader<T = unknown>({
  service,
  method = Method.GET,
  onlinePath,
  onlinePathParams,
  queryParams,
  auth = "none",
  authHandlers,
  timeoutAfterSeconds,
  isOnline,
  children,
}: RopeGeoPagedDataLoaderProps<T>) {
  const identityKey = auth === "required" ? (authHandlers?.identityKey ?? "") : "";
  const [loadingNextPage, setLoadingNextPage] = useState(false);
  const [data, setData] = useState<T[] | null>(null);
  const [params, setParams] = useState<CursorPaginationParams>(queryParams);
  const [errors, setErrors] = useState<RopeGeoHttpError | Error | null>(null);
  const [timeoutCountdown, setTimeoutCountdown] = useState<number | null>(null);
  const [hasCommittedOnce, setHasCommittedOnce] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const pendingReloadRef = useRef(false);

  const errorsRef = useRef(errors);
  const hasCommittedRef = useRef(hasCommittedOnce);
  errorsRef.current = errors;
  hasCommittedRef.current = hasCommittedOnce;

  const loadingNextPageRef = useRef(false);
  const loadNextPageAbortRef = useRef<AbortController | null>(null);

  const morePages = params.cursor != null;

  const pathParamsKey = JSON.stringify(onlinePathParams ?? null);
  const queryKey = queryParams.toQueryString();
  const requestKey = useMemo(
    () =>
      `${service}|${method}|${onlinePath}|${pathParamsKey}|${queryKey}|${timeoutAfterSeconds ?? ""}|${auth}|${identityKey}`,
    [service, method, onlinePath, pathParamsKey, queryKey, timeoutAfterSeconds, auth, identityKey]
  );

  const reconnectSemanticKey = useMemo(
    () =>
      `${service}|${method}|${onlinePath}|${pathParamsKey}|${queryParams.reconnectIdentityQueryString()}|${timeoutAfterSeconds ?? ""}`,
    [service, method, onlinePath, pathParamsKey, queryParams, timeoutAfterSeconds]
  );

  const dirtyWhileOfflineRef = useRef(false);
  const semanticSnapshotRef = useRef<string | null>(null);
  const prevIsOnlineRef = useRef<boolean | undefined>(undefined);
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
      loadNextPageAbortRef.current?.abort();
      loadNextPageAbortRef.current = null;
      loadingNextPageRef.current = false;
      setLoadingNextPage(false);
    }

    if (!online) {
      pendingReloadRef.current = false;
      if (keyChanged) {
        lastRequestKeyRef.current = requestKey;
        setData(null);
        setHasCommittedOnce(false);
        setParams(queryParams);
        setErrors(null);
      }
      loadNextPageAbortRef.current?.abort();
      loadNextPageAbortRef.current = null;
      loadingNextPageRef.current = false;
      setLoadingNextPage(false);
      prevIsOnlineRef.current = false;
      setErrors(new Error(NO_NETWORK_MESSAGE));
      setTimeoutCountdown(null);
      return;
    }

    if (auth === "required" && (authHandlers == null || authHandlers.identityKey == null)) {
      lastRequestKeyRef.current = requestKey;
      setData(null);
      setHasCommittedOnce(false);
      setParams(queryParams);
      setErrors(new RopeGeoHttpError(401, "unauthorized", "Sign in required"));
      setTimeoutCountdown(null);
      prevIsOnlineRef.current = true;
      return;
    }

    if (keyChanged) {
      lastRequestKeyRef.current = requestKey;
      setHasCommittedOnce(false);
      setData(null);
      setParams(queryParams);
      setErrors(null);
    } else if (isManualReload) {
      setHasCommittedOnce(false);
      setData(null);
      setParams(queryParams);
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
    const timedOutRef = { current: false };
    const requestStartedAt = Date.now();
    const timeoutMs = resolveRequestTimeoutMs(timeoutAfterSeconds);

    setErrors(null);
    setTimeoutCountdown(null);
    const keepStaleDuringReconnectRefetch =
      reconnecting &&
      hasCommittedRef.current &&
      errorsRef.current?.message === NO_NETWORK_MESSAGE &&
      dirtyWhileOfflineRef.current;
    if (!keyChanged && !keepStaleDuringReconnectRefetch && !isManualReload) {
      setData(null);
      setParams(queryParams);
    }

    const policyDispose =
      timeoutMs == null
        ? () => {}
        : installNetworkRequestPolicyTimers(
            requestStartedAt,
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
                timedOutRef.current = true;
                abortController.abort();
              },
            }
          );

    ropeGeoRequest<CursorPaginationResults>({
      service,
      method,
      onlinePath,
      pathParams: onlinePathParams,
      queryParams,
      auth,
      authHandlers,
      signal: abortController.signal,
      unwrapData: true,
      parseBody: (raw) => CursorPaginationResults.fromResponseBody(raw),
    })
      .then((response) => {
        if (cancelled) return;
        if (response.data == null) {
          setData([]);
          setParams(queryParams.withCursor(null));
          setErrors(null);
          setHasCommittedOnce(true);
          dirtyWhileOfflineRef.current = false;
          semanticSnapshotRef.current = null;
          return;
        }
        const { results, nextCursor } = response.data as {
          results: T[];
          nextCursor: string | null;
        };
        setData(results);
        setParams(queryParams.withCursor(nextCursor));
        setErrors(null);
        setHasCommittedOnce(true);
        dirtyWhileOfflineRef.current = false;
        semanticSnapshotRef.current = null;
      })
      .catch((err) => {
        if (cancelled) return;
        if (timedOutRef.current) {
          setErrors(
            new Error(
              formatNetworkRequestErrorMessage(
                new Error(NETWORK_REQUEST_TIMED_OUT_MESSAGE)
              )
            )
          );
          setData(null);
          setHasCommittedOnce(false);
          return;
        }
        if (isAbortError(err)) return;
        if (err instanceof RopeGeoHttpError) {
          setErrors(err);
          setData(null);
          setHasCommittedOnce(false);
          return;
        }
        console.error("[RopeGeoPagedDataLoader] Request failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        setErrors(
          err instanceof Error && err.name !== "TypeError"
            ? new Error("Invalid JSON response")
            : new Error(formatNetworkRequestErrorMessage(err))
        );
        setData(null);
        setHasCommittedOnce(false);
      })
      .finally(() => {
        policyDispose();
        if (!cancelled) {
          setTimeoutCountdown(null);
        }
      });

    return () => {
      cancelled = true;
      policyDispose();
      abortController.abort();
    };
  }, [
    service,
    method,
    onlinePath,
    pathParamsKey,
    queryKey,
    timeoutAfterSeconds,
    isOnline,
    requestKey,
    reloadTick,
    queryParams,
    reconnectSemanticKey,
    auth,
    authHandlers,
    identityKey,
    onlinePathParams,
  ]);

  useEffect(() => {
    return () => {
      loadNextPageAbortRef.current?.abort();
    };
  }, []);

  const loadNextPage = useCallback(() => {
    if (isOnline === false) return;
    if (params.cursor == null) return;
    if (loadingNextPageRef.current) return;
    loadingNextPageRef.current = true;
    setLoadingNextPage(true);

    const outer = new AbortController();
    loadNextPageAbortRef.current = outer;
    const timedOutRef = { current: false };
    const requestStartedAt = Date.now();
    const timeoutMs = resolveRequestTimeoutMs(timeoutAfterSeconds);
    const policyDispose =
      timeoutMs == null
        ? () => {}
        : installNetworkRequestPolicyTimers(
            requestStartedAt,
            timeoutMs,
            {
              isActive: () => loadNextPageAbortRef.current === outer,
              onTimeoutCountdown: (seconds) => {
                if (loadNextPageAbortRef.current === outer) {
                  setTimeoutCountdown(seconds);
                }
              },
              onClearTimeoutCountdown: () => {
                if (loadNextPageAbortRef.current === outer) {
                  setTimeoutCountdown(null);
                }
              },
              onHardTimeout: () => {
                timedOutRef.current = true;
                outer.abort();
              },
            }
          );

    ropeGeoRequest<CursorPaginationResults>({
      service,
      method,
      onlinePath,
      pathParams: onlinePathParams,
      queryParams: params,
      auth,
      authHandlers,
      signal: outer.signal,
      unwrapData: true,
      parseBody: (raw) => CursorPaginationResults.fromResponseBody(raw),
    })
      .then((response) => {
        if (response.data == null) {
          setErrors(null);
          setParams((p) => p.withCursor(null));
          return;
        }
        const { results, nextCursor } = response.data as {
          results: T[];
          nextCursor: string | null;
        };
        setData((prev) => [...(prev ?? []), ...results]);
        setParams((p) => p.withCursor(nextCursor));
        setErrors(null);
      })
      .catch((err) => {
        if (loadNextPageAbortRef.current !== outer) return;
        if (timedOutRef.current) {
          console.error("[RopeGeoPagedDataLoader] loadNextPage: timed out");
          setErrors(
            new Error(
              formatNetworkRequestErrorMessage(
                new Error(NETWORK_REQUEST_TIMED_OUT_MESSAGE)
              )
            )
          );
          setParams((p) => p.withCursor(null));
          return;
        }
        if (isAbortError(err)) return;
        if (err instanceof RopeGeoHttpError) {
          setErrors(err);
          setParams((p) => p.withCursor(null));
          return;
        }
        console.error("[RopeGeoPagedDataLoader] loadNextPage: Request failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        setErrors(
          err instanceof Error && err.name !== "TypeError"
            ? new Error("Invalid JSON response")
            : new Error(formatNetworkRequestErrorMessage(err))
        );
        setParams((p) => p.withCursor(null));
      })
      .finally(() => {
        policyDispose();
        if (loadNextPageAbortRef.current === outer) {
          setTimeoutCountdown(null);
          loadNextPageAbortRef.current = null;
        }
        loadingNextPageRef.current = false;
        setLoadingNextPage(false);
      });
  }, [params, method, timeoutAfterSeconds, isOnline, service, onlinePath, onlinePathParams, auth, authHandlers]);

  return (
    <>
      {children({
        loadingNextPage,
        data,
        errors,
        loadNextPage,
        morePages,
        timeoutCountdown,
        reload,
      })}
    </>
  );
}
