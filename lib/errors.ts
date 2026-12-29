export type ErrorCode =
  | "invalid_input" | "unauthenticated" | "forbidden" | "not_found" | "conflict"
  | "dependency_cycle" | "dependencies_incomplete" | "rate_limited" | "too_large" | "internal";

const STATUS: Record<ErrorCode, number> = {
  invalid_input: 400, unauthenticated: 401, forbidden: 403, not_found: 404, conflict: 409,
  dependency_cycle: 409, dependencies_incomplete: 409, rate_limited: 429, too_large: 413, internal: 500,
};

export class AppError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, message: string, readonly details?: unknown) {
    super(message);
    this.status = STATUS[code];
  }
}
export const notFound = (what: string) => new AppError("not_found", `${what} not found.`);
