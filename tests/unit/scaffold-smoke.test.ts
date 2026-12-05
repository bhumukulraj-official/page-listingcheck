import { describe, expect, it, beforeEach } from "vitest";
import https from "node:https";
import { parseAppEnv } from "@/lib/foundations/env";
import { getBlockedOutboundRequests, resetBlockedOutboundRequests } from "../setup/network-guard";

const VALID_TEST_ENV: Record<string, string> = {
  APP_ENV: "test",
  APP_ORIGIN: "http://127.0.0.1:3000",
  DATABASE_URL: "postgresql://test_user:super_secret_pw_marker@127.0.0.1:5432/listingcheck_test",
  SESSION_SECRET: "synthetic_secret_marker_must_never_appear_in_error_output_123456",
  LIMIT_SET_VERSION: "SYNTH-2026.1",
  LIMIT_SOURCE_URL: "https://sellercentral.example.invalid/help/synthetic",
  LIMIT_COUNTING_MODE: "code_points",
  LIMIT_LOCALE: "en-US",
  KEYWORD_MATCH_MODE: "literal_case_insensitive",
  KEYWORD_LOCALE: "en-US",
  KEYWORD_DUPLICATE_RULE: "merge",
  ASIN_LABEL_MODE: "label_only",
  ASIN_LABEL_PATTERN: "^[A-Z0-9]{10}$",
  EXPORT_FORMAT: "csv,json",
  EXPORT_FIELDS: "field,label,text,count,limitValue,delta,status",
  EXPORT_STORAGE_DIR: "./storage/exports",
  EXPORT_RETENTION_DAYS: "30",
  LISTING_RETENTION_DAYS: "90",
  BACKUP_RETENTION_DAYS: "7",
  LOG_LEVEL: "error",
  ALLOW_PREVIEW_IFRAME: "false",
};

describe("Stage 12 scaffold smoke tests", () => {
  beforeEach(() => {
    resetBlockedOutboundRequests();
  });

  it("LC-X-LOG: rejects missing DATABASE_URL without echoing secret values", () => {
    const missingDb = { ...VALID_TEST_ENV };
    delete missingDb.DATABASE_URL;

    let caughtMessage = "";
    try {
      parseAppEnv(missingDb);
    } catch (error) {
      caughtMessage = error instanceof Error ? error.message : String(error);
    }

    expect(caughtMessage).toContain("DATABASE_URL");
    expect(caughtMessage).not.toContain("synthetic_secret_marker");
  });

  it("LC-X-LOG: rejects malformed SESSION_SECRET without echoing its value", () => {
    const badSecret = { ...VALID_TEST_ENV, SESSION_SECRET: "too-short-secret-marker" };

    let caughtMessage = "";
    try {
      parseAppEnv(badSecret);
    } catch (error) {
      caughtMessage = error instanceof Error ? error.message : String(error);
    }

    expect(caughtMessage).toContain("SESSION_SECRET");
    expect(caughtMessage).not.toContain("too-short-secret-marker");
  });

  it("LC-X-NOAMZ: blocks outbound fetch requests to external hosts", async () => {
    await expect(fetch("https://sellingpartnerapi-na.amazon.com/listings")).rejects.toThrow(
      /LC-X-NOAMZ/,
    );
    expect(getBlockedOutboundRequests()).toEqual([
      { transport: "fetch", host: "sellingpartnerapi-na.amazon.com" },
    ]);
  });

  it("LC-X-NOAMZ: blocks outbound node https.get requests to external hosts", () => {
    expect(() => https.get("https://sellercentral.amazon.com/help")).toThrow(/LC-X-NOAMZ/);
    expect(getBlockedOutboundRequests()).toEqual([
      { transport: "https", host: "sellercentral.amazon.com" },
    ]);
  });
});
