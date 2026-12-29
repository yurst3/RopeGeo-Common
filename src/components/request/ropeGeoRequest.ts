import { formatHttpStatusMessage } from "../../helpers/network";
import { ApiErrorBody } from "../../models/api/results/apiErrorBody";
import { Result } from "../../models/api/results/result";
import { RopeGeoHttpError } from "./RopeGeoHttpError";
import {
  Method,
  SERVICE_BASE_URL,
  type RopeGeoAuthMode,
  type Service,
} from "./service";

const PATH_PARAM_PATTERN = /:([a-zA-Z0-9_]+)/g;

/** Token and session callbacks supplied by Mobile. Common does not own a provider. */
export type RopeGeoAuthHandlers = {
  getAccessToken: () => Promise<string | null>;
  refreshSession: () => Promise<boolean>;
  onSignedOut: () => void;
  identityKey: string | null;
};

export type RopeGeoQueryParams =
  | Record<string, string | number | boolean | undefined>
  | { toQueryString(): string };

export type RopeGeoRequestOptions = {
  service: Service;
  method: Method;
  onlinePath: string;
  pathParams?: Record<string, string>;
  queryParams?: RopeGeoQueryParams;
  body?: object;
  auth?: RopeGeoAuthMode;
  authHandlers?: RopeGeoAuthHandlers | null;
  signal?: AbortSignal;
  /**
   * Parse a 2xx JSON body. Defaults to {@link Result.fromResponseBody} and returns `result`.
   * Paged and progress loaders pass their own parsers and may return the wrapper.
   */
  parseBody?: (raw: unknown) => unknown;
  /** When true, unwrap `{ data: ... }` before parsing, matching existing paged loaders. */
  unwrapData?: boolean;
  /** When true, an empty 2xx body is an error. Progress loader uses this. */
  emptyBodyIsError?: boolean;
};

export type RopeGeoRequestSuccess<T> = {
  data: T | null;
  status: number;
};

export function resolvePath(
  path: string,
  pathParams?: Record<string, string>,
): string {
  let resolvedPath = path;
  if (pathParams) {
    for (const [key, value] of Object.entries(pathParams)) {
      resolvedPath = resolvedPath.replace(`:${key}`, String(value));
    }
  }
  const unresolved = [...resolvedPath.matchAll(PATH_PARAM_PATTERN)].map(
    (m) => m[1],
  );
  if (unresolved.length > 0) {
    throw new Error(
      `Unresolved path params in "${path}": ${unresolved.join(", ")}`,
    );
  }
  return resolvedPath;
}

function queryStringFrom(queryParams?: RopeGeoQueryParams): string {
  if (queryParams == null) return "";
  if (typeof (queryParams as { toQueryString?: unknown }).toQueryString === "function") {
    return (queryParams as { toQueryString(): string }).toQueryString();
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(
    queryParams as Record<string, string | number | boolean | undefined>,
  )) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  return params.toString();
}

export function buildUrl(
  baseUrl: string,
  path: string,
  pathParams?: Record<string, string>,
  queryParams?: RopeGeoQueryParams,
): string {
  const resolvedPath = resolvePath(path, pathParams);
  const url = new URL(resolvedPath, baseUrl);
  const query = queryStringFrom(queryParams);
  if (query !== "") {
    url.search = query.startsWith("?") ? query.slice(1) : query;
  }
  return url.toString();
}

function unwrapData(raw: unknown): unknown {
  if (
    raw != null &&
    typeof raw === "object" &&
    "data" in raw &&
    (raw as { data: unknown }).data != null
  ) {
    return (raw as { data: unknown }).data;
  }
  return raw;
}

function defaultParseBody(raw: unknown): unknown {
  return Result.fromResponseBody(raw).result;
}

function httpErrorFromResponse(status: number, text: string, statusText: string): RopeGeoHttpError {
  const parsed = ApiErrorBody.tryFromResponseText(text);
  if (parsed != null) {
    return new RopeGeoHttpError(status, parsed.code, parsed.message);
  }
  return new RopeGeoHttpError(
    status,
    String(status),
    formatHttpStatusMessage(status, text || statusText),
  );
}

async function sendOnce(
  url: string,
  method: Method,
  body: object | undefined,
  accessToken: string | null,
  signal: AbortSignal | undefined,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (accessToken != null && accessToken !== "") {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const init: RequestInit = {
    method,
    headers,
    signal,
  };
  if (
    body != null &&
    (method === Method.POST || method === Method.PUT || method === Method.PATCH)
  ) {
    init.body = JSON.stringify(body);
  }
  return fetch(url, init);
}

export async function ropeGeoRequest<T = unknown>(
  options: RopeGeoRequestOptions,
): Promise<RopeGeoRequestSuccess<T>> {
  const authMode = options.auth ?? "none";
  const authHandlers = options.authHandlers ?? null;
  const url = buildUrl(
    SERVICE_BASE_URL[options.service],
    options.onlinePath,
    options.pathParams,
    options.queryParams,
  );

  let accessToken: string | null = null;
  if (authMode === "required") {
    if (authHandlers == null) {
      throw new RopeGeoHttpError(401, "unauthorized", "Sign in required");
    }
    accessToken = await authHandlers.getAccessToken();
    if (accessToken == null || accessToken === "") {
      throw new RopeGeoHttpError(401, "unauthorized", "Sign in required");
    }
  }

  let response = await sendOnce(
    url,
    options.method,
    options.body,
    accessToken,
    options.signal,
  );

  if (response.status === 401 && authMode === "required" && authHandlers != null) {
    const refreshed = await authHandlers.refreshSession();
    if (!refreshed) {
      authHandlers.onSignedOut();
      const text = await response.text();
      throw httpErrorFromResponse(response.status, text, response.statusText);
    }
    accessToken = await authHandlers.getAccessToken();
    response = await sendOnce(
      url,
      options.method,
      options.body,
      accessToken,
      options.signal,
    );
  }

  const text = await response.text();
  if (!response.ok) {
    throw httpErrorFromResponse(response.status, text, response.statusText);
  }
  if (text.length === 0) {
    if (options.emptyBodyIsError) {
      throw new Error("Empty response body");
    }
    return { data: null, status: response.status };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch (parseError) {
    console.error("[ropeGeoRequest] Invalid JSON response", {
      url,
      status: response.status,
      responseText: text.slice(0, 500),
      parseError:
        parseError instanceof Error ? parseError.message : String(parseError),
    });
    throw parseError instanceof Error ? parseError : new Error("Invalid JSON response");
  }

  const body = options.unwrapData ? unwrapData(raw) : raw;
  const parseBody = options.parseBody ?? defaultParseBody;
  try {
    return { data: parseBody(body) as T, status: response.status };
  } catch (parseError) {
    console.error("[ropeGeoRequest] Invalid JSON response", {
      url,
      status: response.status,
      responseText: text.slice(0, 500),
      parseError:
        parseError instanceof Error ? parseError.message : String(parseError),
    });
    throw parseError instanceof Error ? parseError : new Error("Invalid JSON response");
  }
}
