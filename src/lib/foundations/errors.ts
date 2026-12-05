export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "CSRF_INVALID"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STALE_VERSION"
  | "ILLEGAL_TRANSITION"
  | "CONFIG_INCOMPLETE"
  | "RATE_LIMITED"
  | "PAYLOAD_TOO_LARGE"
  | "EXPORT_FAILED"
  | "INTERNAL_ERROR";

export interface FieldErrorDetail {
  field: string;
  code: string;
  message: string;
}

export interface ErrorEnvelope {
  code: ErrorCode;
  message: string;
  details?: {
    fields?: FieldErrorDetail[];
    retryable?: boolean;
    requestId?: string;
  };
}

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 422,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  CSRF_INVALID: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  STALE_VERSION: 409,
  ILLEGAL_TRANSITION: 409,
  CONFIG_INCOMPLETE: 422,
  RATE_LIMITED: 429,
  PAYLOAD_TOO_LARGE: 413,
  EXPORT_FAILED: 500,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly fields?: FieldErrorDetail[];
  public readonly retryable?: boolean;

  constructor(
    code: ErrorCode,
    message: string,
    options?: {
      fields?: FieldErrorDetail[];
      retryable?: boolean;
      statusCode?: number;
    },
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = options?.statusCode ?? STATUS_BY_CODE[code];
    this.fields = options?.fields;
    this.retryable = options?.retryable;
  }
}

export function mapErrorToEnvelope(
  error: unknown,
  requestId?: string,
): { statusCode: number; body: ErrorEnvelope } {
  if (error instanceof AppError) {
    const details: ErrorEnvelope["details"] = {};
    if (error.fields && error.fields.length > 0) {
      details.fields = error.fields;
    }
    if (error.retryable !== undefined) {
      details.retryable = error.retryable;
    }
    if (requestId) {
      details.requestId = requestId;
    }
    const hasDetails = Object.keys(details).length > 0;
    return {
      statusCode: error.statusCode,
      body: hasDetails
        ? { code: error.code, message: error.message, details }
        : { code: error.code, message: error.message },
    };
  }

  return {
    statusCode: 500,
    body: {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred. Please retry.",
      details: requestId ? { requestId, retryable: true } : { retryable: true },
    },
  };
}
