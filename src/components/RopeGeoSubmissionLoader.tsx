import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { Method, Service, type RopeGeoAuthMode } from "./request/service";

export type RopeGeoSubmissionLoaderProps<
  TParams extends { toRequestBody(): object },
  TResult,
> = {
  service: Service;
  method: Method;
  onlinePath: string;
  auth?: RopeGeoAuthMode;
  authHandlers?: RopeGeoAuthHandlers;
  isOnline?: boolean;
  timeoutAfterSeconds?: number;
  concurrency?: "ignore" | "replace";
  onSuccess?: (result: TResult | null, params: TParams) => void;
  onError?: (error: RopeGeoHttpError | Error, params: TParams | null) => void;
  children: (args: {
    submit: (
      buildParams: () => TParams,
      pathParams?: Record<string, string>,
    ) => void;
    pending: boolean;
    data: TResult | null;
    errors: RopeGeoHttpError | Error | null;
    succeeded: boolean;
    timeoutCountdown: number | null;
    reset: () => void;
  }) => ReactNode;
};

export function RopeGeoSubmissionLoader<
  TParams extends { toRequestBody(): object },
  TResult,
>({
  service,
  method,
  onlinePath,
  auth = "none",
  authHandlers,
  isOnline,
  timeoutAfterSeconds,
  concurrency = "ignore",
  onSuccess,
  onError,
  children,
}: RopeGeoSubmissionLoaderProps<TParams, TResult>) {
  const [pending, setPending] = useState(false);
  const [data, setData] = useState<TResult | null>(null);
  const [errors, setErrors] = useState<RopeGeoHttpError | Error | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const [timeoutCountdown, setTimeoutCountdown] = useState<number | null>(null);

  const pendingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = false;
    setPending(false);
    setData(null);
    setErrors(null);
    setSucceeded(false);
    setTimeoutCountdown(null);
  }, []);

  const submit = useCallback(
    (buildParams: () => TParams, pathParams?: Record<string, string>) => {
      if (pendingRef.current && concurrency === "ignore") {
        return;
      }
      if (pendingRef.current && concurrency === "replace") {
        abortRef.current?.abort();
      }

      let params: TParams;
      try {
        params = buildParams();
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setErrors(error);
        setSucceeded(false);
        onErrorRef.current?.(error, null);
        return;
      }

      if (isOnline === false) {
        const error = new Error(NO_NETWORK_MESSAGE);
        setErrors(error);
        setSucceeded(false);
        onErrorRef.current?.(error, params);
        return;
      }

      pendingRef.current = true;
      setPending(true);
      setErrors(null);
      setSucceeded(false);
      setTimeoutCountdown(null);

      const abortController = new AbortController();
      abortRef.current = abortController;
      const timedOutRef = { current: false };
      const timeoutMs = resolveRequestTimeoutMs(timeoutAfterSeconds);
      const policyDispose =
        timeoutMs == null
          ? () => {}
          : installNetworkRequestPolicyTimers(Date.now(), timeoutMs, {
              isActive: () => abortRef.current === abortController,
              onTimeoutCountdown: (seconds) => {
                if (mountedRef.current && abortRef.current === abortController) {
                  setTimeoutCountdown(seconds);
                }
              },
              onClearTimeoutCountdown: () => {
                if (mountedRef.current && abortRef.current === abortController) {
                  setTimeoutCountdown(null);
                }
              },
              onHardTimeout: () => {
                timedOutRef.current = true;
                abortController.abort();
              },
            });

      ropeGeoRequest<TResult>({
        service,
        method,
        onlinePath,
        pathParams,
        body: params.toRequestBody(),
        auth,
        authHandlers,
        signal: abortController.signal,
      })
        .then((response) => {
          if (!mountedRef.current || abortRef.current !== abortController) return;
          setData(response.data);
          setErrors(null);
          setSucceeded(true);
          onSuccessRef.current?.(response.data, params);
        })
        .catch((err) => {
          if (!mountedRef.current || abortRef.current !== abortController) return;
          if (timedOutRef.current) {
            const error = new Error(
              formatNetworkRequestErrorMessage(
                new Error(NETWORK_REQUEST_TIMED_OUT_MESSAGE),
              ),
            );
            setErrors(error);
            onErrorRef.current?.(error, params);
            return;
          }
          if (isAbortError(err)) return;
          const error =
            err instanceof RopeGeoHttpError
              ? err
              : err instanceof Error
                ? err
                : new Error(formatNetworkRequestErrorMessage(err));
          setErrors(error);
          onErrorRef.current?.(error, params);
        })
        .finally(() => {
          policyDispose();
          if (abortRef.current === abortController) {
            abortRef.current = null;
            pendingRef.current = false;
            if (mountedRef.current) {
              setPending(false);
              setTimeoutCountdown(null);
            }
          }
        });
    },
    [
      auth,
      authHandlers,
      concurrency,
      isOnline,
      method,
      onlinePath,
      service,
      timeoutAfterSeconds,
    ],
  );

  return (
    <>
      {children({
        submit,
        pending,
        data,
        errors,
        succeeded,
        timeoutCountdown,
        reset,
      })}
    </>
  );
}
