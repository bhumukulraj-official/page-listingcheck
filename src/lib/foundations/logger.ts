export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

// LC-X-LOG: Any field carrying listing copy, keywords, ASIN labels, or credentials is redacted.
const REDACTED_KEYS = new Set([
  "title",
  "titlesnapshot",
  "bullets",
  "bullet",
  "bullet1",
  "bullet2",
  "bullet3",
  "bullet4",
  "bullet5",
  "bullet_1",
  "bullet_2",
  "bullet_3",
  "bullet_4",
  "bullet_5",
  "bulletssnapshot",
  "keywords",
  "keyword",
  "keywordvalue",
  "normalizedvalue",
  "keywordssnapshot",
  "asinlabel",
  "asinlabelsnapshot",
  "asin",
  "text",
  "body",
  "rawbody",
  "content",
  "csv",
  "password",
  "passwordhash",
  "token",
  "rawtoken",
  "tokenhash",
  "csrftoken",
  "x-csrf-token",
  "cookie",
  "set-cookie",
  "authorization",
  "sessionsecret",
  "databaseurl",
  "database_url",
  "session_secret",
  "email",
  "limitvalues",
]);

const REDACTED_MARKER = "[REDACTED]";
const MAX_DEPTH = 6;

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) {
    return "[TRUNCATED_DEPTH]";
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === "boolean" || typeof value === "number") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    // Strip embedded connection strings or bearer tokens if passed inside free strings.
    if (/postgres(?:ql)?:\/\/\S+/i.test(value) || /bearer\s+\S+/i.test(value)) {
      return REDACTED_MARKER;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redactValue(entry, depth + 1));
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactValue(value.message, depth + 1),
    };
  }
  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      const normalized = normalizeKey(key);
      if (REDACTED_KEYS.has(normalized)) {
        clean[key] = REDACTED_MARKER;
      } else {
        clean[key] = redactValue(entry, depth + 1);
      }
    }
    return clean;
  }
  return REDACTED_MARKER;
}

export type LogSink = (line: string) => void;

export interface LogRecordInput {
  level: LogLevel;
  event: string;
  requestId?: string;
  actorId?: string;
  businessId?: string;
  statusCode?: number;
  errorCode?: string;
  meta?: Record<string, unknown>;
}

const defaultSink: LogSink = (line: string) => {
  process.stdout.write(`${line}\n`);
};

let activeSink: LogSink = defaultSink;

export function setLogSink(sink: LogSink | null): void {
  activeSink = sink ?? defaultSink;
}

function getConfiguredLogLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL?.toLowerCase();
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }
  return "info";
}

export function emitLog(record: LogRecordInput, now = new Date()): void {
  const threshold = getConfiguredLogLevel();
  if (LEVEL_RANK[record.level] < LEVEL_RANK[threshold]) {
    return;
  }
  const payload = redactValue({
    timestamp: now.toISOString(),
    level: record.level,
    event: record.event,
    ...(record.requestId ? { requestId: record.requestId } : {}),
    ...(record.businessId ? { businessId: record.businessId } : {}),
    ...(record.actorId ? { actorId: record.actorId } : {}),
    ...(record.statusCode !== undefined ? { statusCode: record.statusCode } : {}),
    ...(record.errorCode ? { errorCode: record.errorCode } : {}),
    ...(record.meta ? { meta: record.meta } : {}),
  });
  activeSink(JSON.stringify(payload));
}

export const logger = {
  debug: (event: string, fields?: Omit<LogRecordInput, "level" | "event">) =>
    emitLog({ level: "debug", event, ...fields }),
  info: (event: string, fields?: Omit<LogRecordInput, "level" | "event">) =>
    emitLog({ level: "info", event, ...fields }),
  warn: (event: string, fields?: Omit<LogRecordInput, "level" | "event">) =>
    emitLog({ level: "warn", event, ...fields }),
  error: (event: string, fields?: Omit<LogRecordInput, "level" | "event">) =>
    emitLog({ level: "error", event, ...fields }),
};
