export class RopeGeoHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "RopeGeoHttpError";
    this.status = status;
    this.code = code;
  }
}

export function isRopeGeoHttpError(value: unknown): value is RopeGeoHttpError {
  return value instanceof RopeGeoHttpError;
}
