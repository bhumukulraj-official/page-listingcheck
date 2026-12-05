import { z } from "zod";

const countingModeSchema = z.enum(["code_points", "utf8_bytes"]);
const logLevelSchema = z.enum(["debug", "info", "warn", "error"]);
const appEnvSchema = z.enum(["development", "test", "staging", "production"]);
const exportFormatItemSchema = z.enum(["csv", "json"]);

const positiveIntFromEnv = z
  .string()
  .regex(/^\d+$/, "must be a positive integer")
  .transform((value) => Number.parseInt(value, 10))
  .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 3650, {
    message: "must be between 1 and 3650",
  });

const booleanFlagSchema = z
  .enum(["true", "false"])
  .optional()
  .default("false")
  .transform((value) => value === "true");

const rawEnvSchema = z.object({
  APP_ENV: appEnvSchema.default("development"),
  APP_ORIGIN: z
    .string()
    .url("must be a valid http or https URL")
    .refine((value) => value.startsWith("http://") || value.startsWith("https://"), {
      message: "must use http or https scheme",
    }),
  DATABASE_URL: z
    .string()
    .min(1, "is required")
    .refine((value) => value.startsWith("postgresql://") || value.startsWith("postgres://"), {
      message: "must be a PostgreSQL connection URL",
    }),
  SESSION_SECRET: z.string().min(32, "must be at least 32 characters"),
  LIMIT_SET_VERSION: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/, "must be a valid version label")
    .default("SYNTH-2026.1"),
  // Display-only reference URL; never fetched by the application (LC-X-NOAMZ).
  LIMIT_SOURCE_URL: z
    .string()
    .url("must be a valid URL")
    .refine((value) => value.startsWith("https://") || value.startsWith("http://"), {
      message: "must use http or https scheme",
    }),
  LIMIT_COUNTING_MODE: countingModeSchema.default("code_points"),
  LIMIT_LOCALE: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "must be a BCP-47 locale tag")
    .default("en-US"),
  KEYWORD_MATCH_MODE: z.literal("literal_case_insensitive").default("literal_case_insensitive"),
  KEYWORD_LOCALE: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "must be a BCP-47 locale tag")
    .default("en-US"),
  KEYWORD_DUPLICATE_RULE: z.literal("merge").default("merge"),
  ASIN_LABEL_MODE: z.literal("label_only").default("label_only"),
  ASIN_LABEL_PATTERN: z
    .string()
    .min(1, "is required")
    .default("^[A-Z0-9]{10}$")
    .refine(
      (pattern) => {
        try {
          new RegExp(pattern);
          return true;
        } catch {
          return false;
        }
      },
      { message: "must be a valid regular expression" },
    ),
  EXPORT_FORMAT: z
    .string()
    .min(1, "is required")
    .default("csv,json")
    .transform((raw) =>
      raw
        .split(",")
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry.length > 0),
    )
    .refine(
      (formats) =>
        formats.length > 0 &&
        formats.every((format) => exportFormatItemSchema.safeParse(format).success),
      { message: "must contain only approved formats: csv, json" },
    ),
  EXPORT_FIELDS: z
    .string()
    .min(1, "is required")
    .default(
      "field,label,text,count,limitValue,delta,status,keyword,normalizedKeyword,matchedFields,matchCount",
    )
    .transform((raw) =>
      raw
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0),
    ),
  EXPORT_STORAGE_DIR: z.string().min(1, "is required").default("./storage/exports"),
  EXPORT_RETENTION_DAYS: positiveIntFromEnv.default(30),
  LISTING_RETENTION_DAYS: positiveIntFromEnv.default(90),
  BACKUP_RETENTION_DAYS: positiveIntFromEnv.default(7),
  LOG_LEVEL: logLevelSchema.default("info"),
  ALLOW_PREVIEW_IFRAME: booleanFlagSchema,
});

export type AppEnv = z.infer<typeof rawEnvSchema>;
export type ExportFormat = z.infer<typeof exportFormatItemSchema>;
export type CountingRule = z.infer<typeof countingModeSchema>;

export function parseAppEnv(source: Record<string, string | undefined>): AppEnv {
  const parsed = rawEnvSchema.safeParse(source);
  if (!parsed.success) {
    // LC-X-LOG: Report failing variable names and concise rule text without ever echoing values.
    const issues = parsed.error.issues.map((issue) => {
      const key = issue.path.length > 0 ? issue.path.join(".") : "ENV";
      return `${key}: ${issue.message}`;
    });
    throw new Error(`Invalid environment configuration: ${issues.join("; ")}`);
  }
  return parsed.data;
}

let cachedEnv: AppEnv | null = null;

export function getAppEnv(): AppEnv {
  if (cachedEnv === null) {
    cachedEnv = parseAppEnv(process.env);
  }
  return cachedEnv;
}

export function resetAppEnvCache(): void {
  cachedEnv = null;
}
