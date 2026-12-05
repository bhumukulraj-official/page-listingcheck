import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as liveGet } from "@/app/api/health/live/route";
import { GET as readyGet } from "@/app/api/health/ready/route";
import { disconnectPrisma } from "@/lib/foundations/db";
import { configureTestEnv } from "../setup/test-db";

describe("Stage 16 health endpoints and response headers", () => {
  beforeAll(() => {
    configureTestEnv();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("liveness returns minimal ok payload with security headers and no version/config leak", async () => {
    const res = await liveGet(new Request("http://127.0.0.1:3000/api/health/live"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ status: "ok" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("readiness verifies PostgreSQL connectivity and reveals no configuration details", async () => {
    const res = await readyGet(new Request("http://127.0.0.1:3000/api/health/ready"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ status: "ready" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
