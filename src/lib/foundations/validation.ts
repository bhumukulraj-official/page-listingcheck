import { z } from "zod";
import { AppError, type FieldErrorDetail } from "./errors";

export const DEFAULT_MAX_BODY_BYTES = 128 * 1024; // 128 KiB ceiling against oversized payload abuse

export async function readBoundedJson(
  request: Request,
  maxBytes = DEFAULT_MAX_BODY_BYTES,
): Promise<unknown> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new AppError(
        "PAYLOAD_TOO_LARGE",
        `Request body exceeds maximum allowed size of ${maxBytes} bytes.`,
      );
    }
  }

  const rawText = await request.text();
  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      `Request body exceeds maximum allowed size of ${maxBytes} bytes.`,
    );
  }

  if (rawText.includes("\u0000")) {
    throw new AppError("VALIDATION_ERROR", "Input must not contain null bytes.", {
      fields: [{ field: "body", code: "NULL_BYTE", message: "Remove null byte characters." }],
    });
  }

  try {
    return JSON.parse(rawText);
  } catch {
    throw new AppError("VALIDATION_ERROR", "Request body must be valid JSON.", {
      statusCode: 400,
    });
  }
}

export function containsNullByte(value: string): boolean {
  return value.includes("\u0000");
}

export function parseStrictSchema<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
  message = "Fix the highlighted fields and retry.",
): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fields: FieldErrorDetail[] = parsed.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join(".") : "input",
      code: issue.code.toUpperCase(),
      message: issue.message,
    }));
    throw new AppError("VALIDATION_ERROR", message, { fields });
  }
  return parsed.data;
}
