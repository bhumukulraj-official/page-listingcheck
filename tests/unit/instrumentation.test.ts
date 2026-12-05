import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { setLogSink } from "@/lib/foundations/logger";

const SYNTHETIC_SECRET = "synthetic_boot_session_secret_at_least_32_chars_0001";
const SYNTHETIC_DSN = "postgresql://synth_user:synth_boot_pw@127.0.0.1:5432/listingcheck_test";

function stubValidEnv(): void {
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("APP_ORIGIN", "http://127.0.0.1:3000");
  vi.stubEnv("DATABASE_URL", SYNTHETIC_DSN);
  vi.stubEnv("SESSION_SECRET", SYNTHETIC_SECRET);
  vi.stubEnv("LIMIT_SOURCE_URL", "https://sellercentral.example.invalid/help/synthetic-limits-v1");
}

function stubProcessExit() {
  return vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`process.exit(${String(code)})`);
  });
}

describe("IR-06 boot-time environment validation", () => {
  beforeEach(() => {
    resetAppEnvCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetAppEnvCache();
    setLogSink(null);
    vi.restoreAllMocks();
  });

  it("LC-X-OPS: boots without exiting when the nodejs runtime env is valid", async () => {
    stubValidEnv();
    const exitSpy = stubProcessExit();

    await register();

    expect(exitSpy).not.toHaveBeenCalled();
  });

  it("LC-X-OPS: exits with code 1 and logs the variable name without echoing secret values", async () => {
    stubValidEnv();
    vi.stubEnv("LIMIT_SOURCE_URL", undefined);
    const captured: string[] = [];
    setLogSink((line) => captured.push(line));
    const exitSpy = stubProcessExit();

    await expect(register()).rejects.toThrow("process.exit(1)");

    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(captured).toHaveLength(1);
    expect(JSON.parse(captured[0] ?? "{}")).toMatchObject({
      level: "error",
      event: "app.boot.env_invalid",
      errorCode: "CONFIG_INCOMPLETE",
    });
    expect(captured[0]).toContain("LIMIT_SOURCE_URL");
    expect(captured[0]).not.toContain(SYNTHETIC_SECRET);
    expect(captured[0]).not.toContain("synth_boot_pw");
  });

  it("LC-X-OPS: skips validation outside the nodejs runtime", async () => {
    stubValidEnv();
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("LIMIT_SOURCE_URL", undefined);
    const exitSpy = stubProcessExit();

    await register();

    expect(exitSpy).not.toHaveBeenCalled();
  });
});
