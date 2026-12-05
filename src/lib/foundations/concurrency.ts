import { z } from "zod";
import { AppError } from "./errors";

export const idempotencyKeySchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]{7,63}$/,
    "Idempotency key must be 8–64 characters using letters, digits, '.', '_' or '-'.",
  );

export const opaqueIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{4,64}$/, "Identifier contains invalid characters.");

export const expectedVersionSchema = z.number().int().min(1).max(1_000_000);

export function assertExpectedVersion(actualVersion: number, expectedVersion: number): void {
  if (actualVersion !== expectedVersion) {
    throw new AppError(
      "STALE_VERSION",
      "This record was updated elsewhere. Reload the latest version and retry.",
      { retryable: true },
    );
  }
}

export function getPrismaErrorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return null;
}

export function isPrismaUniqueViolation(error: unknown): boolean {
  return getPrismaErrorCode(error) === "P2002";
}

export function isPrismaSerializationFailure(error: unknown): boolean {
  return getPrismaErrorCode(error) === "P2034";
}
