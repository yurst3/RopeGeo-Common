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
import { RopeGeoHttpError } from "./request/RopeGeoHttpError";
import { ropeGeoRequest, type RopeGeoAuthHandlers } from "./request/ropeGeoRequest";
import {
  Method,
  Service,
  type RopeGeoAuthMode,
} from "./request/service";

export { Method, Service, SERVICE_BASE_URL } from "./request/service";
export type { RopeGeoAuthMode };

function hasEffectiveQueryParams(
  queryParams?: Record<string, string | number | boolean | undefined>
): boolean {
  if (queryParams == null) return false;
  return Object.entries(queryParams).some(
    ([, v]) => v !== undefined && v !== ""
  );
}

function dataLoaderReconnectSemanticKey(
  service: Service,
  method: Method,
  onlinePath: string,
  pathParamsKey: string,
  bodyKey: unknown,
  queryParams: Record<string, string | number | boolean | undefined> | undefined,
  queryParamsKey: string
): string {
  const bodyStr =
    bodyKey === undefined || bodyKey === null
      ? ""
      : typeof bodyKey === "object"
        ? JSON.stringify(bodyKey)
        : String(bodyKey);
  const q = hasEffectiveQueryParams(queryParams) ? queryParamsKey : "";
  return `${service}|${method}|${onlinePath}|${pathParamsKey}|${bodyStr}|${q}`;
}

function offlineDataKeyPart<T>(offlineData: T | null | undefined): string {
  if (offlineData === undefined) return "";
  if (offlineData === null) return "|offline:null";
  return `|obj:${JSON.stringify(offlineData)}`;
}

export type RopeGeoDataLoaderProps<T = unknown> = {
  service: Service;
  method: Method;
  /** HTTP path template (e.g. `/ropewiki/page/:id`). Used when loading from the network. */
  onlinePath: string;
  onlinePathParams?: Record<string, string>;
  queryParams?: Record<string, string | number | boolean | undefined>;
  body?: object;
  auth?: RopeGeoAuthMode;
  authHandlers?: RopeGeoAuthHandlers;
  /**
   * Request deadline in seconds (abort + timeout error). When omitted, {@link timeoutCountdown}
   * stays `null` and no deadline is enforced.
   */
  timeoutAfterSeconds?: number;
  /**
   * When `false`, the online request is not started and children receive {@link NO_NETWORK_MESSAGE}
   * as the error. Previously loaded `data` is kept until the network returns. When `true` or
   * omitted, behavior is unchanged.
   */
  isOnline?: boolean;
  /**
   * Offline / local-first behavior without reading files inside the loader:
   * - **`undefined`**: omit or leave unset — fetch from {@link onlinePath} as usual.
   * - **`null`**: do not fetch; children receive `data: null` and `errors: null` (loading-style).
   * - **`T`**: use as `data` immediately; no network.
   */
  offlineData?: T | null;
  children: (args: {
    data: T | null;
    errors: RopeGeoHttpError | Error | null;
    /**
     * Whole seconds remaining until abort while an **online** fetch is in flight, only when
     * `timeoutAfterSeconds` is set. Otherwise always `null`.
     */
    timeoutCountdown: number | null;
    /** Re-runs the online request while online. No-op when `isOnline` is `false`. */
    reload: () => void;
  }) => ReactNode;
};

export function RopeGeoDataLoader<T = unknown>({
  service,
  method,
  onlinePath,
  onlinePathParams,
  queryParams,
  body,
  auth = "none",
  authHandlers,
  timeoutAfterSeconds,
  isOnline,
  offlineData,
  children,
}: RopeGeoDataLoaderProps<T>) {
  const identityKey = auth === "required" ? (authHandlers?.identityKey ?? "") : "";
  const [data, setData] = useState<T | null>(null);
  const [errors, setErrors] = useState<RopeGeoHttpError | Error | null>(null);
  const [timeoutCountdown, setTimeoutCountdown] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const pendingReloadRef = useRef(false);

  const errorsRef = useRef(errors);
  const hasCommittedRef = useRef(false);
  errorsRef.current = errors;

  const dirtyWhileOfflineRef = useRef(false);
  const semanticSnapshotRef = useRef<string | null>(null);
  const prevIsOnlineRef = useRef<boolean | undefined>(undefined);

  const pathParamsKey = JSON.stringify(onlinePathParams ?? null);
  const queryParamsKey = JSON.stringify(queryParams ?? null);
  const bodyKey =
    body === undefined || body === null
      ? body
      : typeof body === "object"
        ? JSON.stringify(body)
        : body;

  const requestKey = useMemo(
    () =>
      `${service}|${method}|${onlinePath}|${pathParamsKey}|${queryParamsKey}|${String(bodyKey)}|${timeoutAfterSeconds ?? ""}|${auth}|${identityKey}${offlineDataKeyPart(offlineData)}`,
    [
      service,
      method,
      onlinePath,
      pathParamsKey,
      queryParamsKey,
      bodyKey,
      timeoutAfterSeconds,
      auth,
      identityKey,
      offlineData,
    ]
  );

  const reconnectSemanticKey = useMemo(
    () =>
      dataLoaderReconnectSemanticKey(
        service,
        method,
        onlinePath,
        pathParamsKey,
        bodyKey,
        queryParams,
        queryParamsKey
      ),
    [
      service,
      method,
      onlinePath,
      pathParamsKey,
      bodyKey,
      queryParams,
      queryParamsKey,
    ]
  );

  const reload = useCallback(() => {
    if (isOnline === false) return;
    pendingReloadRef.current = true;
    setReloadTick((n) => n + 1);
  }, [isOnline]);

  const lastRequestKeyRef = useRef<string>("");

  /** Sync `data` from {@link offlineData} when it is `null` or `T`; `undefined` defers to the network effect. */
  useEffect(() => {
    if (offlineData === undefined) {
      return;
    }
    if (offlineData === null) {
      setData(null);
      setErrors(null);
      hasCommittedRef.current = false;
      dirtyWhileOfflineRef.current = false;
      semanticSnapshotRef.current = null;
      return;
    }
    setData(offlineData);
    setErrors(null);
    hasCommittedRef.current = true;
    dirtyWhileOfflineRef.current = false;
    semanticSnapshotRef.current = null;
  }, [offlineData]);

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

    /** `offlineData` is `null` or `T`: own `data`; never hit the network here. */
    if (offlineData !== undefined) {
      prevIsOnlineRef.current = online;
      return;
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
        setData(null);
        hasCommittedRef.current = false;
        setErrors(null);
      }
      prevIsOnlineRef.current = false;
      setErrors(new Error(NO_NETWORK_MESSAGE));
      setTimeoutCountdown(null);
      return;
    }

    if (auth === "required" && (authHandlers == null || authHandlers.identityKey == null)) {
      lastRequestKeyRef.current = requestKey;
      setData(null);
      hasCommittedRef.current = false;
      setErrors(new RopeGeoHttpError(401, "unauthorized", "Sign in required"));
      setTimeoutCountdown(null);
      prevIsOnlineRef.current = true;
      return;
    }

    if (keyChanged) {
      lastRequestKeyRef.current = requestKey;
      hasCommittedRef.current = false;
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
    const timedOutRef = { current: false };
    const requestStartedAt = Date.now();
    const timeoutMs = resolveRequestTimeoutMs(timeoutAfterSeconds);

    setErrors(null);
    setTimeoutCountdown(null);
    const keepStaleForManualReload = isManualReload && hasCommittedRef.current;
    const keepStaleDuringReconnectRefetch =
      reconnecting &&
      hasCommittedRef.current &&
      errorsRef.current?.message === NO_NETWORK_MESSAGE &&
      dirtyWhileOfflineRef.current;
    if (!keyChanged && !keepStaleForManualReload && !keepStaleDuringReconnectRefetch) {
      setData(null);
    }

    const policyDispose =
      timeoutMs == null
        ? () => {}
        : installNetworkRequestPolicyTimers(requestStartedAt, timeoutMs, {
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
          });

    ropeGeoRequest<T>({
      service,
      method,
      onlinePath,
      pathParams: onlinePathParams,
      queryParams,
      body,
      auth,
      authHandlers,
      signal: abortController.signal,
    })
      .then((response) => {
        if (cancelled) return;
        setData(response.data);
        setErrors(null);
        hasCommittedRef.current = true;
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
          hasCommittedRef.current = false;
          return;
        }
        if (isAbortError(err)) return;
        if (err instanceof RopeGeoHttpError) {
          setErrors(err);
          setData(null);
          hasCommittedRef.current = false;
          return;
        }
        console.error("[RopeGeoDataLoader] Request failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        setErrors(
          err instanceof Error && err.name !== "TypeError"
            ? err
            : new Error(formatNetworkRequestErrorMessage(err))
        );
        setData(null);
        hasCommittedRef.current = false;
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
    queryParamsKey,
    bodyKey,
    timeoutAfterSeconds,
    isOnline,
    requestKey,
    reloadTick,
    offlineData,
    reconnectSemanticKey,
    queryParams,
    auth,
    authHandlers,
    identityKey,
    onlinePathParams,
    body,
  ]);

  return (
    <>
      {children({
        data,
        errors,
        timeoutCountdown,
        reload,
      })}
    </>
  );
}
